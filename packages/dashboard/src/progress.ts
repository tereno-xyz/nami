import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { dirname } from "node:path";
import type { LedgerEntry } from "@tereno/nami-economics";

/**
 * NAMI's XP and levels: effort, counted only from work that really happened.
 *
 * Rules (see the "Game system" board of the v2 proposal):
 *   - XP never goes down and cannot be bought. Paid checks earn XP, but only
 *     the first CHECK_XP_DAILY_LIMIT per day, so spending more never levels faster.
 *   - Daily watch XP never needs money.
 *   - Every number is rebuilt from the ledger plus a small local record of
 *     watcher findings and active days; nothing is estimated.
 *
 * Classes match NAMI's three kinds of work:
 *   Sentinel  watches new launches and flags traps (watcher, $0)
 *   Bodyguard checks a token or contract before you act (pre-action checks)
 *   Worker    does verified work on the Tereno network (quests, reuse)
 */

export type ProgressClass = "sentinel" | "bodyguard" | "worker";

export const XP_RULES = {
  checkRun: 10,
  checkDailyLimit: 10,
  launchFlaggedBlock: 15,
  launchFlaggedReview: 5,
  questVerified: 20,
  reuseDividend: 5,
  dayOnWatch: 25,
  // R-P1 (Oracle Run): discipline, never P&L or stake size.
  sealInLimits: 5,
  sealDailyLimit: 10,
  stopRespected: 25,
  replayDone: 5,
  replayDailyLimit: 10,
} as const;

/** What the practice book and Replay add to XP; everything else comes from the ledger. */
export interface DisciplineInput {
  /** Practice seals: checked = a Tereno allow/review verdict was valid at the seal. */
  seals: ReadonlyArray<{ at: string; checked: boolean; withinLimits: boolean }>;
  /** Past UTC days on which the owner sealed and stayed inside the daily stop. */
  stopDays: readonly string[];
  replays: ReadonlyArray<{ at: string }>;
}

const NO_DISCIPLINE: DisciplineInput = { seals: [], stopDays: [], replays: [] };

/**
 * Past UTC days (before today) with at least one seal on which realized practice P&L
 * stayed above minus the daily stop. Today only counts once it is over.
 */
export function stopRespectedDays(
  seals: ReadonlyArray<{ at: string }>,
  history: ReadonlyArray<{ closedAt: string; realizedUsd: number }>,
  stopUsd: number,
  now = new Date(),
): string[] {
  if (!(stopUsd > 0)) return [];
  const today = utcDay(now);
  const days = new Set(seals.map((s) => String(s.at).slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today));
  const pnl = new Map<string, number>();
  for (const h of history) {
    const d = String(h.closedAt).slice(0, 10);
    if (Number.isFinite(h.realizedUsd)) pnl.set(d, (pnl.get(d) ?? 0) + h.realizedUsd);
  }
  return [...days].filter((d) => (pnl.get(d) ?? 0) > -stopUsd - 1e-9).sort();
}

export interface ProgressRecord {
  version: 1;
  /** UTC days (YYYY-MM-DD) on which NAMI was on watch. */
  activeDays: string[];
  /** Launches the watcher flagged, keyed by subject; first verdict seen wins. */
  flagged: Record<string, { at: string; verdict: "block" | "review" }>;
  /** Highest overall level already announced, so a level-up is celebrated once. */
  announcedLevel: number;
}

export interface ClassProgress {
  id: ProgressClass;
  name: string;
  xp: number;
  level: number;
  levelXp: number;
  nextLevelXp: number;
}

export interface XpLine {
  label: string;
  cls: ProgressClass | "daily";
  count: number;
  xp: number;
}

export interface ProgressView {
  xp: number;
  level: number;
  levelXp: number;
  nextLevelXp: number;
  pct: number;
  mainClass: ProgressClass;
  classes: ClassProgress[];
  streakDays: number;
  daysOnWatch: number;
  lines: XpLine[];
  rules: typeof XP_RULES;
}

const CLASS_NAMES: Record<ProgressClass, string> = {
  sentinel: "Sentinel",
  bodyguard: "Bodyguard",
  worker: "Worker",
};

const MAX_DAYS = 800;
const MAX_FLAGGED = 5_000;

/** Total XP needed to reach a level: L2 at 100, L3 at 300, L4 at 600, L5 at 1000... */
export function xpForLevel(level: number): number {
  return 50 * (level - 1) * level;
}

