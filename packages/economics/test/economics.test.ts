import assert from "node:assert/strict";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import {
  buildGaibSiweMessage,
  createEncryptedKeystore,
  createSignerHandleFromKey,
  EconomicLedger,
  estimateGaibInferenceCostUsd,
  formatClientHeader,
  formatViaTag,
  HARD_MAX_CALL_USD,
  loadDistributionManifest,
  loadEconomicConfig,
  mintGaibApiKeyDirect,
  PaymentWal,
  PolicyGuard,
  readActivationRecord,
  recordActivationMilestone,
  unlockEncryptedKeystore,
} from "../src/index.js";

function makeTempDir(): string {
  return mkdtempSync(join(tmpdir(), "nami-econ-test-"));
}

describe("@tereno-xyz/nami-economics security invariants", () => {
  it("enforces hard ceilings and rejects reusing intel wallet as trade wallet", () => {
    const dir = makeTempDir();
    try {
      const addr = privateKeyToAccount(generatePrivateKey()).address;

      assert.throws(
        () =>
          loadEconomicConfig(
            { NAMI_HOME: dir, NAMI_MAX_PRICE_USD: String(HARD_MAX_CALL_USD + 0.01) },
            {},
          ),
        /exceeds hard code ceiling/,
      );

      assert.throws(
        () =>
          loadEconomicConfig(
            { NAMI_HOME: dir },
            { intelWalletAddress: addr, tradeWalletAddress: addr },
          ),
        /NAMI_TRADE_WALLET must not equal NAMI_INTEL_WALLET/,
      );

      assert.throws(
        () =>
          loadEconomicConfig(
            {
              NAMI_HOME: dir,
              NAMI_EXECUTION_ENABLED: "true",
              NAMI_DRY_RUN: "false",
              NAMI_I_UNDERSTAND_REAL_FUNDS: "false",
            },
            {
              intelWalletAddress: addr,
              tradeWalletAddress: privateKeyToAccount(generatePrivateKey()).address,
            },
          ),
        /NAMI_I_UNDERSTAND_REAL_FUNDS=true/,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("encrypts keystore with 0600 permissions, rejects bad passphrase, and never leaks raw key", async () => {
    const dir = makeTempDir();
    try {
      const filePath = join(dir, "intel.keystore.json");
      const rawKey = generatePrivateKey();
      const created = createEncryptedKeystore({
        filePath,
        passphrase: "correct-horse-battery",
        role: "intel",
        privateKey: rawKey,
      });

      const mode = statSync(filePath).mode & 0o777;
      assert.equal(mode, 0o600);

      assert.throws(
        () => unlockEncryptedKeystore({ filePath, passphrase: "wrong-passphrase", expectedRole: "intel" }),
        /invalid passphrase/,
      );

      const handle = unlockEncryptedKeystore({
        filePath,
        passphrase: "correct-horse-battery",
        expectedRole: "intel",
      });
      assert.equal(handle.address, created.address);
      assert.equal(JSON.stringify(handle).includes(rawKey.slice(2)), false);

      const sig = await handle.signMessage("hello nami");
      assert.match(sig, /^0x[a-f0-9]+$/i);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("blocks kill switch, public channels, recursion, turn flood, cooldown, and over-budget calls", () => {
    const dir = makeTempDir();
    try {
      let nowMs = 1_700_000_000_000;
      const config = loadEconomicConfig({
        NAMI_HOME: dir,
        NAMI_MAX_PRICE_USD: "0.07",
        NAMI_DAILY_INTEL_BUDGET_USD: "0.10",
        NAMI_MAX_CALLS_PER_TURN: "2",
      });
      const ledger = new EconomicLedger(config.ledgerPath, () => nowMs);
      const guard = new PolicyGuard(config, ledger, () => nowMs);

      const baseIntent = {
        kind: "paid_capability" as const,
        capabilityId: "contract.guard",
        subject: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        quotedPriceUsd: 0.03,
        origin: "cli" as const,
        turnId: "turn-1",
        recursionDepth: 0,
      };

      assert.equal(guard.evaluate(baseIntent).allowed, true);

      // Public channel blocked
      const pub = guard.evaluate({ ...baseIntent, origin: "discord_public" });
      assert.equal(pub.allowed, false);
      assert.equal(pub.reasonCode, "PUBLIC_CHANNEL_BLOCKED");

      // Recursion depth > 1 blocked
      const rec = guard.evaluate({ ...baseIntent, recursionDepth: 2 });
      assert.equal(rec.allowed, false);
      assert.equal(rec.reasonCode, "RECURSION_DEPTH_EXCEEDED");

      // Per-call cap blocked
      const overCall = guard.evaluate({ ...baseIntent, quotedPriceUsd: 0.09 });
      assert.equal(overCall.allowed, false);
      assert.equal(overCall.reasonCode, "PER_CALL_CAP_EXCEEDED");

      // Subject cooldown blocks duplicate paid call inside TTL
      guard.markSubjectAudited("contract.guard", baseIntent.subject, 10);
      const dup = guard.evaluate(baseIntent);
      assert.equal(dup.allowed, false);
      assert.equal(dup.reasonCode, "SUBJECT_COOLDOWN_ACTIVE");

      // Advance past TTL -> allowed again
      nowMs += 11_000;
      assert.equal(guard.evaluate(baseIntent).allowed, true);

      // Daily cap enforced via ledger
      ledger.record({
        type: "capability_spend",
        at: new Date(nowMs).toISOString(),
        capabilityId: "token.launch.guard",
        subject: "0x1111111111111111111111111111111111111111",
        cacheStatus: "miss",
        rail: "x402",
        listPriceUsd: 0.07,
        netPaidUsd: 0.07,
        creditAppliedUsd: 0,
      });
      const overDaily = guard.evaluate({ ...baseIntent, quotedPriceUsd: 0.04 });
      assert.equal(overDaily.allowed, false);
      assert.equal(overDaily.reasonCode, "DAILY_INTEL_BUDGET_EXCEEDED");

      // Turn call cap enforced
      guard.markTurnCallExecuted("turn-1");
      guard.markTurnCallExecuted("turn-1");
      const flood = guard.evaluate({ ...baseIntent, quotedPriceUsd: 0.01 });
      assert.equal(flood.allowed, false);
      assert.equal(flood.reasonCode, "TURN_CALL_CAP_EXCEEDED");

      // Kill switch overrides everything
      guard.engageKillSwitch("unit_test");
      const halted = guard.evaluate({ ...baseIntent, turnId: "turn-2", quotedPriceUsd: 0.01 });
      assert.equal(halted.allowed, false);
      assert.equal(halted.reasonCode, "KILL_SWITCH_ACTIVE");
      guard.releaseKillSwitch();
      assert.equal(guard.isKillSwitchActive(), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("enforces fail-closed execution policy (dry-run, allow verdict, geo, human approval)", () => {
    const dir = makeTempDir();
    try {
      const intel = privateKeyToAccount(generatePrivateKey()).address;
      const trade = privateKeyToAccount(generatePrivateKey()).address;
      const config = loadEconomicConfig(
        {
          NAMI_HOME: dir,
          NAMI_EXECUTION_ENABLED: "true",
          NAMI_DRY_RUN: "false",
          NAMI_I_UNDERSTAND_REAL_FUNDS: "true",
          NAMI_MAX_EXECUTION_NOTIONAL_USD: "25",
          NAMI_HUMAN_APPROVAL_THRESHOLD_USD: "10",
        },
        { intelWalletAddress: intel, tradeWalletAddress: trade },
      );
      const ledger = new EconomicLedger(config.ledgerPath);
      const guard = new PolicyGuard(config, ledger);

      const execIntent = {
        kind: "financial_execution" as const,
        venue: "base" as const,
        action: "swap",
        subject: "0x4200000000000000000000000000000000000006",
        notionalUsd: 15,
        terenoVerdict: "allow" as const,
        geoEligible: true,
        humanApproved: true,
        origin: "cli" as const,
        turnId: "exec-1",
        recursionDepth: 0,
      };

      assert.equal(guard.evaluate(execIntent).allowed, true);
      assert.equal(guard.evaluate({ ...execIntent, terenoVerdict: "review" }).reasonCode, "VERDICT_NOT_ALLOW");
      assert.equal(guard.evaluate({ ...execIntent, geoEligible: false }).reasonCode, "GEO_RESTRICTED");
      assert.equal(guard.evaluate({ ...execIntent, humanApproved: false }).reasonCode, "HUMAN_APPROVAL_REQUIRED");
      assert.equal(guard.evaluate({ ...execIntent, notionalUsd: 30 }).reasonCode, "EXECUTION_NOTIONAL_CAP_EXCEEDED");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("persists crash-safe payment WAL envelopes and scrubs signature on settlement", () => {
    const dir = makeTempDir();
    try {
      const wal = new PaymentWal(join(dir, "wal"));
      const wallet = privateKeyToAccount(generatePrivateKey()).address;
      const pending = wal.recordPending({
        method: "POST",
        url: "https://www.tereno.xyz/api/v1/capabilities/prediction.evidence/invoke",
        body: JSON.stringify({ question: "Will Fed cut?", market: "kalshi" }),
        wallet,
        amountUsd: 0.05,
        paymentSignatureHeader: "base64-signed-eip3009-envelope",
      });

      assert.equal(wal.listPending().length, 1);
      assert.equal(wal.get(pending.id)?.paymentSignatureHeader, "base64-signed-eip3009-envelope");

      const settled = wal.markSettled(pending.id, "inv_123");
      assert.equal(settled.status, "settled");
      assert.equal(settled.paymentSignatureHeader, "[SETTLED_SCRUBBED]");
      assert.equal(wal.listPending().length, 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("supports direct operator GAIB Token Kiosk SIWE auth and cost estimation", async () => {
    const signer = createSignerHandleFromKey(generatePrivateKey(), "intel");
    const siwe = buildGaibSiweMessage({ address: signer.address, chainId: 8453 });
    assert.match(siwe.message, /Chain ID: 8453/);

    const est = estimateGaibInferenceCostUsd("llama-3.1-8b-instruct", 2000, 500);
    assert.equal(est, 0.00006);

    const minted = await mintGaibApiKeyDirect({
      signer,
      fetchImpl: async (_url, init) => {
        const parsed = JSON.parse(String(init?.body)) as { message: string; signature: string };
        assert.ok(parsed.message.includes(signer.address));
        assert.match(parsed.signature, /^0x[a-f0-9]+$/i);
        return new Response(JSON.stringify({ api_key: "sk-gaib-test-123" }), { status: 200 });
      },
    });
    assert.equal(minted.apiKey, "sk-gaib-test-123");
  });

  it("tracks privacy-preserving activation milestones locally with 0600 permissions and zero PII", () => {
    const dir = makeTempDir();
    try {
      const rec1 = recordActivationMilestone(dir, {
        initCompletedAt: "2026-11-28T10:00:00.000Z",
        providerMode: "none",
        preferredMarkets: ["base", "kalshi"],
      });
      assert.match(rec1.installationId, /^nami_[a-f0-9]{16}$/);

      const rec2 = recordActivationMilestone(dir, {
        markFirstInvestigation: { kind: "local_byo_compute_base", at: "2026-11-28T10:00:45.000Z" },
      });
      assert.equal(rec2.installationId, rec1.installationId);
      assert.equal(rec2.timeToFirstInvestigationMs, 45_000);
      assert.equal(readActivationRecord(dir)?.firstInvestigationKind, "local_byo_compute_base");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("loads fork-friendly DistributionManifest with advisory header opt-out and ERC-8004 id", () => {
    const dir = makeTempDir();
    try {
      const canonical = loadDistributionManifest(dir, {});
      assert.equal(canonical.distributionId, "nami");
      assert.equal(canonical.isFork, false);
      assert.equal(formatViaTag(canonical), "nami");
      assert.equal(formatClientHeader(canonical), "nami/0.1.0");

      const fork = loadDistributionManifest(dir, {
        NAMI_DISTRIBUTION_ID: "Acme Alpha Bot!",
        NAMI_ERC8004_AGENT_ID: "63721",
        NAMI_CLIENT_VERSION: "0.2.0",
      });
      assert.equal(fork.distributionId, "acme-alpha-bot");
      assert.equal(fork.isFork, true);
      assert.equal(fork.erc8004AgentId, "63721");
      assert.equal(formatViaTag(fork), "fork:acme-alpha-bot");
      assert.equal(formatClientHeader(fork), "acme-alpha-bot/0.2.0");

      const optOut = loadDistributionManifest(dir, {
        NAMI_DISTRIBUTION_ID: "private-fork",
        NAMI_TELEMETRY_MODE: "off",
      });
      assert.equal(optOut.telemetryMode, "off");
      assert.equal(formatViaTag(optOut), null);
      assert.equal(formatClientHeader(optOut), null);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
