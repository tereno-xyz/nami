import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { EconomicLedger, loadEconomicConfig, PolicyGuard } from "@tereno/nami-economics";
import { MarketDataClient, PaperBook, type PaxReplayCandidate, type PaxResolutionSummary } from "@tereno/nami-markets";
import { NAMI_NOTICE_ACKS, NAMI_NOTICE_VERSION, startLocalDashboard } from "../src/index.js";
import { calibrationView, forecastYes, partyLife, sealDecision, stakeChips, tiltPause } from "../src/oracle-run.js";
import { buildProgress, stopRespectedDays, XP_RULES, type ProgressRecord } from "../src/progress.js";
import { pickReplay, ReplayStore } from "../src/replay.js";

const NOW = Date.parse("2026-12-21T12:00:00Z");
const tmp = () => mkdtempSync(join(tmpdir(), "nami-f2-"));
const emptyRecord = (): ProgressRecord => ({ version: 1, activeDays: [], flagged: {}, announcedLevel: 1 });

describe("Oracle Run F2 · limits at the seal (R-L2, R-L5)", () => {
  it("chips above the max per setup stay visible with a lock and a reason", () => {
    const chips = stakeChips([1, 5, 10, 25], 1, 8);
    assert.deepEqual(chips.map((c) => c.locked), [false, true, true, true]);
    assert.match(chips[1]!.why ?? "", /max per setup \(\$1\.00\)/);
    assert.equal(stakeChips([1, 5, 10, 25], 25, 8)[2]!.why, "More than your practice cash");
  });

  it("two losing exits in a row pause sealing for 10 minutes; resolutions do not count", () => {
    const loss = (min: number, extra: Record<string, unknown> = {}) => ({ closedAt: new Date(NOW - min * 60_000).toISOString(), realizedUsd: -0.4, ...extra });
    const t = tiltPause([loss(3), loss(8)], NOW);
    assert.equal(t.active, true);
    assert.equal(t.untilMs, NOW - 3 * 60_000 + 10 * 60_000);
    assert.equal(tiltPause([loss(12), loss(15)], NOW).active, false, "over after 10 minutes");
    assert.equal(tiltPause([loss(3), { closedAt: new Date(NOW - 5 * 60_000).toISOString(), realizedUsd: 0.2 }], NOW).active, false);
    assert.equal(tiltPause([loss(3, { resolution: { outcome: "NO" } }), loss(5)], NOW).active, false);
    const gate = sealDecision({ isQuest: true, oracle: { state: "allow" }, reviewRead: false, sizeUsd: 1, cashUsd: 9, capUsd: 1, stopTriggered: false, side: "yes", tiltUntilMs: t.untilMs, nowMs: NOW });
    assert.deepEqual(gate, { ok: false, label: "COOL-DOWN · SEALS BACK IN 7 MIN" });
  });
});

