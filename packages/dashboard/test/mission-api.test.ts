import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { EconomicLedger, loadEconomicConfig, PolicyGuard } from "@tereno/nami-economics";
import { BASE_UNISWAP_V3_ROUTER, BASE_USDC_ADDRESS, BaseAdapter, MarketDataClient, PolymarketAdapter } from "@tereno/nami-markets";
import { TerenoBridge } from "@tereno/nami-tereno-bridge";
import { NAMI_NOTICE_ACKS, NAMI_NOTICE_VERSION, REAL_MONEY_ACK, startLocalDashboard } from "../src/index.js";

const A = "0x" + "a".repeat(40);
const W = "0x" + "c".repeat(40);

async function boot(env: Record<string, string> = {}, extra: Record<string, unknown> = {}) {
  const dir = mkdtempSync(join(tmpdir(), "nami-mission-api-"));
  const config = { ...loadEconomicConfig({ NAMI_HOME: dir }), homeDir: dir };
  const ledger = new EconomicLedger(join(dir, "ledger.jsonl"));
  const policyGuard = new PolicyGuard(config, ledger);
  const s = { liquidity: 50_000, verdict: "allow", mcp: 0, trialUsed: false, route: true };
  const fetchImpl = (async (url: unknown, init?: RequestInit) => {
    const href = String(url);
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
    if (href.includes("/api/v1/launches")) return json({ observed: 1, launches: [{ address: A, observedAt: new Date().toISOString(), check: { symbol: "GOOD", verdict: "allow", canSell: true, sellTaxBps: 0, top10ConcentrationPct: 9 } }] });
    if (href.includes("dexscreener")) return json([{ baseToken: { address: A }, priceUsd: "2", liquidity: { usd: s.liquidity }, volume: { h24: 9000 } }]);
    if (href.includes("/execution/swap/quote")) {
      if (!s.route) return json({ error: "no route" }, 422);
      const b = JSON.parse(String(init?.body)) as Record<string, string>;
      return json({ plan: { chainId: 8453, protocol: "uniswap_v3", contracts: { router: BASE_UNISWAP_V3_ROUTER }, route: [{ tokenIn: b.tokenIn, tokenOut: b.tokenOut, feeTierPpm: 3000 }], amountInAtomic: b.amountIn, recipient: b.walletAddress, priceImpactBps: 1, expectedAmountOutAtomic: "1000", minAmountOutAtomic: "990" } });
    }
    if (href.includes("/api/mcp")) {
      s.mcp += 1;
      if (s.trialUsed) return json({ error: "trial" }, 429);
      const envelope = { capabilityId: "token.launch.guard", verdict: s.verdict, observedAt: new Date().toISOString(), reasonCodes: [], receiptUrl: "https://tereno.xyz/receipts/r1" };
      return json({ jsonrpc: "2.0", id: 1, result: { structuredContent: envelope, content: [{ type: "text", text: JSON.stringify(envelope) }] } });
    }
    return json({}, 503);
  }) as typeof fetch;
  const bridge = new TerenoBridge({ config, policyGuard, ledger, fetchImpl });
  const dash = await startLocalDashboard({
    config, ledger, policyGuard, bridge, port: 0, fetchImpl, runtimeEnv: env,
    baseAdapter: new BaseAdapter(config, bridge), polymarketAdapter: new PolymarketAdapter(config, bridge), marketData: new MarketDataClient(fetchImpl),
    chainReader: { receipt: async () => null, decimals: async () => 18, balance: async () => 10n ** 12n },
    tradeRouter: { quote: async (side: "buy" | "sell", _t: string, amt: bigint) => (s.route ? { pool: { kind: "v3", quote: "usdc", fee: 3000 } as const, expectedOut: side === "buy" ? (amt * 10n ** 12n) / 2n : (amt * 2n) / 10n ** 12n } : null) },
    ...extra,
  });
  const auth = { authorization: `Bearer ${dash.localToken}`, "content-type": "application/json" };
  const post = async (path: string, body: unknown = {}) => {
    const r = await fetch(dash.url + path, { method: "POST", headers: auth, body: JSON.stringify(body) });
    return { status: r.status, body: (await r.json()) as Record<string, any> };
  };
  const get = async () => (await (await fetch(`${dash.url}/api/mission`, { headers: auth })).json()) as Record<string, any>;
  const accept = () => post("/api/consent", { version: NAMI_NOTICE_VERSION, acks: NAMI_NOTICE_ACKS });
  return { dash, dir, s, post, get, accept };
}

test("the mission is the front page, the console keeps its own address", async () => {
  const { dash, get } = await boot();
  try {
    const r = await fetch(dash.url);
    assert.ok(r.headers.get("content-security-policy")?.includes("frame-ancestors 'none'"));
    assert.match(await r.text(), /Stop everything/);
    assert.match(await (await fetch(`${dash.url}/console`)).text(), /view-investigate/);
    assert.equal((await fetch(`${dash.url}/api/mission`)).status, 401);
    const v = await get();
    assert.equal(v.consent, false);
    assert.equal(v.positions.length, 0, "nothing trades before the notice");
    assert.equal(v.gate.cleared, 1);
  } finally {
    await dash.close();
  }
});

test("NAMI Cloud's Start screen counts as consent only for this exact notice", async () => {
  const ok = await boot({ NAMI_START_CONSENT: NAMI_NOTICE_VERSION });
  const old = await boot({ NAMI_START_CONSENT: "2020-01-01.1" });
  try {
    const v = await ok.get();
    assert.equal(v.consent, true);
    assert.equal(v.positions.length, 1, "she starts by herself");
    assert.equal(v.positions[0].symbol, "GOOD");
    assert.equal((await old.get()).consent, false);
  } finally {
    await ok.dash.close();
    await old.dash.close();
  }
});

