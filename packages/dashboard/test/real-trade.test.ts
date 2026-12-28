import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { EconomicLedger, loadEconomicConfig } from "@tereno/nami-economics";
import { BASE_UNISWAP_V3_ROUTER, BASE_USDC_ADDRESS, PERMIT2, UNIVERSAL_ROUTER, v4PoolId, type MarketAuditReport, type RoutedQuote } from "@tereno/nami-markets";
import { getAddress } from "viem";
import { readQuote, RealTrades, type ReceiptLike } from "../src/real-trade.js";

const T = getAddress("0x" + "a".repeat(40));
const W = getAddress("0x" + "c".repeat(40));
const TX = "0x" + "1".repeat(64);
const pad = (a: string) => "0x" + a.toLowerCase().slice(2).padStart(64, "0");
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const log = (token: string, from: string, to: string, v: bigint) => ({ address: token, topics: [TRANSFER, pad(from), pad(to)], data: "0x" + v.toString(16).padStart(64, "0") });

const plan = (tokenIn: string, tokenOut: string, amountIn: string, o: Record<string, unknown> = {}) => ({
  chainId: 8453, protocol: "uniswap_v3", contracts: { router: BASE_UNISWAP_V3_ROUTER }, route: [{ tokenIn, tokenOut, feeTierPpm: 3000 }],
  amountInAtomic: amountIn, recipient: W, priceImpactBps: 20, expectedAmountOutAtomic: "1000000", minAmountOutAtomic: "985000", ...o,
});
const report = (o: Partial<MarketAuditReport> = {}, observedAt = new Date().toISOString()): MarketAuditReport =>
  ({ venue: "base", subject: T, overallVerdict: "allow", reasonCodes: [], totalPaidUsd: 0, receiptUrls: ["https://tereno.xyz/receipts/r1"], limitations: [], checks: [{ capabilityId: "token.launch.guard", outcome: { ok: true, rail: "free_trial", paidUsd: 0, envelope: { verdict: "allow", observedAt, reasonCodes: [] } } }], ...o }) as unknown as MarketAuditReport;

const pool: RoutedQuote["pool"] = { kind: "v2", quote: "weth", pair: T, tokenIs0: true };
function rig(o: { quote?: Record<string, unknown>; balance?: bigint; routes?: { buy: bigint; sell: bigint } } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "nami-real-"));
  const config = { ...loadEconomicConfig({ NAMI_HOME: dir }), homeDir: dir };
  const s = { receipt: null as ReceiptLike | null };
  const deps = {
    config,
    ledger: new EconomicLedger(join(dir, "ledger.jsonl")),
    file: join(dir, "real-pending.json"),
    quote: async (i: { tokenIn: string; tokenOut: string; amountIn: string }) => plan(i.tokenIn, i.tokenOut, i.amountIn, o.quote),
    router: { quote: async (side: "buy" | "sell") => (o.routes ? { pool, expectedOut: o.routes[side] } : null) },
    chain: { receipt: async () => s.receipt, decimals: async () => 6, balance: async () => o.balance ?? 1_000_000_000n },
  };
  return { real: new RealTrades(deps), s, deps };
}
const buy = (r: MarketAuditReport, amountUsd = 5) => ({ address: T, symbol: "T", wallet: W, amountUsd, report: r, liquidityUsd: 50_000, sellTaxBps: 0, why: "ok" });

test("a buy is an exact approval plus one swap, both sent from the owner's wallet", async () => {
  const { real } = rig();
  const p = await real.prepareBuy(buy(report()));
  assert.equal(p.txs.length, 2);
  assert.equal(p.txs[0]!.to, BASE_USDC_ADDRESS);
  assert.ok(p.txs[0]!.data.endsWith((5_000_000).toString(16).padStart(64, "0")), "approves exactly $5");
  assert.equal(p.txs[1]!.to, BASE_UNISWAP_V3_ROUTER);
  assert.ok(p.txs.every((t) => t.from === W));
});

test("without a fresh allow for this token nothing is prepared", async () => {
  const { real } = rig();
  const old = new Date(Date.now() - 11 * 60_000).toISOString();
  await assert.rejects(real.prepareBuy(buy(report({ overallVerdict: "review" }))), /did not clear/);
  await assert.rejects(real.prepareBuy(buy(report({ subject: W }))), /did not clear/);
  await assert.rejects(real.prepareBuy(buy(report({ checks: [] }))), /did not clear/);
  await assert.rejects(real.prepareBuy(buy(report({}, old))), /did not clear/);
  await assert.rejects(real.prepareBuy(buy(report(), 5000)));
});

