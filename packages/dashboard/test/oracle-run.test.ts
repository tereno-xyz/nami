import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { dailyRealizedPnl } from "../src/goals.js";
import {
  dailyBrief,
  dailyMission,
  hotQuests,
  isQuestRow,
  ORACLE_RUN_CLIENT_JS,
  questRowsOf,
  regionCounts,
  resolveOracleState,
  sealDecision,
  type QuestRowLike,
} from "../src/oracle-run.js";
import { loadPaxSnapshot, PAX_SNAPSHOT_MAX_AGE_MS, withPaxSnapshot } from "../src/pax-snapshot.js";
import { renderAgentDashboardHtml } from "../src/ui.js";

const NOW = Date.parse("2026-12-21T12:00:00Z");
const q = (o: Partial<QuestRowLike> & { id: string; title: string }): QuestRowLike => ({
  venue: "predictasiax",
  kind: "prediction",
  price: 0.41,
  change24h: 0,
  liquidityUsd: 10_000,
  volume24hUsd: 1_000,
  endDate: "2027-06-30T00:00:00Z",
  ...o,
});
const token: QuestRowLike = { venue: "base", kind: "token", id: "0xq", title: "QUADRA / ETH", price: 0.00258 };

describe("Oracle Run · quests (R-Q1, R-Q3)", () => {
  it("only binary YES/NO markets are quests, PredictAsiaX first", () => {
    const poly = q({ id: "p", title: "Poly", venue: "polymarket" });
    const pax = q({ id: "x", title: "Will Samsung announce a 2nm chip?" });
    assert.equal(isQuestRow(token), false);
    assert.equal(isQuestRow(q({ id: "bad", title: "b", price: 1 })), false);
    assert.deepEqual(questRowsOf([token, poly, pax]).map((r) => r.id), ["x", "p"]);
  });

  it("counts regions from eligible PredictAsiaX quests only", () => {
    const rows = [
      q({ id: "1", title: "Will Samsung beat estimates?" }),
      q({ id: "2", title: "KOSPI above 3000?" }),
      q({ id: "3", title: "Will BOJ raise rates?" }),
      q({ id: "4", title: "Korea export index", venue: "polymarket" }),
      { ...token, title: "Korea token" },
    ];
    const c = regionCounts(rows);
    assert.equal(c.korea, 2);
    assert.equal(c.japan, 1);
    assert.equal(c.india, 0);
  });

  it("ranks Hot Quests by movement × liquidity and drops quests closing within the hour", () => {
    const rows = [
      q({ id: "calm", title: "a", change24h: 0, liquidityUsd: 50_000 }),
      q({ id: "moving", title: "b", change24h: 0.08, liquidityUsd: 20_000 }),
      q({ id: "closing", title: "c", change24h: 0.3, liquidityUsd: 90_000, endDate: "2026-12-21T12:30:00Z" }),
      token,
    ];
    assert.deepEqual(hotQuests(rows, NOW, 3).map((r) => r.id), ["moving", "calm"]);
  });

  it("NAMI's daily brief names the busiest region and its hottest quest", () => {
    const rows = [
      q({ id: "k1", title: "Samsung 2nm before July?", change24h: 0.06 }),
      q({ id: "k2", title: "Korea unemployment unchanged?" }),
      q({ id: "j1", title: "BOJ hike in March?", change24h: 0.2 }),
    ];
    const b = dailyBrief(rows, NOW);
    assert.equal(b?.region, "korea");
    assert.equal(b?.count, 2);
    assert.equal(b?.top.id, "k1");
    assert.equal(dailyBrief([token], NOW), null);
  });
});

