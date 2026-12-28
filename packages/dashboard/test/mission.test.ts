import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { gate, parseRadar, type PoolQuote } from "@tereno/nami-markets";
import { bookEquity, exitValue, limitsFor, Mission, RULES } from "../src/mission.js";

const A = "0x" + "a".repeat(40);
const B = "0x" + "b".repeat(40);
const W = "0x" + "c".repeat(40);
const launch = (address: string, symbol: string, check: Record<string, unknown> = {}) => ({
  address,
  observedAt: "2026-12-28T10:00:00Z",
  check: { symbol, verdict: "allow", canSell: true, sellTaxBps: 0, top10ConcentrationPct: 12, ...check },
});
const pool = (priceUsd: number, liquidityUsd: number | null = 50_000, volume24hUsd = 20_000): PoolQuote => ({ priceUsd, liquidityUsd, volume24hUsd });

function world(launches: unknown[]) {
  const w = {
    now: new Date("2026-12-28T12:00:00Z"),
    launches,
    quotes: new Map<string, PoolQuote>(),
    may: true,
    radarFails: false,
    yes: 0.5 as number | null,
    drained: false,
    baseDown: false,
    file: join(mkdtempSync(join(tmpdir(), "nami-mission-")), "mission.json"),
  };
  const make = () =>
    new Mission(w.file, {
      radar: async () => {
        if (w.radarFails) throw new Error("radar down");
        return parseRadar({ observed: 9, launches: w.launches }, w.now);
      },
      quotes: async (a) => new Map([...w.quotes].filter(([k]) => a.includes(k))),
      onchain: {
        quote: async (side, token, amt) => {
          if (w.baseDown) throw new Error("rpc");
          const p = w.quotes.get(token)?.priceUsd;
          return p && !w.drained ? { expectedOut: side === "buy" ? (amt * 1000n) / BigInt(p * 1000) : (amt * BigInt(p * 1000)) / 1000n } : null;
        },
        exitUsd: async (token, qty) => {
          if (w.baseDown) throw new Error("rpc");
          return w.drained ? 0 : qty * (w.quotes.get(token)?.priceUsd ?? 0);
        },
      },
      predictionPrice: async () => w.yes,
      mayTrade: () => w.may,
      now: () => w.now,
    });
  return { w, make, m: make() };
}

test("the radar parser reads the nested check", () => {
  const s = parseRadar({ launches: [launch(A, "GOOD"), { address: B, observedAt: "x" }, { address: "junk", check: { verdict: "allow" } }] });
  assert.equal(s.launches.length, 1);
  assert.equal(s.launches[0]!.verdict, "allow");
});

