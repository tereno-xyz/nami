import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface TacticalGoal {
  active: boolean;
  title: string;
  bankrollUsd: number;
  dailyTargetPct: number;
  maxDailyLossPct: number;
  venue: "predictasiax" | "all";
  asiaFocus: boolean;
  mode: "practice_sandbox";
  updatedAt: string;
}

export interface GoalProgress {
  dailyTargetUsd: number;
  maxDailyLossUsd: number;
  suggestedMaxPositionUsd: number;
  currentPnlUsd: number;
  progressPct: number;
  stopTriggered: boolean;
  guardrailNotice: string;
}

export const DEFAULT_TACTICAL_GOAL: TacticalGoal = {
  active: false,
  title: "Practice limits: $10 bankroll · 5% daily stop",
  bankrollUsd: 10,
  dailyTargetPct: 2,
  maxDailyLossPct: 5,
  venue: "predictasiax",
  asiaFocus: true,
  mode: "practice_sandbox",
  updatedAt: new Date(0).toISOString(),
};

export const GOAL_GUARDRAIL_NOTICE =
  "Practice & sandbox research goal only — prediction markets carry risk of total loss, daily returns are never guaranteed, and NAMI never submits live real-money orders without your explicit approval.";

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

/**
 * R-L1, R-L4: the daily stop counts only what was realized today (UTC).
 * Older practice results never lock today's seals.
 */
export function dailyRealizedPnl(history: ReadonlyArray<{ closedAt: string; realizedUsd: number }>, now = new Date()): number {
  const day = now.toISOString().slice(0, 10);
  const sum = history.reduce((s, h) => (String(h.closedAt).slice(0, 10) === day && Number.isFinite(h.realizedUsd) ? s + h.realizedUsd : s), 0);
  return Number(sum.toFixed(4));
}

export function computeGoalProgress(goal: TacticalGoal, currentPnlUsd: number): GoalProgress {
  const dailyTargetUsd = Number(((goal.bankrollUsd * goal.dailyTargetPct) / 100).toFixed(4));
  const maxDailyLossUsd = Number(((goal.bankrollUsd * goal.maxDailyLossPct) / 100).toFixed(4));
  // Cap per-setup position sizing conservatively (max 20% of bankroll, clamped to $1 sandbox ceiling when bankroll <= $10)
  const rawPos = Math.max(0.5, Number((goal.bankrollUsd * 0.2).toFixed(2)));
  const suggestedMaxPositionUsd = goal.bankrollUsd <= 10 ? Math.min(1, rawPos) : Math.min(25, rawPos);
  const safePnl = Number.isFinite(currentPnlUsd) ? Number(currentPnlUsd.toFixed(4)) : 0;
  const progressPct = dailyTargetUsd > 0 ? Math.max(0, Math.min(100, Math.round((safePnl / dailyTargetUsd) * 100))) : 0;
  const stopTriggered = maxDailyLossUsd > 0 && safePnl <= -maxDailyLossUsd;
  return {
    dailyTargetUsd,
    maxDailyLossUsd,
    suggestedMaxPositionUsd,
    currentPnlUsd: safePnl,
    progressPct,
    stopTriggered,
    guardrailNotice: GOAL_GUARDRAIL_NOTICE,
  };
}

export class GoalStore {
  private goal: TacticalGoal;

  constructor(private readonly filePath: string) {
    this.goal = this.load();
  }

  private load(): TacticalGoal {
    try {
      if (!existsSync(this.filePath)) return { ...DEFAULT_TACTICAL_GOAL };
      const raw = JSON.parse(readFileSync(this.filePath, "utf8")) as Partial<TacticalGoal>;
      return {
        active: Boolean(raw.active),
        title: typeof raw.title === "string" && raw.title.trim() ? raw.title.trim().slice(0, 80) : DEFAULT_TACTICAL_GOAL.title,
        bankrollUsd: clamp(Number(raw.bankrollUsd ?? 10), 1, 100_000),
        dailyTargetPct: clamp(Number(raw.dailyTargetPct ?? 2), 0.1, 25),
        maxDailyLossPct: clamp(Number(raw.maxDailyLossPct ?? 5), 0.5, 50),
        venue: raw.venue === "all" ? "all" : "predictasiax",
        asiaFocus: raw.asiaFocus !== false,
        mode: "practice_sandbox",
        updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
      };
    } catch {
      return { ...DEFAULT_TACTICAL_GOAL };
    }
  }

  private save(): void {
    mkdirSync(dirname(this.filePath), { recursive: true, mode: 0o700 });
    writeFileSync(this.filePath, JSON.stringify(this.goal, null, 2), { mode: 0o600 });
  }

  get(): TacticalGoal {
    return { ...this.goal };
  }

  update(patch: Partial<Omit<TacticalGoal, "mode" | "updatedAt">>): TacticalGoal {
    const bankrollUsd = patch.bankrollUsd !== undefined ? clamp(Number(patch.bankrollUsd), 1, 100_000) : this.goal.bankrollUsd;
    const dailyTargetPct = patch.dailyTargetPct !== undefined ? clamp(Number(patch.dailyTargetPct), 0.1, 25) : this.goal.dailyTargetPct;
    const maxDailyLossPct = patch.maxDailyLossPct !== undefined ? clamp(Number(patch.maxDailyLossPct), 0.5, 50) : this.goal.maxDailyLossPct;
    const active = patch.active !== undefined ? Boolean(patch.active) : true;
    const venue = patch.venue === "all" ? "all" : patch.venue === "predictasiax" ? "predictasiax" : this.goal.venue;
    const asiaFocus = patch.asiaFocus !== undefined ? Boolean(patch.asiaFocus) : this.goal.asiaFocus;
    const title =
      typeof patch.title === "string" && patch.title.trim()
        ? patch.title.trim().slice(0, 80)
        : `Limits: $${bankrollUsd} bankroll · ${maxDailyLossPct}% daily stop (${venue === "predictasiax" ? "PredictAsiaX" : "Multi-venue"})`;

    this.goal = {
      active,
      title,
      bankrollUsd,
      dailyTargetPct,
      maxDailyLossPct,
      venue,
      asiaFocus,
      mode: "practice_sandbox",
      updatedAt: new Date().toISOString(),
    };
    this.save();
    return this.get();
  }
}
