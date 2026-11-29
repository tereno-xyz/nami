import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createNamiProgram } from "../src/index.js";

function makeTempDir(): string {
  return mkdtempSync(join(tmpdir(), "nami-cli-test-"));
}

async function runCli(
  args: string[],
  env: Record<string, string | undefined>,
  fetchImpl?: typeof fetch,
): Promise<{ out: string[]; err: string[] }> {
  const out: string[] = [];
  const err: string[] = [];
  const prevExitCode = process.exitCode;
  process.exitCode = 0;
  try {
    const program = createNamiProgram({
      env,
      fetchImpl,
      write: (line) => out.push(line),
      writeError: (line) => err.push(line),
    });
    await program.parseAsync(["node", "nami", ...args]);
  } finally {
    process.exitCode = prevExitCode;
  }
  return { out, err };
}

describe("@tereno/nami CLI end-to-end", () => {
  it("runs init --non-interactive with encrypted keystore, checks budget, engages kill switch, and blocks audits", async () => {
    const dir = makeTempDir();
    try {
      const env = { NAMI_HOME: dir };

      // 1. Init with encrypted keystore + guided options + activation.json
      const initRes = await runCli(
        [
          "init",
          "--non-interactive",
          "--provider",
          "gaib-kiosk",
          "--markets",
          "base,kalshi",
          "--passphrase",
          "super-secret-pass",
          "--skip-first-audit",
        ],
        env,
        async () => new Response(JSON.stringify({ capabilities: [] }), { status: 200 }),
      );
      assert.ok(initRes.out.join("\n").includes("NAMI initialized"));
      assert.equal(existsSync(join(dir, "config.json")), true);
      assert.equal(existsSync(join(dir, "activation.json")), true);
      assert.equal(existsSync(join(dir, "intel.keystore.json")), true);
      assert.equal(statSync(join(dir, "intel.keystore.json")).mode & 0o777, 0o600);

      // 1b. Recover WAL JSON
      const recRes = await runCli(["recover", "--json"], env);
      const recData = JSON.parse(recRes.out.join("\n")) as { pendingCount: number };
      assert.equal(recData.pendingCount, 0);

      // 2. Budget JSON
      const budgetRes = await runCli(["budget", "--json"], env);
      const summary = JSON.parse(budgetRes.out.join("\n")) as {
        intelDailyCapUsd: number;
        killSwitchActive: boolean;
      };
      assert.equal(summary.intelDailyCapUsd, 1);
      assert.equal(summary.killSwitchActive, false);

      // 2b. CLI checks refuse before owner notice acceptance; `nami consent accept --yes` records 0600 consent.json
      let preConsentFetch = false;
      const preConsent = await runCli(
        ["audit", "base", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", "--free-trial", "--json"],
        env,
        async () => {
          preConsentFetch = true;
          return new Response("{}", { status: 200 });
        },
      );
      assert.equal(preConsentFetch, false);
      const preConsentData = JSON.parse(preConsent.out.join("\n")) as { ok: boolean; consentRequired: boolean };
      assert.equal(preConsentData.ok, false);
      assert.equal(preConsentData.consentRequired, true);

      // 2b-ii. `nami watch --solve-quests --once` also requires owner notice acceptance before auto-solving
      const preConsentWatch = await runCli(
        ["watch", "--solve-quests", "--once", "--no-dashboard"],
        env,
        async () => {
          preConsentFetch = true;
          return new Response("{}", { status: 200 });
        },
      );
      assert.equal(preConsentFetch, false);
      assert.ok(preConsentWatch.out.join("\n").includes("NOTICE REQUIRED"));

      const consentRes = await runCli(["consent", "accept", "--yes", "--json"], env);
      const consentData = JSON.parse(consentRes.out.join("\n")) as { ok: boolean; consent: { accepted: boolean } };
      assert.equal(consentData.ok, true);
      assert.equal(consentData.consent.accepted, true);
      assert.equal(statSync(join(dir, "consent.json")).mode & 0o777, 0o600);

      // 2c. Paid CLI audit requires explicit --yes confirmation in non-interactive mode
      let unconfirmedFetch = false;
      const unconfirmedPaid = await runCli(
        ["audit", "base", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", "--json"],
        env,
        async () => {
          unconfirmedFetch = true;
          return new Response("{}", { status: 200 });
        },
      );
      assert.equal(unconfirmedFetch, false);
      const unconfirmedData = JSON.parse(unconfirmedPaid.out.join("\n")) as { ok: boolean; approvalRequired: boolean };
      assert.equal(unconfirmedData.ok, false);
      assert.equal(unconfirmedData.approvalRequired, true);

      // 3. Engage kill switch -> audit base must be blocked BEFORE network
      await runCli(["halt", "test_emergency"], env);
      let fetchCalled = false;
      const blockedRes = await runCli(
        ["audit", "base", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", "--free-trial", "--json"],
        env,
        async () => {
          fetchCalled = true;
          return new Response("{}", { status: 200 });
        },
      );
      assert.equal(fetchCalled, false);
      const report = JSON.parse(blockedRes.out.join("\n")) as {
        overallVerdict: string;
        reasonCodes: string[];
      };
      assert.equal(report.overallVerdict, "block");
      assert.ok(report.reasonCodes.includes("KILL_SWITCH_ACTIVE"));

      // 4. Release kill switch -> free-trial Kalshi cross-venue audit succeeds via MCP mock
      await runCli(["resume"], env);
      const marketRes = await runCli(
        ["audit", "market", "KXFEDDECISION-26DEC", "--compare", "--free-trial", "--json"],
        { ...env, NAMI_ENABLE_PREDICTION_MARKETS: "true" },
        async (url) => {
          if (String(url).includes("/api/mcp")) {
            return new Response(
              JSON.stringify({
                jsonrpc: "2.0",
                id: "1",
                result: {
                  structuredContent: {
                    invocationId: "inv_mcp_trial_1",
                    receiptUrl: "https://www.tereno.xyz/api/v1/receipts/inv_mcp_trial_1",
                    result: {
                      verdict: "review",
                      cacheStatus: "hit",
                      reasonCodes: ["KALSHI_CONTRACT_VERIFIED", "CROSS_VENUE_RULE_DIVERGENCE"],
                    },
                  },
                },
              }),
              { status: 200 },
            );
          }
          return new Response("{}", { status: 200 });
        },
      );
      const marketReport = JSON.parse(marketRes.out.join("\n")) as {
        venue: string;
        overallVerdict: string;
        reasonCodes: string[];
      };
      assert.equal(marketReport.venue, "cross-venue");
      assert.equal(marketReport.overallVerdict, "review");
      assert.ok(marketReport.reasonCodes.includes("CROSS_VENUE_RULE_DIVERGENCE"));

      // 5. One-shot nami chat deterministic budget check
      const chatRes = await runCli(["chat", "--provider", "none", "-m", "show budget"], env);
      assert.ok(chatRes.out.join("\n").includes("NAMI Economic Ledger"));

      // 6. Product metrics JSON reports fork-ready distribution, activation, and social defaults
      const metricsRes = await runCli(["metrics", "--json"], {
        ...env,
        NAMI_DISTRIBUTION_ID: "custom-desk-fork",
        NAMI_ERC8004_AGENT_ID: "42001",
      });
      const metrics = JSON.parse(metricsRes.out.join("\n")) as {
        cohort: string;
        distribution: { distributionId: string; isFork: boolean; erc8004AgentId?: string };
        social: { enabled: boolean; dryRun: boolean; maxPostsPerDay: number };
      };
      assert.equal(metrics.cohort, "credit_or_free_trial");
      assert.equal(metrics.distribution.distributionId, "custom-desk-fork");
      assert.equal(metrics.distribution.isFork, true);
      assert.equal(metrics.distribution.erc8004AgentId, "42001");
      assert.equal(metrics.social.enabled, false);
      assert.equal(metrics.social.dryRun, true);

      // 7. Social publish preview builds receipt-backed artifact; --send refused when disabled
      const mockMcpFetch: typeof fetch = async () =>
        new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: "1",
            result: {
              structuredContent: {
                invocationId: "inv_pub_1",
                receiptUrl: "https://www.tereno.xyz/api/v1/receipts/inv_pub_1",
                result: {
                  verdict: "allow",
                  cacheStatus: "hit",
                  computedAtBlock: 59700001,
                  reasonCodes: ["BYTECODE_VERIFIED"],
                  summary: "Base USDC bytecode verified.",
                },
              },
            },
          }),
          { status: 200 },
        );

      const previewRes = await runCli(
        [
          "publish",
          "preview",
          "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
          "--venue",
          "base",
          "--channel",
          "farcaster",
          "--free-trial",
          "--json",
        ],
        env,
        mockMcpFetch,
      );
      const preview = JSON.parse(previewRes.out.join("\n")) as {
        artifact: { verdict: string; publicEvidenceUrl: string; attribution: string };
        publishResult: { allowed: boolean; receipts: Array<{ dryRun: boolean; payloadPreview: string }> };
      };
      assert.equal(preview.artifact.verdict, "allow");
      assert.equal(preview.artifact.attribution, "Powered by Tereno");
      assert.equal(preview.publishResult.allowed, true);
      assert.equal(preview.publishResult.receipts[0]?.dryRun, true);
      assert.ok(preview.publishResult.receipts[0]?.payloadPreview.includes("Powered by Tereno"));

      const liveRefused = await runCli(
        [
          "publish",
          "preview",
          "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
          "--venue",
          "base",
          "--channel",
          "farcaster",
          "--free-trial",
          "--send",
          "--json",
        ],
        env,
        mockMcpFetch,
      );
      const refused = JSON.parse(liveRefused.out.join("\n")) as {
        publishResult: { allowed: boolean; reason?: string };
      };
      assert.equal(refused.publishResult.allowed, false);
      assert.match(refused.publishResult.reason ?? "", /SOCIAL_DISABLED/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