describe("Oracle Run · oracle and seal (R-O1…R-O3, R-S3, R-L4)", () => {
  const base = { key: "predictasiax:1", nowMs: NOW, staleMs: 30 * 60_000 };

  it("one state per quest: checking, verdicts, stale and did-not-run", () => {
    assert.equal(resolveOracleState({ ...base, checkingKey: "predictasiax:1", verdict: "allow" }).state, "checking");
    assert.equal(resolveOracleState({ ...base, verdict: "allow", checkedAtMs: NOW - 60_000 }).state, "allow");
    assert.equal(resolveOracleState({ ...base, verdict: "block", checkedAtMs: NOW - 31 * 60_000 }).state, "stale");
    const nr = resolveOracleState({ ...base, notRunReason: "free daily trial exhausted" });
    assert.equal(nr.state, "unchecked");
    assert.equal(nr.notRun, true);
    assert.deepEqual(nr.reasons, ["free daily trial exhausted"]);
  });

  it("the seal opens only for a checked quest inside the limits", () => {
    const ok = { isQuest: true, oracle: { state: "allow" as const }, reviewRead: false, sizeUsd: 1, cashUsd: 100, capUsd: 1, stopTriggered: false, side: "yes" };
    assert.deepEqual(sealDecision(ok), { ok: true, label: "HOLD TO SEAL · $1 YES" });
    assert.equal(sealDecision({ ...ok, isQuest: false }).label, "NOT A YES/NO QUEST");
    assert.equal(sealDecision({ ...ok, snapshot: true }).ok, false);
    assert.equal(sealDecision({ ...ok, oracle: { state: "unchecked" } }).label, "CHECK WITH TERENO FIRST");
    assert.equal(sealDecision({ ...ok, oracle: { state: "block", reasons: ["ORACLE_DISPUTE_RISK"] } }).label, "BLOCKED · ORACLE DISPUTE RISK");
    assert.equal(sealDecision({ ...ok, oracle: { state: "review" } }).label, "READ THE CAUTION FIRST");
    assert.equal(sealDecision({ ...ok, oracle: { state: "review" }, reviewRead: true }).ok, true);
    assert.equal(sealDecision({ ...ok, sizeUsd: 5 }).label, "ABOVE YOUR LIMIT · MAX $1.00");
    assert.equal(sealDecision({ ...ok, stopTriggered: true }).label, "DAILY STOP HIT · BACK AT 00:00 UTC");
  });
});

describe("Oracle Run · limits and mission (R-L1, R-L4)", () => {
  it("the daily stop counts only today's realized practice P&L", () => {
    const history = [
      { closedAt: "2026-12-20T23:00:00Z", realizedUsd: -40 },
      { closedAt: "2026-12-21T09:00:00Z", realizedUsd: -0.3 },
      { closedAt: "2026-12-21T10:00:00Z", realizedUsd: 0.1 },
    ];
    assert.equal(dailyRealizedPnl(history, new Date(NOW)), -0.2);
  });

  it("today's mission counts checked seals, not money", () => {
    const orders = [
      { openedAt: "2026-12-21T08:00:00Z", checkVerdict: "allow" },
      { openedAt: "2026-12-21T09:00:00Z", checkVerdict: null },
      { openedAt: "2026-12-21T10:00:00Z", checkVerdict: "review" },
      { openedAt: "2026-12-20T10:00:00Z", checkVerdict: "allow" },
    ];
    const m = dailyMission({ orders, nowIso: "2026-12-21T12:00:00Z", stopTriggered: false });
    assert.deepEqual(m, { done: 2, target: 3, complete: false, stopTriggered: false });
  });
});

describe("Oracle Run · PredictAsiaX snapshot (R-Q2)", () => {
  it("saves good listings and serves the last one, marked, when the feed is empty", () => {
    const dir = mkdtempSync(join(tmpdir(), "nami-snap-"));
    try {
      const path = join(dir, "pax-snapshot.json");
      const live = [q({ id: "1", title: "Samsung?" }), token];
      const first = withPaxSnapshot(path, live, new Date(NOW));
      assert.equal(first.snapshotAt, null);
      const down = withPaxSnapshot(path, [token], new Date(NOW + 60_000));
      assert.equal(down.snapshotAt, new Date(NOW).toISOString());
      const saved = down.rows.find((r) => r.venue === "predictasiax") as QuestRowLike | undefined;
      assert.equal(saved?.snapshot, true);
      assert.equal(down.rows.length, 2);
      assert.equal(loadPaxSnapshot(path, new Date(NOW + PAX_SNAPSHOT_MAX_AGE_MS + 1)), null, "a snapshot older than 7 days is dropped");
      writeFileSync(path, "{not json");
      assert.equal(withPaxSnapshot(path, [token], new Date(NOW)).snapshotAt, null);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("Oracle Run · dashboard wiring", () => {
  it("the browser runs the same rule source, and the page script parses", () => {
    const html = renderAgentDashboardHtml();
    assert.ok(html.includes(ORACLE_RUN_CLIENT_JS));
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? "");
    for (const code of scripts) assert.doesNotThrow(() => new Function(code));
  });

  it("opens on the Hub; no profit target or invented crowd in the markup", () => {
    const html = renderAgentDashboardHtml();
    assert.match(html, /<section class="view active" id="view-investigate"/);
    assert.doesNotMatch(html, /<section class="view active" id="view-home"/);
    assert.doesNotMatch(html, /\+2%\/D/);
    assert.doesNotMatch(html, /kenji_88|EST\. WIN|CHAT YES 68%/);
  });
});
