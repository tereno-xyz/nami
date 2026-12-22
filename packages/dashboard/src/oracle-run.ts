/**
 * NAMI // ORACLE RUN — game rules, kept out of the 6k-line UI template so they can be tested.
 *
 * Every function here is pure and self-contained (no imports, no module-level
 * references), because the same compiled source is injected into the browser
 * script through Function.prototype.toString (see ORACLE_RUN_CLIENT_JS). What the
 * tests check is exactly what the dashboard runs.
 *
 * Rule ids (R-Q1, R-O1…) match the Oracle Run blueprint.
 */

export interface QuestRowLike {
  venue: string;
  kind: string;
  id: string;
  title: string;
  category?: string | null;
  price: number;
  change24h?: number | null;
  liquidityUsd?: number | null;
  volume24hUsd?: number | null;
  endDate?: string | null;
  isAsiaFocused?: boolean;
  /** Set by the server when the row comes from the last saved PredictAsiaX snapshot, not the live feed. */
  snapshot?: boolean;
}

export type RegionId = "japan" | "korea" | "china" | "sea" | "india" | "esports";

/** R-Q1: a quest is always a binary YES/NO market. Tokens, pairs and perps never are. */
export function isQuestRow(r: QuestRowLike | null | undefined): boolean {
  return Boolean(r && r.kind === "prediction" && Number.isFinite(r.price) && r.price > 0 && r.price < 1);
}

/** R-Q1 + R-Q2: eligible quests, PredictAsiaX first. */
export function questRowsOf<T extends QuestRowLike>(rows: readonly T[] | null | undefined): T[] {
  const qs = (rows || []).filter((r) => isQuestRow(r));
  return qs.filter((r) => r.venue === "predictasiax").concat(qs.filter((r) => r.venue !== "predictasiax"));
}

export function regionPatterns(): Record<RegionId, RegExp> {
  return {
    korea: /\b(korea|korean|seoul|samsung|kospi|won|yoon|lee jae)\b/i,
    japan: /\b(japan|japanese|tokyo|boj|yen|nikkei|takaichi|ishiba)\b/i,
    china: /\b(china|chinese|beijing|taiwan|tsmc|hong kong|yuan|rmb|ccp|xi|deepseek|qwen)\b/i,
    sea: /\b(singapore|vietnam|indonesia|thailand|malaysia|philippines|asean)\b/i,
    india: /\b(india|mumbai|delhi|modi|rupee)\b/i,
    esports: /\b(esports|pgl|major|dota|valorant|lol|league of legends|cs2|counter-strike|vitality|t1|faze|msi|worlds)\b/i,
  };
}

/**
 * R-N2: what NAMI Cloud's "Create your NAMI" passes to a new agent (home region, practice bankroll,
 * daily stop). Invalid or missing values give null, and the agent keeps its own defaults.
 */