test("both gates must pass, and anything unknown is held", () => {
  const c = (o: Record<string, unknown>) => parseRadar({ launches: [launch(A, "T", o)] }).launches[0]!;
  const ok = pool(1);
  assert.equal(gate(c({}), ok).result, "cleared");
  assert.equal(gate(c({ canSell: false }), ok).result, "stopped");
  assert.doesNotMatch(gate(c({ canSell: false }), ok).why, /not sell|can't sell/, "a failed test sale is not proof that nobody can sell");
  assert.equal(gate(c({ sellTaxBps: 8300 }), ok).result, "stopped");
  assert.equal(gate(c({ top10ConcentrationPct: 92 }), ok).result, "stopped");
  assert.equal(gate(c({ verdict: "block" }), ok).result, "stopped");
  assert.equal(gate(c({ verdict: "review" }), ok).result, "held");
  assert.equal(gate(c({ canSell: null }), ok).result, "held");
  assert.equal(gate(c({ sellTaxBps: null }), ok).result, "held");
  assert.equal(gate(c({}), null).result, "held");
  assert.equal(gate(c({}), pool(1, null)).result, "held");
  assert.equal(gate(c({}), pool(1, 0)).result, "stopped");
  assert.equal(gate(c({}), pool(1, 50_000, 10)).result, "held");
});

test("she buys a cleared token by herself, once, inside the limits", async () => {
  const { w, m, make } = world([launch(A, "GOOD"), launch(B, "TRAP", { canSell: false })]);
  w.quotes.set(A, pool(2)).set(B, pool(1));
  await m.tick();
  const b = m.book();
  assert.deepEqual(b.positions.map((p) => p.symbol), ["GOOD"]);
  assert.equal(b.positions[0]!.costUsd, 1);
  assert.equal(b.cashUsd, 9);
  assert.ok(bookEquity(b) < 10, "opening costs money");
  await m.tick();
  assert.equal(m.book().positions.length, 1);
  assert.equal(make().book().positions.length, 1, "survives a restart");
});

test("stop, pause, missing notice and a dead radar all block entries", async () => {
  for (const f of ["may", "pause", "radar"] as const) {
    const { w, m } = world([launch(A, "GOOD")]);
    w.quotes.set(A, pool(2));
    if (f === "may") w.may = false;
    if (f === "pause") m.setPaused(true);
    if (f === "radar") w.radarFails = true;
    await m.tick();
    assert.equal(m.book().positions.length, 0, f);
  }
});

test("exits: profit, loss, drained pool and time; never the same token twice", async () => {
  const cases: Array<[PoolQuote, number, RegExp]> = [
    [pool(3.2), 0, /Up 50%/],
    [pool(1.4), 0, /Down 25%/],
    [pool(2, 20_000), 0, /leaving the pool/],
    [pool(2), 25, /24 hours/],
  ];
  for (const [q, hours, why] of cases) {
    const { w, m } = world([launch(A, "GOOD")]);
    w.quotes.set(A, pool(2));
    await m.tick();
    w.quotes.set(A, q);
    w.now = new Date(w.now.getTime() + hours * 3600_000);
    await m.tick();
    const b = m.book();
    assert.equal(b.positions.length, 0);
    assert.match(b.history[0]!.closeWhy, why);
    assert.ok(Math.abs(bookEquity(b) - (10 + b.history[0]!.pnlUsd)) < 1e-6);
    await m.tick();
    assert.equal(m.book().positions.length, 0);
  }
});

test("an unknown price never closes a trade; an empty pool is worth nothing", async () => {
  const { w, m } = world([launch(A, "GOOD")]);
  w.quotes.set(A, pool(2));
  await m.tick();
  w.quotes.clear();
  await m.tick();
  assert.equal(m.book().positions.length, 1);
  assert.equal(exitValue({ qty: 10, sellTaxBps: 0 }, pool(1, 0)), 0);
  assert.ok(exitValue({ qty: 1e6, sellTaxBps: 0 }, pool(1, 1000)) <= 500);
});

test("a pool that only looks funded is stopped, and one drained later is booked as a full loss", async () => {
  const a = world([launch(A, "NIFE")]);
  a.w.quotes.set(A, pool(2, 20_946, 83_758));
  a.w.drained = true;
  await a.m.tick();
  assert.equal(a.m.book().positions.length, 0);
  assert.equal(a.m.rowFor(A)?.decision.result, "stopped");

  const b = world([launch(A, "NIFE")]);
  b.w.quotes.set(A, pool(2, 20_946, 83_758));
  b.w.baseDown = true;
  await b.m.tick();
  assert.equal(b.m.rowFor(A)?.decision.result, "held", "no answer from Base is not a yes");
  b.w.baseDown = false;
  await b.m.tick();
  assert.equal(b.m.book().positions.length, 1);
  b.w.drained = true;
  await b.m.tick();
  assert.equal(b.m.book().history[0]!.pnlUsd, -1);
  assert.match(b.m.book().history[0]!.closeWhy, /emptied/);
});

test("the daily stop blocks entries until 00:00 UTC", async () => {
  const { w, m } = world([launch(A, "ONE")]);
  w.quotes.set(A, pool(2));
  await m.tick();
  w.quotes.set(A, pool(0.5));
  w.launches = [launch(A, "ONE"), launch(B, "TWO")];
  w.quotes.set(B, pool(1));
  await m.tick();
  assert.match(m.entryBlock() ?? "", /Daily stop/);
  assert.equal(m.book().positions.length, 0);
  w.now = new Date("2026-12-29T00:01:00Z");
  await m.tick();
  assert.deepEqual(m.book().positions.map((p) => p.symbol), ["TWO"]);
});

test("real money: she never trades alone, and the switch cannot reset the daily stop", async () => {
  const { w, m } = world([launch(A, "GOOD")]);
  w.quotes.set(A, pool(2));
  assert.throws(() => m.useMainnet(W, 5000), /between/);
  m.useMainnet(W, 100);
  assert.equal(m.limits.maxTradeUsd, RULES.maxRealTradeUsd);
  await m.tick();
  assert.equal(m.book("mainnet").positions.length, 0);
  assert.equal(m.book("practice").positions.length, 0);
  assert.equal(m.candidate()?.symbol, "GOOD");
  const tx = "0x" + "1".repeat(64);
  const p = m.recordRealBuy({ address: A, symbol: "GOOD", paidUsd: 20, qty: 10, tx, liquidityUsd: 50_000, sellTaxBps: 0, why: "ok" });
  assert.throws(() => m.recordRealBuy({ address: A, symbol: "GOOD", paidUsd: 20, qty: 10, tx, liquidityUsd: 1, sellTaxBps: 0, why: "" }), /already recorded/);
  assert.throws(() => m.usePractice(), /Sell your open real trades/);
  w.quotes.set(A, pool(0.5));
  await m.tick();
  assert.match(m.book("mainnet").positions[0]!.exitWhy ?? "", /Down/, "she asks, she does not sell");
  m.recordRealSell(p.id, { receivedUsd: 5, tx: "0x" + "2".repeat(64) });
  assert.match(m.entryBlock() ?? "", /Daily stop/);
  m.usePractice();
  m.useMainnet(W, 100);
  assert.match(m.entryBlock() ?? "", /Daily stop/);
});

test("prediction markets: practice only, one per question, marked at the market", async () => {
  const { w, m } = world([]);
  m.openPrediction({ id: "m1", title: "Will it?", yesPrice: 0.5 }, "no");
  assert.throws(() => m.openPrediction({ id: "m1", title: "Will it?", yesPrice: 0.5 }, "yes"), /already/);
  w.yes = 0.2;
  await m.tick();
  assert.ok(Math.abs(m.book().positions[0]!.valueUsd - 1.584) < 1e-6);
  m.useMainnet(W, 10);
  assert.throws(() => m.openPrediction({ id: "m2", title: "x", yesPrice: 0.5 }, "yes"), /practice only/);
});

test("practising a token leaves the real trade open, but a real one is never repeated", async () => {
  const { w, m } = world([launch(A, "GOOD")]);
  w.quotes.set(A, pool(2));
  await m.tick();
  m.useMainnet(W, 50);
  assert.equal(m.candidate()?.symbol, "GOOD");
  const p = m.recordRealBuy({ address: A, symbol: "GOOD", paidUsd: 5, qty: 2.5, tx: "0x" + "3".repeat(64), liquidityUsd: 50_000, sellTaxBps: 0, why: "ok" });
  m.recordRealSell(p.id, { receivedUsd: 5, tx: "0x" + "4".repeat(64) });
  assert.equal(m.candidate(), null);
});

test("limits follow the amount and the file is private JSON", async () => {
  assert.deepEqual(limitsFor(10), { startUsd: 10, maxTradeUsd: 1, dailyStopUsd: 0.5 });
  const { w, m } = world([]);
  m.restart(50);
  assert.equal(m.book().startUsd, 50);
  assert.equal(JSON.parse(readFileSync(w.file, "utf8")).startUsd, 50);
});