describe("Oracle Run F2 · XP and calibration (R-P1, R-P2, R-P4)", () => {
  it("XP comes from checked seals inside limits, kept stops and replays, each capped per day", () => {
    const at = "2026-12-20T10:00:00Z";
    const seals = [
      ...Array.from({ length: 12 }, () => ({ at, checked: true, withinLimits: true })),
      { at, checked: false, withinLimits: true },
      { at, checked: true, withinLimits: false },
    ];
    const replays = Array.from({ length: 11 }, () => ({ at }));
    const p = buildProgress([], emptyRecord(), new Date(NOW), { seals, stopDays: ["2026-12-20"], replays });
    const line = (label: string) => p.lines.find((l) => l.label === label);
    assert.equal(line("Checked seals inside your limits")?.count, XP_RULES.sealDailyLimit);
    assert.equal(line("Replays played")?.xp, XP_RULES.replayDailyLimit * XP_RULES.replayDone);
    assert.equal(line("Days you kept your daily stop")?.xp, XP_RULES.stopRespected);
    assert.equal(p.xp, 10 * 5 + 25 + 10 * 5);
    assert.equal(p.streakDays, 1, "a checked seal yesterday keeps the streak alive");
  });

  it("a kept stop counts only for finished days with a seal", () => {
    const seals = [{ at: "2026-12-19T09:00:00Z" }, { at: "2026-12-20T09:00:00Z" }, { at: "2026-12-21T09:00:00Z" }];
    const history = [
      { closedAt: "2026-12-19T15:00:00Z", realizedUsd: -0.6 },
      { closedAt: "2026-12-20T15:00:00Z", realizedUsd: -0.2 },
    ];
    assert.deepEqual(stopRespectedDays(seals, history, 0.5, new Date(NOW)), ["2026-12-20"]);
  });

  it("calibration is Brier over the owner's confidence, shown from 10 calls", () => {
    assert.equal(forecastYes("no", 0.75), 0.25);
    const nine = Array.from({ length: 9 }, () => ({ pYes: 0.9, yes: true }));
    assert.deepEqual(calibrationView(nine), { n: 9, brier: null, shown: false, needed: 1 });
    const ten = calibrationView([...nine, { pYes: 0.6, yes: false }]);
    assert.equal(ten.shown, true);
    assert.equal(ten.brier, Math.round(((9 * 0.01 + 0.36) / 10) * 1000) / 1000);
  });
});

