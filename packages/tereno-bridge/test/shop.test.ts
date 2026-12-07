import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { privateKeyToAccount } from "viem/accounts";
import { EconomicLedger, loadEconomicConfig, PolicyGuard, type SignerHandle } from "@tereno/nami-economics";
import { parseShopView, TerenoBridge } from "../src/index.js";

const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const PAY_TO = "0x1111111111111111111111111111111111111111";
const account = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const signer: SignerHandle = {
  address: account.address,
  role: "intel",
  signMessage: (message) => account.signMessage({ message }),
  signTypedData: (p) => account.signTypedData(p),
  getAccountForTransport: () => account,
  toJSON: () => ({ address: account.address, role: "intel" }),
};

function challenge(amountMicros: string): Response {
  const pr = {
    x402Version: 2,
    accepts: [{ scheme: "exact", network: "eip155:8453", asset: USDC_BASE, payTo: PAY_TO, amount: amountMicros,
      maxTimeoutSeconds: 60, extra: { name: "USD Coin", version: "2" } }],
  };
  return new Response(JSON.stringify({ error: "Payment Required" }), {
    status: 402, headers: { "payment-required": Buffer.from(JSON.stringify(pr)).toString("base64") },
  });
}

function setup(fetchImpl: typeof fetch) {
  const dir = mkdtempSync(join(tmpdir(), "nami-shop-test-"));
  const config = loadEconomicConfig({ NAMI_HOME: dir, NAMI_NETWORK: "eip155:8453", NAMI_MAX_PRICE_USD: "0.10" });
  const ledger = new EconomicLedger(config.ledgerPath);
  const guard = new PolicyGuard(config, ledger);
  const bridge = new TerenoBridge({ config, policyGuard: guard, ledger, fetchImpl, intelSigner: signer });
  return { dir, ledger, guard, bridge };
}

describe("shop over x402", () => {
  it("pays the exact catalog price once, writes the WAL first and records a cosmetic purchase", async () => {
    const seen: Array<{ url: string; paid: boolean }> = [];
    const { dir, ledger, bridge } = setup(async (url, init) => {
      const paid = new Headers(init?.headers).has("payment-signature");
      seen.push({ url: String(url), paid });
      if (!paid) return challenge("990000");
      const sig = JSON.parse(Buffer.from(new Headers(init?.headers).get("payment-signature")!, "base64").toString("utf8"));
      assert.equal(sig.payload.authorization.value, "990000");
      assert.equal(sig.payload.authorization.from, account.address);
      return new Response(JSON.stringify({ status: "purchased", purchaseId: "p-1", receiptUrl: "https://www.tereno.xyz/api/v1/nami/shop/receipts/p-1", txHash: "0xabc" }), { status: 201 });
    });
    try {
      const out = await bridge.buyShopItem({ itemId: "scarf-winter", wallet: account.address, expectedPriceUsd: 0.99 });
      assert.deepEqual(out, { ok: true, paidUsd: 0.99, purchaseId: "p-1", receiptUrl: "https://www.tereno.xyz/api/v1/nami/shop/receipts/p-1", txHash: "0xabc" });
      assert.equal(seen.length, 2);
      assert.match(seen[0]!.url, /\/api\/v1\/nami\/shop\/items\/scarf-winter\/purchase\?wallet=0x[0-9a-f]{40}$/);
      const entry = ledger.allEntries().at(-1)!;
      assert.equal(entry.type, "cosmetic_purchase");
      // Looks never eat the daily check budget.
      assert.equal(ledger.intelSpentForDay(), 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses a challenge for a different amount, above the ceiling, or while Stop all is on", async () => {
    let calls = 0;
    const { dir, guard, bridge } = setup(async () => { calls += 1; return challenge("2990000"); });
    try {
      const wrong = await bridge.buyShopItem({ itemId: "scarf-winter", wallet: account.address, expectedPriceUsd: 0.99 });
      assert.equal(wrong.ok, false);
      assert.match(!wrong.ok ? wrong.error : "", /security policy rejected/);
      assert.equal(calls, 1, "never sends a signed payment for the wrong amount");

      const tooMuch = await bridge.buyShopItem({ itemId: "x", wallet: account.address, expectedPriceUsd: 7 });
      assert.equal(tooMuch.ok, false);
      const otherWallet = await bridge.buyShopItem({ itemId: "x", wallet: "0x2222222222222222222222222222222222222222", expectedPriceUsd: 1 });
      assert.equal(otherWallet.ok, false);
      assert.equal(calls, 1);

      guard.engageKillSwitch("test");
      const stopped = await bridge.buyShopItem({ itemId: "scarf-winter", wallet: account.address, expectedPriceUsd: 0.99 });
      assert.equal(stopped.ok, false);
      assert.equal(calls, 1, "Stop all blocks before any request");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("answers 'already hers' on 409 without signing", async () => {
    const { dir, bridge, ledger } = setup(async () => new Response(JSON.stringify({ status: "owned" }), { status: 409 }));
    try {
      const out = await bridge.buyShopItem({ itemId: "pet-kit", wallet: account.address, expectedPriceUsd: 2.99 });
      assert.deepEqual(out, { ok: false, owned: true, error: "Already hers. Nothing was charged." });
      assert.equal(ledger.allEntries().length, 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("still pays paid checks over x402 after the signing refactor", async () => {
    const { dir, bridge, ledger } = setup(async (_url, init) => {
      if (!new Headers(init?.headers).has("payment-signature")) return challenge("50000");
      return new Response(JSON.stringify({ invocationId: "inv_1", result: { verdict: "allow", cacheStatus: "miss" } }), { status: 200 });
    });
    try {
      const out = await bridge.invokeCapability(
        { capabilityId: "token.launch.guard", address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" },
        { origin: "cli", turnId: "t-x402" },
      );
      assert.equal(out.ok, true);
      assert.equal(out.rail, "x402");
      assert.equal(out.paidUsd, 0.05);
      assert.equal(ledger.intelSpentForDay(), 0.05);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("parses the shop strictly", () => {
    const v = parseShopView({
      enabled: true,
      rails: { usdc: true, card: "yes" },
      items: [
        { id: "pet-kit", name: "Kit", slot: "pet", rarity: "rare", priceUsd: 2.99, priceBrl: 16.9 },
        { id: "BAD ID", priceUsd: 1, priceBrl: 1 },
        { id: "too-pricey", priceUsd: 60, priceBrl: 1 },
      ],
      owned: [{ itemId: "pet-kit", purchaseId: "p1", receiptUrl: "javascript:alert(1)" }],
    });
    assert.deepEqual(v.rails, { usdc: true, card: false, pix: false });
    assert.deepEqual(v.items.map((i) => i.id), ["pet-kit"]);
    assert.equal(v.owned[0]!.receiptUrl, "", "only http(s) receipt links survive");
  });
});