export function oracleStartFromEnv(env: Record<string, string | undefined>): { region: RegionId | null; bankrollUsd: number | null; stopPct: number | null } | null {
  const regionRaw = String(env.NAMI_START_REGION ?? "").trim().toLowerCase();
  const region = (["korea", "japan", "china", "sea", "india", "esports"] as const).find((r) => r === regionRaw) ?? null;
  const num = (v: string | undefined, min: number, max: number): number | null => {
    const n = Number(String(v ?? "").trim());
    return String(v ?? "").trim() !== "" && Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  const bankrollUsd = num(env.NAMI_START_BANKROLL, 1, 100_000);
  const stopPct = num(env.NAMI_START_STOP_PCT, 0.5, 50);
  if (!region && bankrollUsd === null && stopPct === null) return null;
  return { region, bankrollUsd, stopPct };
}

/** R-Q3: a node counts only eligible PredictAsiaX quests that match its region. */
export function regionCounts(rows: readonly QuestRowLike[] | null | undefined): Record<RegionId, number> {
  const pats = regionPatterns();
  const out = { japan: 0, korea: 0, china: 0, sea: 0, india: 0, esports: 0 } as Record<RegionId, number>;
  for (const r of rows || []) {
    if (!isQuestRow(r) || r.venue !== "predictasiax") continue;
    const text = r.title + " " + (r.category || "");
    for (const k of Object.keys(pats) as RegionId[]) if (pats[k].test(text)) out[k] += 1;
  }
  return out;
}

/**
 * R-Q3: up to `limit` Hot Quests, ranked by 24h movement × liquidity, leaving out
 * markets that close within the hour (no time to check before sealing).
 */
export function hotQuests<T extends QuestRowLike>(rows: readonly T[] | null | undefined, nowMs: number, limit = 3): T[] {
  const HOUR = 60 * 60 * 1000;
  const score = (r: T) => (Math.abs(Number(r.change24h) || 0) + 0.005) * Math.log10(1 + Math.max(0, Number(r.liquidityUsd) || 0));
  return (rows || [])
    .filter((r) => isQuestRow(r))
    .filter((r) => {
      if (!r.endDate) return true;
      const end = Date.parse(String(r.endDate));
      return !Number.isFinite(end) || end - nowMs > HOUR;
    })
    .slice()
    .sort((a, b) => score(b) - score(a) || (Number(b.volume24hUsd) || 0) - (Number(a.volume24hUsd) || 0))
    .slice(0, Math.max(0, limit));
}

/**
 * The line NAMI opens the Hub with: the busiest region and its hottest quest,
 * built only from the rows on screen. Null when there is nothing to say.
 */
export function dailyBrief<T extends QuestRowLike>(
  rows: readonly T[] | null | undefined,
  nowMs: number,
): { region: RegionId | null; count: number; top: T } | null {
  const pats = regionPatterns();
  const quests = (rows || []).filter((r) => isQuestRow(r) && r.venue === "predictasiax");
  if (!quests.length) return null;
  let best: RegionId | null = null;
  let bestCount = 0;
  for (const k of Object.keys(pats) as RegionId[]) {
    const n = quests.filter((r) => pats[k].test(r.title + " " + (r.category || ""))).length;
    if (n > bestCount) { best = k; bestCount = n; }
  }
  const pool = best ? quests.filter((r) => pats[best as RegionId].test(r.title + " " + (r.category || ""))) : quests;
  const HOUR = 60 * 60 * 1000;
  const score = (r: T) => (Math.abs(Number(r.change24h) || 0) + 0.005) * Math.log10(1 + Math.max(0, Number(r.liquidityUsd) || 0));
  const open = pool.filter((r) => !r.endDate || !Number.isFinite(Date.parse(String(r.endDate))) || Date.parse(String(r.endDate)) - nowMs > HOUR);
  const top = (open.length ? open : pool).slice().sort((a, b) => score(b) - score(a))[0];
  return top ? { region: best, count: best ? bestCount : quests.length, top } : null;
}

export type OracleStateId = "none" | "unchecked" | "checking" | "allow" | "review" | "block" | "stale";

export interface OracleStateView {
  state: OracleStateId;
  key: string;
  reasons: string[];
  subjective?: boolean;
  notRun?: boolean;
}

/**
 * R-O1: one oracle state per quest. A verdict older than staleMs is "stale" and no
 * longer opens the seal; a check that did not run keeps its reason.
 */
export function resolveOracleState(input: {
  key: string;
  verdict?: string | null;
  checkedAtMs?: number | null;
  reasons?: readonly string[] | null;
  subjective?: boolean;
  notRunReason?: string | null;
  checkingKey?: string | null;
  nowMs: number;
  staleMs: number;
}): OracleStateView {
  const key = input.key;
  if (!key) return { state: "none", key: "", reasons: [] };
  if (input.checkingKey === key) return { state: "checking", key, reasons: [] };
  const v = input.verdict;
  if (v === "allow" || v === "review" || v === "block") {
    if (input.checkedAtMs && input.nowMs - input.checkedAtMs > input.staleMs) return { state: "stale", key, reasons: [] };
    return { state: v, key, reasons: (input.reasons || []).map(String), subjective: Boolean(input.subjective) };
  }
  const nr = input.notRunReason;
  return { state: "unchecked", key, reasons: nr ? [String(nr)] : [], notRun: Boolean(nr) };
}

/**
 * R-O2, R-O3, R-S3, R-L1, R-L4: whether the seal opens, and the one line that says why not.
 */
export function sealDecision(input: {
  isQuest: boolean;
  snapshot?: boolean;
  oracle: { state: OracleStateId; reasons?: readonly string[] };
  reviewRead: boolean;
  sizeUsd: number;
  cashUsd: number | null;
  capUsd: number;
  stopTriggered: boolean;
  side: string;
  /** R-L5: end of the anti-tilt pause (ms), if one is running. */
  tiltUntilMs?: number | null;
  nowMs?: number;
}): { ok: boolean; label: string } {
  const no = (label: string) => ({ ok: false, label });
  const o = input.oracle;
  if (!input.isQuest) return no("NOT A YES/NO QUEST");
  if (input.snapshot) return no("SNAPSHOT · LIVE PRICE NEEDED TO SEAL");
  if (o.state === "checking") return no("CHECKING WITH TERENO…");
  if (o.state === "block") {
    const why = o.reasons && o.reasons[0] ? String(o.reasons[0]).replace(/_/g, " ").toUpperCase().slice(0, 34) : "TERENO RISK FLAGS";
    return no("BLOCKED · " + why);
  }
  if (o.state === "stale") return no("CHECK EXPIRED · RECHECK");
  if (o.state !== "allow" && o.state !== "review") return no("CHECK WITH TERENO FIRST");
  if (o.state === "review" && !input.reviewRead) return no("READ THE CAUTION FIRST");
  if (!(input.sizeUsd > 0)) return no("PICK A STAKE");
  if (input.cashUsd !== null && input.sizeUsd > input.cashUsd) return no("MORE THAN YOUR PRACTICE CASH");
  if (input.capUsd > 0 && input.sizeUsd > input.capUsd + 1e-9) return no("ABOVE YOUR LIMIT · MAX $" + input.capUsd.toFixed(2));
  if (input.stopTriggered) return no("DAILY STOP HIT · BACK AT 00:00 UTC");
  const now = typeof input.nowMs === "number" ? input.nowMs : Date.now();
  if (input.tiltUntilMs && input.tiltUntilMs > now) {
    return no("COOL-DOWN · SEALS BACK IN " + Math.max(1, Math.ceil((input.tiltUntilMs - now) / 60_000)) + " MIN");
  }
  return { ok: true, label: "HOLD TO SEAL · $" + input.sizeUsd + " " + String(input.side || "yes").toUpperCase() };
}

/**
 * Today's mission is discipline, never a return target (decision of 2026-12-21):
 * seal `target` practice orders today, each one checked by Tereno before the seal,
 * without hitting the daily stop.
 */
export function dailyMission(input: {
  orders: ReadonlyArray<{ openedAt: string; checkVerdict?: string | null }>;
  nowIso: string;
  target?: number;
  stopTriggered: boolean;
}): { done: number; target: number; complete: boolean; stopTriggered: boolean } {
  const target = input.target && input.target > 0 ? Math.floor(input.target) : 3;
  const day = String(input.nowIso).slice(0, 10);
  const done = (input.orders || []).filter(
    (o) => String(o.openedAt || "").slice(0, 10) === day && (o.checkVerdict === "allow" || o.checkVerdict === "review"),
  ).length;
  return { done: Math.min(done, target), target, complete: done >= target && !input.stopTriggered, stopTriggered: input.stopTriggered };
}

/** The compiled rule functions, as browser script. Injected once at the top of the dashboard script. */
/**
 * R-L5: two practice positions in a row closed at a loss by the owner pause sealing for 10 minutes,
 * counted from the second close. Resolutions do not count: tilt is about the owner's own exits.
 */
export function tiltPause(
  history: ReadonlyArray<{ closedAt: string; realizedUsd: number; resolution?: unknown }>,
  nowMs: number,
  pauseMs = 10 * 60_000,
): { active: boolean; untilMs: number | null } {
  const exits = history
    .filter((h) => !h.resolution && Number.isFinite(Date.parse(h.closedAt)))
    .slice()
    .sort((a, b) => Date.parse(b.closedAt) - Date.parse(a.closedAt));
  const a = exits[0];
  const b = exits[1];
  if (!a || !b || !(a.realizedUsd < 0) || !(b.realizedUsd < 0)) return { active: false, untilMs: null };
  const until = Date.parse(a.closedAt) + pauseMs;
  return until > nowMs ? { active: true, untilMs: until } : { active: false, untilMs: null };
}

/** R-L2: stake chips above the per-setup max (or the cash left) stay visible, locked, with the reason. */
export function stakeChips(
  chips: readonly number[],
  capUsd: number,
  cashUsd: number | null,
): Array<{ usd: number; locked: boolean; why: string | null }> {
  return chips.map((usd) => {
    if (capUsd > 0 && usd > capUsd + 1e-9) return { usd, locked: true, why: "Above your max per setup ($" + capUsd.toFixed(2) + ")" };
    if (cashUsd !== null && usd > cashUsd + 1e-9) return { usd, locked: true, why: "More than your practice cash" };
    return { usd, locked: false, why: null };
  });
}

/** Probability of YES implied by a side and the confidence the owner gave that side. */
export function forecastYes(side: string, confidence: number): number {
  const c = Math.max(0.5, Math.min(0.99, Number(confidence) || 0.5));
  return side === "no" ? 1 - c : c;
}

/**
 * R-P2: calibration is the Brier score over resolved quests and replays (0 is perfect, 0.25 is a coin flip).
 * It is shown only from `minN` forecasts; before that the count is all there is.
 */
export function calibrationView(
  items: ReadonlyArray<{ pYes: number; yes: boolean }>,
  minN = 10,
): { n: number; brier: number | null; shown: boolean; needed: number } {
  const valid = items.filter((i) => Number.isFinite(i.pYes));
  const n = valid.length;
  if (n < minN) return { n, brier: null, shown: false, needed: minN - n };
  const sum = valid.reduce((s, i) => s + (i.pYes - (i.yes ? 1 : 0)) ** 2, 0);
  return { n, brier: Math.round((sum / n) * 1000) / 1000, shown: true, needed: 0 };
}

/** R-E3: party life bar = current price of your side against your entry, 0..100 (50 = flat). */
export function partyLife(entryPrice: number, markPrice: number | null): { pct: number; delta: number | null } {
  if (markPrice === null || !Number.isFinite(markPrice) || !(entryPrice > 0)) return { pct: 50, delta: null };
  const ratio = markPrice / entryPrice;
  return { pct: Math.max(2, Math.min(100, Math.round(ratio * 50))), delta: markPrice - entryPrice };
}

export const ORACLE_RUN_CLIENT_JS: string = [
  isQuestRow,
  questRowsOf,
  regionPatterns,
  regionCounts,
  hotQuests,
  dailyBrief,
  resolveOracleState,
  sealDecision,
  dailyMission,
  tiltPause,
  stakeChips,
  forecastYes,
  calibrationView,
  partyLife,
]
  .map((fn) => fn.toString())
  .join("\n");
