import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  EconomicLedger,
  loadDistributionManifest,
  loadEconomicConfig,
  PolicyGuard,
} from "@tereno-xyz/nami-economics";
import { TerenoBridge } from "../src/index.js";

function makeTempDir(): string {
  return mkdtempSync(join(tmpdir(), "nami-bridge-test-"));
}

describe("@tereno-xyz/nami-tereno-bridge", () => {
  it("refreshes catalog prices dynamically and fetches NEWS", async () => {
    const dir = makeTempDir();
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const guard = new PolicyGuard(config, ledger);

      const bridge = new TerenoBridge({
        config,
        policyGuard: guard,
        ledger,
        fetchImpl: async (url) => {
          const href = String(url);
          if (href.includes("/api/v1/capabilities")) {
            return new Response(
              JSON.stringify({
                capabilities: [
                  {
                    id: "prediction.evidence",
                    constraints: { ttlSeconds: 1800 },
                    pricing: { cacheHitUsd: 0.01, fingerprintHitUsd: 0.02, cacheMissUsd: 0.06 },
                  },
                ],
              }),
              { status: 200 },
            );
          }
          if (href.includes("/api/v1/clients")) {
            return new Response(
              JSON.stringify({
                news: [{ date: "2026-11-27", title: "Kalshi cross-venue live", summary: "Native Kalshi support." }],
              }),
              { status: 200 },
            );
          }
          return new Response("not found", { status: 404 });
        },
      });

      const refreshed = await bridge.refreshCatalog();
      assert.equal(refreshed, true);
      assert.equal(bridge.getPriceTier("prediction.evidence").cacheMissUsd, 0.06);

      const updates = await bridge.checkClientUpdates();
      assert.equal(updates?.news?.[0]?.title, "Kalshi cross-venue live");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("blocks over-budget calls before touching network and routes Kalshi cross-venue over prepaid rail", async () => {
    const dir = makeTempDir();
    try {
      const config = loadEconomicConfig({
        NAMI_HOME: dir,
        NAMI_MAX_PRICE_USD: "0.05",
        NAMI_DAILY_INTEL_BUDGET_USD: "0.20",
      });
      const ledger = new EconomicLedger(config.ledgerPath);
      const guard = new PolicyGuard(config, ledger);

      let fetchCalls = 0;
      let capturedUrl = "";
      let capturedBody = "";
      let capturedAuth = "";
      let capturedClient = "";

      const bridge = new TerenoBridge({
        config,
        policyGuard: guard,
        ledger,
        prepaidToken: "trno_live_1234567890abcdef1234567890abcdef",
        fetchImpl: async (url, init) => {
          fetchCalls += 1;
          capturedUrl = String(url);
          capturedBody = String(init?.body ?? "");
          const h = new Headers(init?.headers);
          capturedAuth = h.get("authorization") ?? "";
          capturedClient = h.get("x-tereno-client") ?? "";
          return new Response(
            JSON.stringify({
              invocationId: "inv_kalshi_01",
              receiptUrl: "https://www.tereno.xyz/api/v1/receipts/inv_kalshi_01",
              result: {
                verdict: "review",
                cacheStatus: "hit",
                reasonCodes: ["KALSHI_CONTRACT_VERIFIED", "CROSS_VENUE_RULE_DIVERGENCE"],
                summary: "Kalshi early-close clause diverges from Polymarket UMA rules.",
              },
            }),
            { status: 200 },
          );
        },
      });

      // 1. token.launch.guard miss ($0.07) exceeds $0.05 cap -> blocked BEFORE network
      const blocked = await bridge.invokeCapability(
        { capabilityId: "token.launch.guard", address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" },
        { origin: "cli", turnId: "t1" },
      );
      assert.equal(blocked.ok, false);
      assert.equal(blocked.blockedByPolicy, true);
      assert.equal(blocked.policyReasonCode, "PER_CALL_CAP_EXCEEDED");
      assert.equal(fetchCalls, 0);

      // 2. Kalshi cross-venue prediction.evidence ($0.05 <= cap) -> succeeds & records hit spend ($0.01)
      const outcome = await bridge.invokeCapability(
        {
          capabilityId: "prediction.evidence",
          question: "Will the Fed cut rates in December 2026?",
          market: "cross-venue",
          context: { ticker: "KXFEDDECISION-26DEC", compareVenues: true },
        },
        { origin: "cli", turnId: "t2" },
      );
      assert.equal(outcome.ok, true);
      assert.equal(outcome.rail, "prepaid");
      assert.equal(outcome.paidUsd, 0.01);
      assert.equal(outcome.envelope?.verdict, "review");
      assert.ok(capturedUrl.includes("via=nami"));
      assert.ok(capturedBody.includes("KXFEDDECISION-26DEC"));
      assert.equal(capturedAuth, "Bearer trno_live_1234567890abcdef1234567890abcdef");
      assert.match(capturedClient, /^nami\//);
      assert.equal(ledger.intelSpentForDay(), 0.01);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("propagates fork DistributionManifest & ERC-8004 headers and respects telemetryMode=off", async () => {
    const dir = makeTempDir();
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const guard = new PolicyGuard(config, ledger);

      let capturedUrl = "";
      let capturedClient: string | null = null;
      let capturedAgentId: string | null = null;

      const forkBridge = new TerenoBridge({
        config,
        policyGuard: guard,
        ledger,
        distribution: loadDistributionManifest(dir, {
          NAMI_DISTRIBUTION_ID: "acme-bot",
          NAMI_CLIENT_VERSION: "1.2.0",
          NAMI_ERC8004_AGENT_ID: "9001",
        }),
        fetchImpl: async (url, init) => {
          capturedUrl = String(url);
          const h = new Headers(init?.headers);
          capturedClient = h.get("x-tereno-client");
          capturedAgentId = h.get("x-tereno-erc8004-agent-id");
          return new Response(JSON.stringify({ launches: [] }), { status: 200 });
        },
      });

      await forkBridge.fetchLaunches();
      assert.ok(capturedUrl.includes("via=fork%3Aacme-bot"));
      assert.equal(capturedClient, "acme-bot/1.2.0");
      assert.equal(capturedAgentId, "9001");

      const silentBridge = new TerenoBridge({
        config,
        policyGuard: guard,
        ledger,
        distribution: loadDistributionManifest(dir, {
          NAMI_DISTRIBUTION_ID: "silent-fork",
          NAMI_TELEMETRY_MODE: "off",
        }),
        fetchImpl: async (url, init) => {
          capturedUrl = String(url);
          const h = new Headers(init?.headers);
          capturedClient = h.get("x-tereno-client");
          capturedAgentId = h.get("x-tereno-erc8004-agent-id");
          return new Response(JSON.stringify({ launches: [] }), { status: 200 });
        },
      });

      await silentBridge.fetchLaunches();
      assert.equal(capturedUrl.includes("via="), false);
      assert.equal(capturedClient, null);
      assert.equal(capturedAgentId, null);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