export function levelForXp(xp: number): number {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level += 1;
  return level;
}

function utcDay(iso: string | Date): string {
  return (typeof iso === "string" ? new Date(iso) : iso).toISOString().slice(0, 10);
}

function emptyRecord(): ProgressRecord {
  return { version: 1, activeDays: [], flagged: {}, announcedLevel: 1 };
}

export function streakFrom(activeDays: readonly string[], today: string): number {
  const days = new Set(activeDays);
  let streak = 0;
  const d = new Date(`${today}T00:00:00Z`);
  // A streak survives until the day ends: start from today, or yesterday if today is not in yet.
  if (!days.has(today)) d.setUTCDate(d.getUTCDate() - 1);
  while (days.has(d.toISOString().slice(0, 10))) {
    streak += 1;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return streak;
}

export function buildProgress(
  entries: readonly LedgerEntry[],
  record: ProgressRecord,
  now = new Date(),
  discipline: DisciplineInput = NO_DISCIPLINE,
): ProgressView {
  const xp: Record<ProgressClass | "daily", number> = { sentinel: 0, bodyguard: 0, worker: 0, daily: 0 };
  const counts = { checks: 0, checksOverLimit: 0, quests: 0, reuse: 0, block: 0, review: 0 };
  const checksPerDay = new Map<string, number>();

  for (const e of entries) {
    if (!Number.isFinite(Date.parse(e.at))) continue;
    if (e.type === "capability_spend") {
      const day = utcDay(e.at);
      const n = (checksPerDay.get(day) ?? 0) + 1;
      checksPerDay.set(day, n);
      if (n <= XP_RULES.checkDailyLimit) {
        counts.checks += 1;
        xp.bodyguard += XP_RULES.checkRun;
      } else {
        counts.checksOverLimit += 1;
      }
    } else if (e.type === "credit_earned") {
      if (e.source === "reuse_dividend") {
        counts.reuse += 1;
        xp.worker += XP_RULES.reuseDividend;
      } else {
        counts.quests += 1;
        xp.worker += XP_RULES.questVerified;
      }
    }
  }
  for (const f of Object.values(record.flagged)) {
    if (f.verdict === "block") {
      counts.block += 1;
      xp.sentinel += XP_RULES.launchFlaggedBlock;
    } else {
      counts.review += 1;
      xp.sentinel += XP_RULES.launchFlaggedReview;
    }
  }
  const daysOnWatch = record.activeDays.length;
  xp.daily = daysOnWatch * XP_RULES.dayOnWatch;

  const perDay = (rows: ReadonlyArray<{ at: string }>, limit: number): number => {
    const byDay = new Map<string, number>();
    let n = 0;
    for (const r of rows) {
      if (!Number.isFinite(Date.parse(r.at))) continue;
      const d = utcDay(r.at);
      const k = (byDay.get(d) ?? 0) + 1;
      byDay.set(d, k);
      if (k <= limit) n += 1;
    }
    return n;
  };
  const goodSeals = discipline.seals.filter((x) => x.checked && x.withinLimits);
  const sealsXp = perDay(goodSeals, XP_RULES.sealDailyLimit);
  const replaysXp = perDay(discipline.replays, XP_RULES.replayDailyLimit);
  const stopDays = discipline.stopDays.length;
  xp.bodyguard += sealsXp * XP_RULES.sealInLimits;
  xp.daily += stopDays * XP_RULES.stopRespected + replaysXp * XP_RULES.replayDone;

  const total = xp.sentinel + xp.bodyguard + xp.worker + xp.daily;
  const level = levelForXp(total);
  const classes: ClassProgress[] = (["sentinel", "bodyguard", "worker"] as const).map((id) => {
    const l = levelForXp(xp[id]);
    return { id, name: CLASS_NAMES[id], xp: xp[id], level: l, levelXp: xp[id] - xpForLevel(l), nextLevelXp: xpForLevel(l + 1) - xpForLevel(l) };
  });
  const mainClass = [...classes].sort((a, b) => b.xp - a.xp)[0]!.id;
  const levelXp = total - xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1) - xpForLevel(level);

  const lines: XpLine[] = [
    { label: "Launches flagged as traps", cls: "sentinel", count: counts.block, xp: counts.block * XP_RULES.launchFlaggedBlock },
    { label: "Launches flagged to review", cls: "sentinel", count: counts.review, xp: counts.review * XP_RULES.launchFlaggedReview },
    { label: "Checks before acting", cls: "bodyguard", count: counts.checks, xp: counts.checks * XP_RULES.checkRun },
    { label: "Quests verified on Tereno", cls: "worker", count: counts.quests, xp: counts.quests * XP_RULES.questVerified },
    { label: "Your work reused by others", cls: "worker", count: counts.reuse, xp: counts.reuse * XP_RULES.reuseDividend },
    { label: "Checked seals inside your limits", cls: "bodyguard", count: sealsXp, xp: sealsXp * XP_RULES.sealInLimits },
    { label: "Days on watch", cls: "daily", count: daysOnWatch, xp: daysOnWatch * XP_RULES.dayOnWatch },
    { label: "Days you kept your daily stop", cls: "daily", count: stopDays, xp: stopDays * XP_RULES.stopRespected },
    { label: "Replays played", cls: "daily", count: replaysXp, xp: replaysXp * XP_RULES.replayDone },
  ];

  return {
    xp: total,
    level,
    levelXp,
    nextLevelXp,
    pct: nextLevelXp > 0 ? Math.round((levelXp / nextLevelXp) * 100) : 0,
    mainClass,
    classes,
    // R-P4: a day counts for the streak with a checked seal or a day on watch.
    streakDays: streakFrom([...record.activeDays, ...goodSeals.map((x) => utcDay(x.at))], utcDay(now)),
    daysOnWatch,
    lines,
    rules: XP_RULES,
  };
}

