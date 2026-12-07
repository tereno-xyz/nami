import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { privateKeyToAccount } from "viem/accounts";
import { EconomicLedger, loadEconomicConfig, PolicyGuard, type SignerHandle } from "@tereno/nami-economics";
import { TerenoBridge } from "@tereno/nami-tereno-bridge";
import { startLocalDashboard } from "../src/index.js";

const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const account = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const signer: SignerHandle = {
  address: account.address,
  role: "intel",
  signMessage: (message) => account.signMessage({ message }),
  signTypedData: (p) => account.signTypedData(p),
  getAccountForTransport: () => account,
  toJSON: () => ({ address: account.address, role: "intel" }),
};

/** A tiny stand-in for Tereno's shop: catalog, x402 purchase, ownership list. */
function fakeTereno(opts: { usdc: boolean; card: boolean }) {
  const owned: string[] = [];
  let paidCalls = 0;
  const shopBody = () => ({
    enabled: true,
    rails: { usdc: opts.usdc, card: opts.card, pix: false },
    items: [
      { id: "pet-kit", name: "Kit the fox", slot: "pet", rarity: "rare", blurb: "", priceUsd: 2.99, priceBrl: 16.9 },
      { id: "scarf-winter", name: "Winter scarf", slot: "chest", rarity: "common", blurb: "", priceUsd: 0.99, priceBrl: 5.5 },
    ],
    owned: owned.map((itemId) => ({ itemId, purchaseId: `p-${itemId}`, receiptUrl: `https://www.tereno.xyz/api/v1/nami/shop/receipts/p-${itemId}`, purchasedAt: "2026-12-07T00:00:00Z" })),
  });
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname === "/api/v1/nami/shop") return new Response(JSON.stringify(shopBody()), { status: 200 });
    const m = /^\/api\/v1\/nami\/shop\/items\/([a-z-]+)\/purchase$/.exec(url.pathname);
    if (m) {
      const itemId = m[1]!;
      if (owned.includes(itemId)) return new Response("{}", { status: 409 });
      const headers = new Headers(init?.headers);
      if (!headers.has("payment-signature")) {
        const price = itemId === "pet-kit" ? "2990000" : "990000";
        const pr = { x402Version: 2, accepts: [{ scheme: "exact", network: "eip155:8453", asset: USDC_BASE, payTo: "0x1111111111111111111111111111111111111111", amount: price, maxTimeoutSeconds: 60, extra: { name: "USD Coin", version: "2" } }] };
        return new Response("{}", { status: 402, headers: { "payment-required": Buffer.from(JSON.stringify(pr)).toString("base64") } });
      }
      paidCalls += 1;
      owned.push(itemId);
      return new Response(JSON.stringify({ status: "purchased", purchaseId: `p-${itemId}`, receiptUrl: `https://www.tereno.xyz/api/v1/nami/shop/receipts/p-${itemId}`, txHash: "0xabc" }), { status: 201 });
    }
    if (url.pathname === "/api/v1/nami/shop/checkout") {
      return new Response(JSON.stringify({ checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_1" }), { status: 200 });
    }
    return new Response(JSON.stringify({}), { status: 404 });
  };
  return { fetchImpl, owned, paid: () => paidCalls };
}

describe("shop in the console", () => {
  it("buys a look in USDC only at the price the owner confirmed, wears it, and never charges twice", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nami-shop-dash-"));
    let dash: Awaited<ReturnType<typeof startLocalDashboard>> | null = null;
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir, NAMI_NETWORK: "eip155:8453" });
      const ledger = new EconomicLedger(config.ledgerPath);
      const policyGuard = new PolicyGuard(config, ledger);
      const tereno = fakeTereno({ usdc: true, card: true });
      const bridge = new TerenoBridge({ config, policyGuard, ledger, fetchImpl: tereno.fetchImpl, intelSigner: signer });
      config.intelWalletAddress = account.address;
      dash = await startLocalDashboard({ config, ledger, policyGuard, bridge, port: 0 });
      const auth = { authorization: `Bearer ${dash.localToken}`, "content-type": "application/json" };
      const post = (path: string, body: unknown) => fetch(`${dash!.url}${path}`, { method: "POST", headers: auth, body: JSON.stringify(body) });

      const shop = (await (await fetch(`${dash.url}/api/shop?refresh=1`, { headers: auth })).json()) as { shop: { enabled: boolean; rails: { usdc: boolean; card: boolean } } };
      assert.equal(shop.shop.enabled, true);
      assert.deepEqual(shop.shop.rails, { usdc: true, card: true, pix: false });

      // A stale price is refused before anything is signed.
      const stale = await post("/api/shop/buy", { itemId: "pet-kit", priceUsd: 1.99 });
      assert.equal(stale.status, 409);
      assert.equal(tereno.paid(), 0);

      const ok = (await (await post("/api/shop/buy", { itemId: "pet-kit", priceUsd: 2.99 })).json()) as { ok: boolean; paidUsd: number; wardrobe: { equipped: Record<string, string>; items: Array<{ id: string; unlocked: boolean }> } };
      assert.equal(ok.ok, true);
      assert.equal(ok.paidUsd, 2.99);
      assert.equal(ok.wardrobe.equipped.pet, "pet-kit", "it appears on her");
      assert.equal(ok.wardrobe.items.find((i) => i.id === "pet-kit")?.unlocked, true);
      assert.equal(ledger.allEntries().at(-1)?.type, "cosmetic_purchase");
      assert.equal(ledger.intelSpentForDay(), 0, "looks never use the check budget");

      const again = await post("/api/shop/buy", { itemId: "pet-kit", priceUsd: 2.99 });
      assert.equal(again.status, 409);
      assert.equal(tereno.paid(), 1, "never charged twice");

      // Card: only hands back Stripe's hosted checkout; grants nothing by itself.
      const card = (await (await post("/api/shop/checkout", { itemId: "scarf-winter", method: "card" })).json()) as { ok: boolean; checkoutUrl: string };
      assert.equal(card.ok, true);
      assert.match(card.checkoutUrl, /^https:\/\/checkout\.stripe\.com\//);
      assert.equal((await post("/api/shop/checkout", { itemId: "scarf-winter", method: "pix" })).status, 503);

      // The card payment lands on Tereno; the console learns it on its next sync
      // and never offers that look for payment again.
      tereno.owned.push("scarf-winter");
      const paidElsewhere = await post("/api/shop/buy", { itemId: "scarf-winter", priceUsd: 0.99 });
      // Within a minute of the last sync the cached list is used; Tereno's own
      // "already owned" answer (409 before any charge) still stops a second payment.
      assert.ok([200, 409].includes(paidElsewhere.status));
      assert.equal(tereno.paid(), 1, "a look bought by card is never charged again in USDC");

      // Stop all blocks a purchase before any request.
      policyGuard.engageKillSwitch("test");
      const stopped = await post("/api/shop/buy", { itemId: "pet-kit", priceUsd: 2.99 });
      assert.notEqual(stopped.status, 200);
    } finally {
      await dash?.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
