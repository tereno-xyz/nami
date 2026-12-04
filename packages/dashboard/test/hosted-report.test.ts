import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { EconomicLedger, loadEconomicConfig, PolicyGuard } from "@tereno/nami-economics";
import {
  buildWeeklyReport,
  formatWeeklyReport,
  hostedModeFromEnv,
  HOSTED_PROXY_HEADER,
  NAMI_NOTICE_ACKS,
  NAMI_NOTICE_VERSION,
  startLocalDashboard,
} from "../src/index.js";

const SECRET = "s".repeat(48);
const ORIGIN = "https://cloud.example.com";

describe("hosted mode (NAMI Cloud gateway)", () => {
  it("parses env strictly and stays local-only when unset", () => {
    assert.equal(hostedModeFromEnv({}), null);
    assert.throws(() => hostedModeFromEnv({ NAMI_HOSTED_PROXY_SECRET: "short", NAMI_PUBLIC_ORIGIN: ORIGIN }));
    assert.throws(() => hostedModeFromEnv({ NAMI_HOSTED_PROXY_SECRET: SECRET, NAMI_PUBLIC_ORIGIN: "https://x.com/path" }));
    assert.throws(() => hostedModeFromEnv({ NAMI_HOSTED_PROXY_SECRET: SECRET }));
    const h = hostedModeFromEnv({ NAMI_HOSTED_PROXY_SECRET: SECRET, NAMI_PUBLIC_ORIGIN: "https://Cloud.Example.com/", NAMI_HOSTED_LABEL: "Ana" });
    assert.deepEqual(h, { proxySecret: SECRET, publicOrigin: ORIGIN, label: "Ana" });
  });

  it("only accepts API calls that carry the gateway secret, from the public origin", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nami-hosted-test-"));
    let dash: Awaited<ReturnType<typeof startLocalDashboard>> | null = null;
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const policyGuard = new PolicyGuard(config, ledger);
      dash = await startLocalDashboard({
        config,
        ledger,
        policyGuard,
        port: 0,
        hosted: { proxySecret: SECRET, publicOrigin: ORIGIN, label: "Ana" },
      });

      // No secret: refused, even from 127.0.0.1 (other tenants share loopback).
      assert.equal((await fetch(`${dash.url}/api/state`)).status, 403);
      // Wrong secret: refused.
      assert.equal((await fetch(`${dash.url}/api/state`, { headers: { [HOSTED_PROXY_HEADER]: "x".repeat(48) } })).status, 403);
      // Right secret but a foreign browser origin: refused.
      const foreign = await fetch(`${dash.url}/api/consent`, {
        method: "POST",
        headers: { [HOSTED_PROXY_HEADER]: SECRET, origin: "https://evil.example", "content-type": "application/json" },
        body: JSON.stringify({ version: NAMI_NOTICE_VERSION, acks: [...NAMI_NOTICE_ACKS] }),
      });
      assert.equal(foreign.status, 403);

      // Gateway with the public origin: allowed, and the console knows it is hosted.
      const ok = await fetch(`${dash.url}/api/state`, { headers: { [HOSTED_PROXY_HEADER]: SECRET, origin: ORIGIN } });
      assert.equal(ok.status, 200);
      const state = (await ok.json()) as { hosted: { publicOrigin: string; label: string } | null };
      assert.deepEqual(state.hosted, { publicOrigin: ORIGIN, label: "Ana" });

      const sess = await fetch(`${dash.url}/api/companion-session`, { headers: { [HOSTED_PROXY_HEADER]: SECRET, origin: ORIGIN } });
      const sessBody = (await sess.json()) as { wsUrl: string | null; wsPath: string };
      assert.equal(sessBody.wsUrl, null, "hosted console must build the socket URL from its own origin");
      assert.equal(sessBody.wsPath, "/ws/companion");
    } finally {
      if (dash) await dash.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("weekly report card", () => {
  it("counts only the last 7 days of the ledger and never invents numbers", () => {
    const now = new Date("2026-12-04T12:00:00Z");
    const report = buildWeeklyReport({
      now,
      entries: [
        { type: "capability_spend", at: "2026-12-03T10:00:00Z", capabilityId: "contract.guard", subject: "0x1", cacheStatus: "hit", rail: "x402", listPriceUsd: 0.01, netPaidUsd: 0.01, creditAppliedUsd: 0 },
        { type: "capability_spend", at: "2026-12-02T10:00:00Z", capabilityId: "token.launch.guard", subject: "0x2", cacheStatus: "miss", rail: "credit", listPriceUsd: 0.07, netPaidUsd: 0.02, creditAppliedUsd: 0.05 },
        { type: "capability_spend", at: "2026-11-20T10:00:00Z", capabilityId: "contract.guard", subject: "0x3", cacheStatus: "miss", rail: "x402", listPriceUsd: 0.03, netPaidUsd: 0.03, creditAppliedUsd: 0 },
        { type: "llm_spend", at: "2026-12-04T09:00:00Z", provider: "ollama", model: "llama3.1:8b", inputTokens: 10, outputTokens: 10, estimatedCostUsd: 0 },
        { type: "credit_earned", at: "2026-12-01T10:00:00Z", source: "quest_day_zero", amountUsd: 0.07 },
        { type: "credit_earned", at: "2026-12-03T11:00:00Z", source: "reuse_dividend", amountUsd: 0.002 },
      ],
      watcherStats: { seenLaunches: 12, tickCount: 40 },
      launches: [{ verdict: "block" }, { verdict: "review" }, { verdict: "allow" }, { verdict: "block" }],
    });
    assert.equal(report.checks, 2);
    assert.equal(report.cacheHits, 1);
    assert.equal(report.checksSpendUsd, 0.03);
    assert.equal(report.creditsAppliedUsd, 0.05);
    assert.equal(report.questsVerified, 1);
    assert.equal(report.creditsEarnedUsd, 0.072);
    assert.equal(report.reuseDividendsUsd, 0.002);
    assert.deepEqual(report.sinceStart, { launchesWatched: 12, flaggedBlock: 2, flaggedReview: 1, ticks: 40 });
    assert.match(formatWeeklyReport(report), /not yield/);
  });
});