test("a wallet without the money, or a tampered quote, is refused", async () => {
  await assert.rejects(rig({ balance: 1n }).real.prepareBuy(buy(report())), /holds less/);
  const want = { tokenIn: BASE_USDC_ADDRESS, tokenOut: T, amountIn: 5n, wallet: W };
  const ok = (o = {}) => plan(BASE_USDC_ADDRESS, T, "5", o);
  assert.deepEqual(readQuote(ok(), want).via, { fee: 3000 });
  // Numbers from a live AERO quote: the minimum is the 2% floor, rounded down.
  assert.equal(readQuote(ok({ expectedAmountOutAtomic: "2570843732032495214", minAmountOutAtomic: "2519426857391845309" }), want).minOut, 2519426857391845309n);
  for (const bad of [{ contracts: { router: W } }, { recipient: T }, { amountInAtomic: "6" }, { route: [] }, { priceImpactBps: 900 }, { priceImpactBps: undefined }, { minAmountOutAtomic: "0" }, { minAmountOutAtomic: "500000" }, { chainId: 1 }])
    assert.throws(() => readQuote(ok(bad), want), /refused/, JSON.stringify(bad));
});

test("a trade is booked from its receipt, never from the page", async () => {
  const { real, s, deps } = rig();
  const p = await real.prepareBuy(buy(report()));
  assert.equal(await real.settle(p.plan.id, TX), null, "not mined yet");
  const good: ReceiptLike = { status: "success", from: W, to: BASE_UNISWAP_V3_ROUTER, logs: [log(BASE_USDC_ADDRESS, W, T, 5_000_000n), log(T, T, W, 990_000n)] };
  s.receipt = { ...good, from: T };
  await assert.rejects(real.settle(p.plan.id, TX), /not this trade/);
  s.receipt = { ...good, logs: [] };
  await assert.rejects(real.settle(p.plan.id, TX), /did not trade/);
  s.receipt = good;
  const after = await new RealTrades(deps).settle(p.plan.id, TX);
  assert.deepEqual([after?.usd, after?.qty], [5, 0.99], "a restart does not lose a sent swap");
  s.receipt = { ...good, status: "reverted" };
  await assert.rejects(real.settle(p.plan.id, TX), /failed on Base/);
});

test("selling never sells more than was bought", async () => {
  const pos = { ref: T, symbol: "T", qty: 2, id: "p", sellTaxBps: 0 } as never;
  assert.equal((await rig().real.prepareSell(pos, W)).plan.amountIn, 2_000_000n);
  assert.equal((await rig({ balance: 1_500_000n }).real.prepareSell(pos, W)).plan.amountIn, 1_500_000n);
  await assert.rejects(rig({ balance: 0n }).real.prepareSell(pos, W), /no longer holds/);
});

test("a token without a direct pool goes through the universal router, with exact and short-lived permissions", async () => {
  const none = { route: [] };
  const { real, s } = rig({ quote: none, routes: { buy: 1_000_000n, sell: 4_800_000n } });
  const p = await real.prepareBuy(buy(report()));
  assert.deepEqual(p.txs.map((t) => t.to), [BASE_USDC_ADDRESS, PERMIT2, UNIVERSAL_ROUTER]);
  assert.ok(p.txs[0]!.data.endsWith((5_000_000).toString(16).padStart(64, "0")));
  assert.equal(p.minOut, "970000");
  s.receipt = { status: "success", from: W, to: BASE_UNISWAP_V3_ROUTER, logs: [log(BASE_USDC_ADDRESS, W, T, 5_000_000n), log(T, T, W, 990_000n)] };
  await assert.rejects(real.settle(p.plan.id, TX), /not this trade/);
  s.receipt = { ...s.receipt, to: UNIVERSAL_ROUTER };
  assert.equal((await real.settle(p.plan.id, TX))?.usd, 5);
  await assert.rejects(rig({ quote: none, routes: { buy: 1_000_000n, sell: 4_400_000n } }).real.prepareBuy(buy(report())), /more than 10%/);
  await assert.rejects(rig({ quote: none }).real.prepareBuy(buy(report())), /No Uniswap pool/);
  assert.equal((await rig({ quote: none, routes: { buy: 1n, sell: 1n } }).real.hasRoute(T, W, 5)), false);
  // Leaving is never refused for a bad price, and a taxed token lowers the minimum.
  const out = await rig({ quote: none, routes: { buy: 1n, sell: 1_000_000n } }).real.prepareSell({ ref: T, symbol: "T", qty: 2, id: "p", sellTaxBps: 500 } as never, W);
  assert.equal(out.minOut, "921500");
});

test("a V4 pool key hashes to its real pool id", () => {
  assert.match(v4PoolId({ currency0: "0x0000000000000000000000000000000000000000", currency1: T, fee: 10000, tickSpacing: 200, hooks: "0x0000000000000000000000000000000000000000" }), /^0x[0-9a-f]{64}$/);
});
