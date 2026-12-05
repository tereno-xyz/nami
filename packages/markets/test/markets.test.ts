import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { generatePrivateKey } from "viem/accounts";
import {
  createSignerHandleFromKey,
  EconomicLedger,
  loadEconomicConfig,
  PolicyGuard,
} from "@tereno/nami-economics";
import { TerenoBridge } from "@tereno/nami-tereno-bridge";
import {
  BaseAdapter,
  BaseGuardedExecutor,
  encodeErc7579VerdictProofCalldata,
  KalshiAdapter,
  NamiWatchDaemon,
  PolymarketAdapter,
  QuestWorker,
  TERENO_GUARD_HOOK_BASE_MAINNET,
} from "../src/index.js";

function makeTempDir(): string {
  return mkdtempSync(join(tmpdir(), "nami-markets-test-"));
}

describe("@tereno/nami-markets adapters & QuestWorker", () => {
  it("audits Base tokens (full bundle) and discovers launches via Tereno", async () => {
    const dir = makeTempDir();
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const guard = new PolicyGuard(config, ledger);
      const bridge = new TerenoBridge({
        config,
        policyGuard: guard,
        ledger,
        prepaidToken: "trno_live_1234567890abcdef1234567890abcdef",
        fetchImpl: async (url) => {
          const href = String(url);
          if (href.includes("/api/v1/launches")) {
            return new Response(
              JSON.stringify({
                launches: [
                  { address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", symbol: "USDC", verdict: "allow" },
                ],
              }),
              { status: 200 },
            );
          }
          if (href.includes("token.launch.guard")) {
            return new Response(
              JSON.stringify({
                invocationId: "inv_launch_1",
                receiptUrl: "https://www.tereno.xyz/api/v1/receipts/inv_launch_1",
                result: { verdict: "allow", cacheStatus: "hit", reasonCodes: ["EXIT_SIM_PASSED"] },
              }),
              { status: 200 },
            );
          }
          if (href.includes("token.holders.guard")) {
            return new Response(
              JSON.stringify({
                invocationId: "inv_holders_1",
                receiptUrl: "https://www.tereno.xyz/api/v1/receipts/inv_holders_1",
                result: { verdict: "review", cacheStatus: "hit", reasonCodes: ["CONCENTRATED_TOP10"] },
              }),
              { status: 200 },
            );
          }
          return new Response(
            JSON.stringify({
              invocationId: "inv_cg_1",
              receiptUrl: "https://www.tereno.xyz/api/v1/receipts/inv_cg_1",
              result: { verdict: "allow", cacheStatus: "hit", reasonCodes: ["BYTECODE_OK"] },
            }),
            { status: 200 },
          );
        },
      });

      const baseAdapter = new BaseAdapter(config, bridge);
      const launches = await baseAdapter.discover();
      assert.equal(launches.length, 1);
      assert.equal(launches[0]?.verdict, "allow");

      const report = await baseAdapter.audit(
        { address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", mode: "full" },
        { origin: "cli", turnId: "base-full-1" },
      );
      // Worst-case verdict combining allow + review + allow -> review
      assert.equal(report.overallVerdict, "review");
      assert.equal(report.checks.length, 3);
      assert.equal(report.receiptUrls.length, 3);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("checks Polymarket geoblock compliance and audits Kalshi cross-venue rule divergence", async () => {
    const dir = makeTempDir();
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const guard = new PolicyGuard(config, ledger);

      const bridge = new TerenoBridge({
        config,
        policyGuard: guard,
        ledger,
        prepaidToken: "trno_live_1234567890abcdef1234567890abcdef",
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              invocationId: "inv_pred_1",
              receiptUrl: "https://www.tereno.xyz/api/v1/receipts/inv_pred_1",
              result: {
                verdict: "review",
                cacheStatus: "hit",
                reasonCodes: ["KALSHI_CONTRACT_VERIFIED", "CROSS_VENUE_RULE_DIVERGENCE"],
              },
            }),
            { status: 200 },
          ),
      });

      const poly = new PolymarketAdapter(config, bridge, async (url) => {
        if (String(url).includes("/api/geoblock")) {
          return new Response(JSON.stringify({ blocked: true, country: "US", region: "NY" }), { status: 200 });
        }
        return new Response("[]", { status: 200 });
      });

      const polyElig = await poly.checkEligibility();
      assert.equal(polyElig.readAllowed, true);
      assert.equal(polyElig.executionAllowed, false);
      assert.equal(polyElig.country, "US");

      const kalshi = new KalshiAdapter(config, bridge, fetch, {});
      const kalshiElig = await kalshi.checkEligibility();
      assert.equal(kalshiElig.readAllowed, true);
      assert.equal(kalshiElig.executionAllowed, false);

      const diffReport = await kalshi.audit(
        {
          question: "Will the Fed cut rates in December 2026?",
          ticker: "KXFEDDECISION-26DEC",
          compareVenues: true,
        },
        { origin: "cli", turnId: "kalshi-1" },
      );
      assert.equal(diffReport.venue, "cross-venue");
      assert.equal(diffReport.overallVerdict, "review");
      assert.ok(diffReport.reasonCodes.includes("CROSS_VENUE_RULE_DIVERGENCE"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("solves an open Γρίφος contract quest via local byo_compute and records Day-Zero credit", async () => {
    const dir = makeTempDir();
    try {
      const signer = createSignerHandleFromKey(generatePrivateKey(), "intel");
      const config = loadEconomicConfig({ NAMI_HOME: dir }, { intelWalletAddress: signer.address });
      const ledger = new EconomicLedger(config.ledgerPath);
      const guard = new PolicyGuard(config, ledger);

      const bridge = new TerenoBridge({
        config,
        policyGuard: guard,
        ledger,
        intelSigner: signer,
        fetchImpl: async (url) => {
          const href = String(url);
          if (href.includes("/claim")) {
            return new Response(JSON.stringify({ ok: true, status: "CLAIMED" }), { status: 200 });
          }
          if (href.includes("/submit")) {
            return new Response(
              JSON.stringify({ ok: true, verified: true, reward: { creditAwardedUsd: 0.07 } }),
              { status: 200 },
            );
          }
          return new Response(
            JSON.stringify({
              quests: [
                {
                  questId: "q_base_01",
                  type: "contract_investigation",
                  status: "OPEN",
                  target: "0x4200000000000000000000000000000000000006",
                  title: "Verify Base WETH bytecode",
                },
              ],
            }),
            { status: 200 },
          );
        },
      });

      const worker = new QuestWorker(config, bridge, ledger, async () => ({
        address: "0x4200000000000000000000000000000000000006",
        computedAtBlock: 60_000_000,
        isContract: true,
        bytecodeBytes: 1200,
        bytecodeHash: "0x1111111111111111111111111111111111111111111111111111111111111111",
        eip1967Implementation: null,
        paused: false,
        detectedRiskSelectors: [],
        verdict: "allow",
      }));

      const solved = await worker.solveContractQuest();
      assert.equal(solved.solved, true);
      assert.equal(solved.executionMode, "byo_compute");
      assert.equal(solved.creditEarnedUsd, 0.07);

      const summary = ledger.summarize({
        intelDailyCapUsd: config.dailyIntelBudgetUsd,
        llmDailyCapUsd: config.dailyLlmBudgetUsd,
        killSwitchActive: false,
      });
      assert.equal(summary.creditsEarnedTotalUsd, 0.07);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("enforces fail-closed BaseGuardedExecutor, exact approve calldata, ERC-7579 proof encoding, and watch daemon kill switch", async () => {
    const dir = makeTempDir();
    try {
      const intelSigner = createSignerHandleFromKey(generatePrivateKey(), "intel");
      const tradeSigner = createSignerHandleFromKey(generatePrivateKey(), "trade");
      const config = loadEconomicConfig(
        { NAMI_HOME: dir, NAMI_EXECUTION_ENABLED: "true", NAMI_DRY_RUN: "true" },
        { intelWalletAddress: intelSigner.address, tradeWalletAddress: tradeSigner.address },
      );
      const ledger = new EconomicLedger(config.ledgerPath);
      const guard = new PolicyGuard(config, ledger);

      // Same wallet as intel throws immediately
      assert.throws(
        () => new BaseGuardedExecutor(config, guard, intelSigner),
        /tradeSigner cannot match intelWalletAddress/,
      );

      const executor = new BaseGuardedExecutor(config, guard, tradeSigner);
      const proofCall = encodeErc7579VerdictProofCalldata(
        {
          invocationId: "inv_1",
          capabilityId: "token.launch.guard",
          subject: "0x4200000000000000000000000000000000000006",
          verdict: "allow",
          validUntilBlock: 60_000_050n,
          computedAtBlock: 60_000_000n,
          inputHash: "sha256:abc",
          timestamp: 1_795_000_000n,
        },
        `0x${"11".repeat(65)}`,
      );
      assert.equal(proofCall.to, TERENO_GUARD_HOOK_BASE_MAINNET);
      assert.match(proofCall.data, /^0x[a-f0-9]+$/i);

      // Dry-run generates exact approve + swap preview when verdict == allow
      const dryPlan = executor.prepareGuardedSwap({
        tokenOut: "0x4200000000000000000000000000000000000006",
        amountInUsdc: 5,
        minAmountOutUnits: 1n,
        humanApproved: true,
        turnId: "swap-1",
        auditReport: {
          venue: "base",
          subject: "0x4200000000000000000000000000000000000006",
          overallVerdict: "allow",
          reasonCodes: ["EXIT_SIM_PASSED"],
          totalPaidUsd: 0.02,
          checks: [],
          receiptUrls: ["https://www.tereno.xyz/api/v1/receipts/inv_1"],
          limitations: [],
        },
      });
      assert.equal(dryPlan.allowed, false);
      assert.equal(dryPlan.dryRun, true);
      assert.ok(dryPlan.approveTx?.data.startsWith("0x095ea7b3"));
      // SwapRouter02 multicall(uint256 deadline, bytes[] data) wrapping exactInputSingle (04e45aaf)
      assert.ok(dryPlan.swapTx?.data.startsWith("0x5ae401dc"));
      assert.ok(dryPlan.swapTx?.data.includes("04e45aaf"));

      // Zero slippage (minAmountOutUnits <= 0n) must be rejected
      assert.throws(
        () =>
          executor.prepareGuardedSwap({
            tokenOut: "0x4200000000000000000000000000000000000006",
            amountInUsdc: 5,
            minAmountOutUnits: 0n,
            humanApproved: true,
            turnId: "swap-zero-min",
            auditReport: {
              venue: "base",
              subject: "0x4200000000000000000000000000000000000006",
              overallVerdict: "allow",
              reasonCodes: [],
              totalPaidUsd: 0.02,
              checks: [],
              receiptUrls: [],
              limitations: [],
            },
          }),
        /minAmountOutUnits/,
      );

      // Audit report for a different token must NOT authorize swap preview
      const mismatchedPlan = executor.prepareGuardedSwap({
        tokenOut: "0x4200000000000000000000000000000000000006",
        amountInUsdc: 5,
        minAmountOutUnits: 1n,
        humanApproved: true,
        turnId: "swap-mismatch",
        auditReport: {
          venue: "base",
          subject: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
          overallVerdict: "allow",
          reasonCodes: [],
          totalPaidUsd: 0.02,
          checks: [],
          receiptUrls: [],
          limitations: [],
        },
      });
      assert.equal(mismatchedPlan.allowed, false);
      assert.equal(mismatchedPlan.swapTx, undefined);

      // Watcher daemon respects kill switch and deduplicates identical polling ticks
      const bridge = new TerenoBridge({
        config,
        policyGuard: guard,
        ledger,
        fetchImpl: async (url) => {
          if (String(url).includes("/api/v1/launches")) {
            return new Response(
              JSON.stringify({
                launches: [{ address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", symbol: "USDC", verdict: "allow" }],
              }),
              { status: 200 },
            );
          }
          return new Response(
            JSON.stringify({
              quests: [{ questId: "q_dedupe_1", type: "contract_investigation", status: "OPEN", target: "0x4200000000000000000000000000000000000006", title: "Audit WETH" }],
            }),
            { status: 200 },
          );
        },
      });
      const daemon = new NamiWatchDaemon({
        baseAdapter: new BaseAdapter(config, bridge),
        questWorker: new QuestWorker(config, bridge, ledger),
        policyGuard: guard,
      });
      const firstTick = await daemon.runTick();
      assert.equal(firstTick.length, 2); // 1 new launch + 1 new quest
      const secondTick = await daemon.runTick();
      assert.equal(secondTick.length, 0); // ZERO duplicate spam on identical state!

      guard.engageKillSwitch("test_watch_halt");
      const haltedEvents = await daemon.runTick();
      assert.equal(haltedEvents[0]?.kind, "kill_switch_halt");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("auto-solves already-discovered Base quests when enabled later and respects canAutoSolve gate", async () => {
    const dir = makeTempDir();
    try {
      const intelSigner = createSignerHandleFromKey(generatePrivateKey(), "intel");
      const config = loadEconomicConfig({ NAMI_HOME: dir }, { intelWalletAddress: intelSigner.address });
      const ledger = new EconomicLedger(config.ledgerPath);
      const guard = new PolicyGuard(config, ledger);
      let submitCount = 0;
      const bridge = new TerenoBridge({
        config,
        policyGuard: guard,
        ledger,
        intelSigner,
        fetchImpl: async (url) => {
          const href = String(url);
          if (href.includes("/api/v1/launches")) return new Response(JSON.stringify({ launches: [] }), { status: 200 });
          if (href.includes("/api/v1/quests") && !href.includes("/claim") && !href.includes("/submit")) {
            return new Response(
              JSON.stringify({
                quests: [
                  {
                    questId: "q_auto_1",
                    type: "contract_investigation",
                    status: "OPEN",
                    target: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
                    title: "Verify Base USDC",
                  },
                ],
              }),
              { status: 200 },
            );
          }
          if (href.includes("/claim")) return new Response(JSON.stringify({ ok: true }), { status: 200 });
          if (href.includes("/submit")) {
            submitCount += 1;
            return new Response(JSON.stringify({ ok: true, reward: { creditAwardedUsd: 0.005 } }), { status: 200 });
          }
          return new Response("{}", { status: 200 });
        },
      });
      const fakeInspector = async () => ({
        address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const,
        computedAtBlock: 123456,
        isContract: true,
        bytecodeBytes: 100,
        bytecodeHash: "0xabc" as const,
        eip1967Implementation: null,
        paused: false,
        detectedRiskSelectors: [],
        verdict: "allow" as const,
      });
      let consentGranted = false;
      const daemon = new NamiWatchDaemon({
        baseAdapter: new BaseAdapter(config, bridge),
        questWorker: new QuestWorker(config, bridge, ledger, fakeInspector),
        policyGuard: guard,
        autoSolveQuests: false,
        canAutoSolve: () => consentGranted,
      });

      // Tick 1: discovers quest while autoSolve is off
      const t1 = await daemon.runTick();
      assert.equal(t1.some((e) => e.kind === "quest_discovered"), true);
      assert.equal(submitCount, 0);

      // Enabling autoSolve without consent still does not submit
      daemon.updateConfig({ autoSolveQuests: true });
      await daemon.runTick();
      assert.equal(submitCount, 0);

      // Once consent is granted, already-discovered quest is solved once (and not re-submitted on next tick)
      consentGranted = true;
      const t3 = await daemon.runTick();
      assert.equal(t3.some((e) => e.kind === "quest_solved"), true);
      assert.equal(submitCount, 1);

      const t4 = await daemon.runTick();
      assert.equal(t4.some((e) => e.kind === "quest_solved"), false);
      assert.equal(submitCount, 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