test("real money: typed opt-in, fresh check, and the owner's wallet signs", async () => {
  const { dash, dir, s, post, accept, get } = await boot();
  try {
    assert.equal((await post("/api/mission/mode", { mode: "mainnet", wallet: W, budgetUsd: 10, ack: REAL_MONEY_ACK })).status, 428);
    await accept();
    assert.equal((await post("/api/mission/real/buy", { address: A })).status, 400);
    assert.equal((await post("/api/mission/mode", { mode: "mainnet", wallet: W, budgetUsd: 10, ack: "yes" })).status, 400);
    const on = await post("/api/mission/mode", { mode: "mainnet", wallet: W, budgetUsd: 10, ack: REAL_MONEY_ACK });
    assert.equal(on.body.mode, "mainnet", JSON.stringify(on.body));
    await get();
    const buy = await post("/api/mission/real/buy", { address: A });
    assert.equal(buy.status, 200, JSON.stringify(buy.body));
    assert.equal(buy.body.amountUsd, 1);
    assert.deepEqual(buy.body.txs.map((t: { to: string }) => t.to), [BASE_USDC_ADDRESS, BASE_UNISWAP_V3_ROUTER]);
    assert.equal(s.mcp, 1, "a fresh check ran");
    assert.equal((await post("/api/mission/real/settle", { planId: buy.body.planId, tx: "0x" + "1".repeat(64) })).body.pending, true);
    assert.equal((await get()).positions.length, 0, "nothing is booked before Base confirms");
    // A used-up free check asks before spending; it is never shown as a "no" from Tereno.
    s.trialUsed = true;
    const paid = await post("/api/mission/real/buy", { address: A });
    assert.deepEqual([paid.status, paid.body.needsPaid?.canPay, paid.body.txs], [200, false, undefined], JSON.stringify(paid.body));
    s.trialUsed = false;
    // No direct pool: refused before any check is used.
    s.route = false;
    const before = s.mcp;
    assert.match((await post("/api/mission/real/buy", { address: A })).body.error, /cannot be bought and sold back/);
    assert.equal(s.mcp, before);
    s.route = true;
    s.verdict = "block";
    assert.equal((await post("/api/mission/real/buy", { address: A })).status, 400);
    s.verdict = "allow";
    s.liquidity = 5;
    assert.match((await post("/api/mission/real/buy", { address: A })).body.error, /pool is empty/);
    s.liquidity = 50_000;
    await post("/api/kill-switch", { active: true, reason: "t" });
    assert.match((await post("/api/mission/real/buy", { address: A })).body.error, /stopped/);
    assert.ok(existsSync(join(dir, "real-pending.json")));
    assert.ok(!/privateKey|0x4c0883/.test(readFileSync(join(dir, "mission.json"), "utf8")));
  } finally {
    await dash.close();
  }
});

test("Polymarket: the server's own check decides, never the page", async () => {
  const row = { venue: "polymarket", id: "m1", title: "Will it settle?", url: "https://polymarket.com/event/x", price: 0.4, volume24hUsd: 9000, endDate: new Date(Date.now() + 9 * 86_400_000).toISOString() };
  const market = { listMarkets: async () => ({ rows: [row], errors: {}, fetchedAt: "" }), findMarket: async () => row };
  const { dash, s, post, accept, get } = await boot({}, { predictionMarkets: true, marketData: market });
  try {
    await accept();
    await get();
    assert.equal((await get()).prediction.verdict, "unchecked");
    assert.match((await post("/api/mission/prediction/pick", { id: "m1", side: "yes", verdict: "allow" })).body.error, /has not cleared/);
    s.verdict = "block";
    assert.equal((await post("/api/mission/prediction/check", { id: "m1" })).body.prediction.verdict, "block");
    assert.equal((await post("/api/mission/prediction/pick", { id: "m1", side: "yes" })).status, 400);
    s.verdict = "allow";
    assert.equal((await post("/api/mission/prediction/check", { id: "m1" })).body.prediction.verdict, "allow");
    const v = (await post("/api/mission/prediction/pick", { id: "m1", side: "no" })).body;
    assert.deepEqual(v.positions.filter((p: { venue: string }) => p.venue === "polymarket").map((p: { side: string; costUsd: number }) => [p.side, p.costUsd]), [["no", 1]]);
    assert.equal(v.prediction, null, "one trade per question");
  } finally {
    await dash.close();
  }
});

test("Polymarket out of reach never slows the page and is said plainly", async () => {
  const market = { listMarkets: () => new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 300)), findMarket: async () => null };
  const { dash, get } = await boot({}, { predictionMarkets: true, marketData: market });
  try {
    await get();
    const t0 = Date.now();
    await get();
    assert.ok(Date.now() - t0 < 250);
    await new Promise((r) => setTimeout(r, 400));
    const v = await get();
    assert.equal(v.predictionsDown, true);
    assert.equal(v.prediction, null);
  } finally {
    await dash.close();
  }
});

test("the operator can switch real money off", async () => {
  const { dash, post, accept, get } = await boot({ NAMI_MAINNET_ENABLED: "false" });
  try {
    await accept();
    assert.equal((await get()).real.enabled, false);
    assert.equal((await post("/api/mission/mode", { mode: "mainnet", wallet: W, budgetUsd: 10, ack: REAL_MONEY_ACK })).status, 400);
  } finally {
    await dash.close();
  }
});
