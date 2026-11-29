import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { EconomicLedger, loadEconomicConfig, PolicyGuard } from "@tereno/nami-economics";
import type { MarketAuditReport } from "@tereno/nami-markets";
import {
  buildShareableArtifact,
  DiscordSocialConnector,
  FarcasterSocialConnector,
  formatArtifactForChannel,
  loadSocialPolicyConfig,
  SocialPublisher,
  TelegramSocialConnector,
  XSocialConnector,
} from "../src/index.js";

function makeTempDir(): string {
  return mkdtempSync(join(tmpdir(), "nami-social-test-"));
}

function sampleReport(subject = "KXFEDDECISION-26DEC", summary = "Kalshi early-close clause diverges from Polymarket UMA 50-50 rules."): MarketAuditReport {
  return {
    venue: "cross-venue",
    subject,
    overallVerdict: "review",
    reasonCodes: ["KALSHI_CONTRACT_VERIFIED", "CROSS_VENUE_RULE_DIVERGENCE"],
    totalPaidUsd: 0.01,
    receiptUrls: ["https://www.tereno.xyz/api/v1/receipts/inv_demo_01"],
    limitations: ["Bounded check; not financial advice."],
    checks: [
      {
        capabilityId: "prediction.evidence",
        outcome: {
          ok: true,
          rail: "x402",
          paidUsd: 0.01,
          envelope: {
            verdict: "review",
            reasonCodes: ["KALSHI_CONTRACT_VERIFIED", "CROSS_VENUE_RULE_DIVERGENCE"],
            summary,
            receiptUrl: "https://www.tereno.xyz/api/v1/receipts/inv_demo_01",
            observedAt: "2026-11-28T10:00:00.000Z",
            cacheStatus: "hit",
            raw: {},
          },
        },
      },
    ],
  };
}

describe("@tereno/nami-social guardrails & artifact publishing", () => {
  it("builds bounded shareable artifacts, stays disabled by default, blocks private wallet leaks, and prevents duplicates", async () => {
    const dir = makeTempDir();
    try {
      const intelWallet = "0x71C7656EC7ab88b098defB751B7401B5f6d8976F" as const;
      const econCfg = loadEconomicConfig({ NAMI_HOME: dir }, { intelWalletAddress: intelWallet });
      const ledger = new EconomicLedger(econCfg.ledgerPath);
      const guard = new PolicyGuard(econCfg, ledger);

      const artifact = buildShareableArtifact(sampleReport());
      assert.equal(artifact.attribution, "Powered by Tereno");
      assert.ok(formatArtifactForChannel(artifact, "x").length <= 280);
      assert.ok(formatArtifactForChannel(artifact, "farcaster").length <= 320);

      // 1. Disabled by default
      const disabledPolicy = loadSocialPolicyConfig(econCfg, {});
      const disabledPub = new SocialPublisher(disabledPolicy, guard, [new DiscordSocialConnector({})]);
      const denied = await disabledPub.publish(artifact, ["discord"]);
      assert.equal(denied.allowed, false);
      assert.match(String(denied.reason), /SOCIAL_DISABLED/);

      // 2. Privacy guard blocks operator's private wallet address
      const leakArtifact = buildShareableArtifact(sampleReport(intelWallet, `Wallet ${intelWallet} checked token`));
      const livePolicy = loadSocialPolicyConfig(econCfg, {
        NAMI_SOCIAL_ENABLED: "true",
        NAMI_SOCIAL_DRY_RUN: "false",
        NAMI_SOCIAL_MAX_POSTS_PER_DAY: "2",
      });
      let postCalls = 0;
      const mockFetch: typeof fetch = async () => {
        postCalls += 1;
        return new Response(JSON.stringify({ cast: { hash: "0xcast123" } }), { status: 200 });
      };
      const livePub = new SocialPublisher(livePolicy, guard, [
        new FarcasterSocialConnector(
          { NAMI_NEYNAR_API_KEY: "neynar-test", NAMI_NEYNAR_SIGNER_UUID: "signer-uuid" },
          mockFetch,
        ),
        new XSocialConnector({}, mockFetch),
      ]);

      const blockedLeak = await livePub.publish(leakArtifact, ["farcaster"]);
      assert.equal(blockedLeak.allowed, false);
      assert.match(String(blockedLeak.reason), /Privacy guard/);
      assert.equal(postCalls, 0);

      // 3. First authorized Farcaster publish succeeds; immediate duplicate is suppressed
      const first = await livePub.publish(artifact, ["farcaster"]);
      assert.equal(first.allowed, true);
      assert.equal(first.receipts[0]?.ok, true);
      assert.equal(postCalls, 1);

      const dup = await livePub.publish(artifact, ["farcaster"]);
      assert.equal(dup.receipts[0]?.ok, false);
      assert.match(String(dup.receipts[0]?.error), /DUPLICATE_SUPPRESSED/);
      assert.equal(postCalls, 1);

      // 4. Telegram connector formats Base reproduce command and delivers cleanly
      let tgCalls = 0;
      const tgFetch: typeof fetch = async (url) => {
        if (String(url).includes("api.telegram.org")) {
          tgCalls += 1;
          return new Response(JSON.stringify({ ok: true, result: { message_id: 42 } }), { status: 200 });
        }
        return new Response("{}", { status: 200 });
      };
      const baseReport = sampleReport("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", "High sell tax detected on Base launch.");
      baseReport.venue = "base";
      baseReport.overallVerdict = "block";
      const baseArtifact = buildShareableArtifact(baseReport);
      const tgText = formatArtifactForChannel(baseArtifact, "telegram");
      assert.ok(tgText.includes("npx @tereno/nami audit base 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 --free-trial"));
      assert.ok(tgText.includes("not financial advice"));
      const tgPub = new SocialPublisher(livePolicy, guard, [
        new TelegramSocialConnector({ NAMI_TELEGRAM_BOT_TOKEN: "123:abc", NAMI_TELEGRAM_CHAT_ID: "@nami_base_alerts" }, tgFetch),
      ]);
      const tgRes = await tgPub.publish(baseArtifact, ["telegram"]);
      assert.equal(tgRes.allowed, true);
      assert.equal(tgRes.receipts[0]?.ok, true);
      assert.equal(tgRes.receipts[0]?.externalId, "42");
      assert.equal(tgCalls, 1);

      // 5. Kill switch halts publishing immediately
      guard.engageKillSwitch("social_halt");
      const halted = await livePub.publish(artifact, ["farcaster"]);
      assert.equal(halted.allowed, false);
      assert.match(String(halted.reason), /KILL_SWITCH_ACTIVE/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