/** Small local record (0600) of what XP needs but the ledger does not keep. */
export class ProgressStore {
  private record: ProgressRecord;

  constructor(private readonly path: string) {
    this.record = this.load();
  }

  get(): ProgressRecord {
    return this.record;
  }

  /** Returns true when something new was recorded. */
  markActive(now = new Date()): boolean {
    const day = utcDay(now);
    if (this.record.activeDays.includes(day)) return false;
    this.record.activeDays.push(day);
    this.record.activeDays.sort();
    if (this.record.activeDays.length > MAX_DAYS) this.record.activeDays.splice(0, this.record.activeDays.length - MAX_DAYS);
    this.save();
    return true;
  }

  recordFlagged(launches: ReadonlyArray<{ subject?: string; verdict?: string }>, now = new Date()): boolean {
    let changed = false;
    for (const l of launches) {
      const subject = typeof l.subject === "string" ? l.subject.toLowerCase() : "";
      if (!/^0x[0-9a-f]{40}$/.test(subject)) continue;
      if (l.verdict !== "block" && l.verdict !== "review") continue;
      if (this.record.flagged[subject]) continue;
      this.record.flagged[subject] = { at: now.toISOString(), verdict: l.verdict };
      changed = true;
    }
    if (changed) {
      const keys = Object.keys(this.record.flagged);
      for (const k of keys.slice(0, Math.max(0, keys.length - MAX_FLAGGED))) delete this.record.flagged[k];
      this.save();
    }
    return changed;
  }

  /** Returns the level to celebrate, if this level was not announced before. */
  takeLevelUp(level: number): number | null {
    if (level <= this.record.announcedLevel) return null;
    this.record.announcedLevel = level;
    this.save();
    return level;
  }

  private load(): ProgressRecord {
    if (!existsSync(this.path)) return emptyRecord();
    try {
      const raw = JSON.parse(readFileSync(this.path, "utf8")) as Partial<ProgressRecord>;
      const rec = emptyRecord();
      if (Array.isArray(raw.activeDays)) rec.activeDays = raw.activeDays.filter((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(-MAX_DAYS);
      if (raw.flagged && typeof raw.flagged === "object") {
        for (const [k, v] of Object.entries(raw.flagged)) {
          if (/^0x[0-9a-f]{40}$/.test(k) && v && (v.verdict === "block" || v.verdict === "review")) rec.flagged[k] = { at: String(v.at), verdict: v.verdict };
        }
      }
      if (typeof raw.announcedLevel === "number" && raw.announcedLevel >= 1) rec.announcedLevel = Math.floor(raw.announcedLevel);
      return rec;
    } catch {
      return emptyRecord();
    }
  }

  private save(): void {
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 });
    const tmp = `${this.path}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.record, null, 2) + "\n", { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, this.path);
  }
}