describe("Oracle Run F3 · party and loot (R-E2, R-E3)", () => {
  it("the life bar compares your side's price with your entry", () => {
    assert.deepEqual(partyLife(0.4, 0.4), { pct: 50, delta: 0 });
    assert.equal(partyLife(0.4, 0.8).pct, 100);
    assert.equal(partyLife(0.4, null).delta, null);
  });

  it("a resolution settles at 1 or 0 once and becomes loot; an early close is a withdrawal", () => {
    const dir = tmp();
    try {
      const book = new PaperBook(join(dir, "book.json"), 100);
      const a = book.open({ venue: "predictasiax", marketId: "m1", title: "A", side: "yes", sizeUsd: 4, marketPrice: 0.4, confidence: 0.8 });
      const b = book.open({ venue: "predictasiax", marketId: "m2", title: "B", side: "no", sizeUsd: 2, marketPrice: 0.3 });
      const won = book.settle(a.id, "YES", "2026-12-20T00:00:00Z");
      assert.equal(won?.resolution?.won, true);
      assert.equal(won?.realizedUsd, 6);
      assert.equal(book.settle(a.id, "YES"), null, "settled once");
      const lost = book.settle(b.id, "YES");
      assert.equal(lost?.resolution?.won, false);
      assert.equal(lost?.realizedUsd, -2);
      assert.equal(book.snapshot().cashUsd, 100 - 4 - 2 + 10);
      assert.equal(book.markLootSeen(a.id), true);
      assert.equal(book.markLootSeen(a.id), false, "loot is shown once");
      assert.equal(new PaperBook(join(dir, "book.json")).snapshot().history[1]!.confidence, 0.8);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

const POOL: PaxReplayCandidate[] = [
  { marketId: "r-sports", title: "Will X win?", question: "Will X win?", category: "Sports", isAsiaFocused: false, snapshotDay: "2026-12-18", yesPrice: 0.4, closesAt: null },
  { marketId: "r-japan", title: "Will BOJ hike?", question: "Will BOJ hike?", category: "Finance", isAsiaFocused: true, snapshotDay: "2026-12-14", yesPrice: 0.3, closesAt: null },
];

describe("Oracle Run F2 · Replay (R-Q4)", () => {
  it("serves Asia first, skips what the owner passed on, and never repeats a played market", () => {
    assert.equal(pickReplay(POOL, new Set())?.marketId, "r-japan");
    assert.equal(pickReplay(POOL, new Set(), new Set(["r-japan"]))?.marketId, "r-sports");
    assert.equal(pickReplay(POOL, new Set(["r-japan", "r-sports"])), null);
    const card = pickReplay(POOL, new Set())!;
    assert.ok(!("outcome" in card));
    const dir = tmp();
    try {
      const store = new ReplayStore(join(dir, "replays.json"));
      const play = { marketId: "r-japan", title: "t", side: "yes" as const, confidence: 0.6, yesPrice: 0.3, snapshotDay: "d", outcome: "NO" as const, won: false, at: new Date(NOW).toISOString() };
      assert.ok(store.record(play));
      assert.equal(store.record(play), null);
      assert.equal(new ReplayStore(join(dir, "replays.json")).playedIds().has("r-japan"), true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("end to end: blind card, reveal after the seal, limits on the server, resolution becomes loot", async () => {
    const dir = tmp();
    let dash: Awaited<ReturnType<typeof startLocalDashboard>> | null = null;
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const policyGuard = new PolicyGuard(config, ledger);
      const outcomes: Record<string, "YES" | "NO"> = { "r-japan": "YES" };
      const marketData = new MarketDataClient((async () => new Response("offline", { status: 503 })) as typeof fetch);
      Object.assign(marketData, {
        paxReplayPool: async () => POOL,
        paxResolution: async (marketId: string): Promise<PaxResolutionSummary> => ({
          marketId,
          status: outcomes[marketId] ? "settled" : "open",
          pendingOutcome: null,
          settledOutcome: outcomes[marketId] ?? null,
          settlementTime: outcomes[marketId] ? "2026-12-19T08:00:00.000Z" : null,
          rulesText: null,
          resolutionSource: null,
          attribution: "Market data via PredictAsiaX",
        }),
      });
      dash = await startLocalDashboard({ config, ledger, policyGuard, marketData, paxEnabled: true, runtimeEnv: { NAMI_HOME: dir }, port: 0 });
      const auth = { authorization: `Bearer ${dash.localToken}`, "content-type": "application/json" };
      const consent = await fetch(`${dash.url}/api/consent`, { method: "POST", headers: auth, body: JSON.stringify({ version: NAMI_NOTICE_VERSION, acks: [...NAMI_NOTICE_ACKS] }) });
      assert.equal(consent.status, 200);

      const nextRes = await fetch(`${dash.url}/api/replay/next`, { headers: auth });
      const nextText = await nextRes.text();
      assert.equal(nextRes.status, 200);
      assert.doesNotMatch(nextText, /settled|outcome/i, "the board never carries the result");
      const next = JSON.parse(nextText) as { card: { marketId: string }; remaining: number };
      assert.equal(next.card.marketId, "r-japan");

      const seal = await fetch(`${dash.url}/api/replay/seal`, { method: "POST", headers: auth, body: JSON.stringify({ marketId: "r-japan", side: "yes", confidence: 0.75 }) });
      const sealed = (await seal.json()) as { play: { outcome: string; won: boolean }; xpGained: number; calibration: { n: number } };
      assert.equal(seal.status, 200);
      assert.equal(sealed.play.outcome, "YES");
      assert.equal(sealed.play.won, true);
      assert.equal(sealed.xpGained, XP_RULES.replayDone);
      assert.equal(sealed.calibration.n, 1);
      const again = await fetch(`${dash.url}/api/replay/seal`, { method: "POST", headers: auth, body: JSON.stringify({ marketId: "r-japan", side: "no", confidence: 0.9 }) });
      assert.equal(again.status, 409, "a revealed replay cannot be replayed");
      const unresolved = await fetch(`${dash.url}/api/replay/seal`, { method: "POST", headers: auth, body: JSON.stringify({ marketId: "r-sports", side: "no", confidence: 0.6 }) });
      assert.equal(unresolved.status, 400);

      const order = (sizeUsd: number) =>
        fetch(`${dash!.url}/api/paper/order`, {
          method: "POST",
          headers: auth,
          body: JSON.stringify({ venue: "predictasiax", marketId: "q-live", title: "Live quest", side: "no", sizeUsd, price: 0.4, checkVerdict: "allow", confidence: 0.6 }),
        });
      assert.equal((await order(5)).status, 409, "above the $1 max per setup of the default limits");
      const ok = (await (await order(1)).json()) as { approval: { id: string } };
      const approve = await fetch(`${dash.url}/api/approvals/${ok.approval.id}`, { method: "POST", headers: auth, body: JSON.stringify({ decision: "approve" }) });
      assert.equal(approve.status, 200);

      outcomes["q-live"] = "NO";
      const book = (await (await fetch(`${dash.url}/api/paper`, { headers: auth })).json()) as {
        positions: unknown[];
        history: Array<{ id: string; resolution: { outcome: string; won: boolean } | null; lootSeenAt: string | null; realizedUsd: number }>;
        calibration: { n: number };
      };
      assert.equal(book.positions.length, 0);
      assert.equal(book.history[0]!.resolution?.won, true);
      assert.equal(book.history[0]!.lootSeenAt, null);
      assert.ok(Math.abs(book.history[0]!.realizedUsd - (1 / 0.6 - 1)) < 1e-9);
      assert.equal(book.calibration.n, 2, "the replay and the resolved quest");
      const seen = (await (await fetch(`${dash.url}/api/paper/loot-seen`, { method: "POST", headers: auth, body: JSON.stringify({ tradeId: book.history[0]!.id }) })).json()) as { marked: boolean };
      assert.equal(seen.marked, true);
    } finally {
      await dash?.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("Oracle Run F4 · Create your NAMI reaches the agent (R-N2)", () => {
  it("reads only valid region, bankroll and stop from the cloud env", async () => {
    const { oracleStartFromEnv } = await import("../src/oracle-run.js");
    assert.equal(oracleStartFromEnv({}), null);
    assert.deepEqual(oracleStartFromEnv({ NAMI_START_REGION: "Korea", NAMI_START_BANKROLL: "50", NAMI_START_STOP_PCT: "5" }), { region: "korea", bankrollUsd: 50, stopPct: 5 });
    assert.deepEqual(oracleStartFromEnv({ NAMI_START_REGION: "mars", NAMI_START_BANKROLL: "-3", NAMI_START_STOP_PCT: "90" }), null);
  });

  it("a new agent starts with the chosen limits and reports its home region and first run", async () => {
    const dir = tmp();
    let dash: Awaited<ReturnType<typeof startLocalDashboard>> | null = null;
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const policyGuard = new PolicyGuard(config, ledger);
      const marketData = new MarketDataClient((async () => new Response("offline", { status: 503 })) as typeof fetch);
      const runtimeEnv = { NAMI_HOME: dir, NAMI_START_REGION: "japan", NAMI_START_BANKROLL: "50", NAMI_START_STOP_PCT: "4" };
      dash = await startLocalDashboard({ config, ledger, policyGuard, marketData, paxEnabled: true, runtimeEnv, port: 0 });
      const auth = { authorization: `Bearer ${dash.localToken}` };
      const state = (await (await fetch(`${dash.url}/api/state`, { headers: auth })).json()) as {
        goal: { active: boolean; bankrollUsd: number; maxDailyLossPct: number };
        goalProgress: { suggestedMaxPositionUsd: number; maxDailyLossUsd: number };
        oracleStart: { region: string; seeded: boolean; firstRun: boolean };
      };
      assert.deepEqual(state.oracleStart, { region: "japan", seeded: true, firstRun: true });
      assert.equal(state.goal.active, true);
      assert.equal(state.goal.bankrollUsd, 50);
      assert.equal(state.goalProgress.suggestedMaxPositionUsd, 10);
      assert.equal(state.goalProgress.maxDailyLossUsd, 2);
    } finally {
      await dash?.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
