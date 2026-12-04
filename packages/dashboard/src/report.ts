import type { LedgerEntry } from "@tereno/nami-economics";

/**
 * The weekly report card: what this agent actually did in the last 7 days,
 * built only from the persistent economic ledger plus the watcher's live
 * counters. Nothing here is estimated or projected; numbers that only exist
 * since the current process started are labelled that way by the caller.
 */
export interface WeeklyReport {
  from: string;
  to: string;
  checks: number;
  cacheHits: number;
  checksSpendUsd: number;
  llmSpendUsd: number;
  creditsEarnedUsd: number;
  creditsAppliedUsd: number;
  questsVerified: number;
  reuseDividendsUsd: number;
  /** Watcher counters since this NAMI process started (not persisted). */
  sinceStart: {
    launchesWatched: number;
    flaggedBlock: number;
    flaggedReview: number;
    ticks: number;
  };
}

export interface WeeklyReportInput {
  entries: readonly LedgerEntry[];
  now?: Date;
  watcherStats?: { seenLaunches: number; tickCount: number } | null;
  launches?: ReadonlyArray<{ verdict?: string }>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function round(n: number, digits = 4): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

export function buildWeeklyReport(input: WeeklyReportInput): WeeklyReport {
  const now = input.now ?? new Date();
  const fromMs = now.getTime() - 7 * DAY_MS;
  let checks = 0;
  let cacheHits = 0;
  let checksSpendUsd = 0;
  let llmSpendUsd = 0;
  let creditsEarnedUsd = 0;
  let creditsAppliedUsd = 0;
  let questsVerified = 0;
  let reuseDividendsUsd = 0;

  for (const e of input.entries) {
    const at = Date.parse(e.at);
    if (!Number.isFinite(at) || at < fromMs || at > now.getTime()) continue;
    if (e.type === "capability_spend") {
      checks += 1;
      if (e.cacheStatus === "hit") cacheHits += 1;
      checksSpendUsd += e.netPaidUsd;
      creditsAppliedUsd += e.creditAppliedUsd;
    } else if (e.type === "llm_spend") {
      llmSpendUsd += e.estimatedCostUsd;
    } else if (e.type === "credit_earned") {
      creditsEarnedUsd += e.amountUsd;
      if (e.source === "quest_day_zero" || e.source === "quest_seed") questsVerified += 1;
      if (e.source === "reuse_dividend") reuseDividendsUsd += e.amountUsd;
    }
  }

  const launches = input.launches ?? [];
  return {
    from: new Date(fromMs).toISOString(),
    to: now.toISOString(),
    checks,
    cacheHits,
    checksSpendUsd: round(checksSpendUsd),
    llmSpendUsd: round(llmSpendUsd),
    creditsEarnedUsd: round(creditsEarnedUsd),
    creditsAppliedUsd: round(creditsAppliedUsd),
    questsVerified,
    reuseDividendsUsd: round(reuseDividendsUsd),
    sinceStart: {
      launchesWatched: input.watcherStats?.seenLaunches ?? 0,
      flaggedBlock: launches.filter((l) => l.verdict === "block").length,
      flaggedReview: launches.filter((l) => l.verdict === "review").length,
      ticks: input.watcherStats?.tickCount ?? 0,
    },
  };
}

/** Plain-text version used by the CLI (`nami report`) and chat. */
export function formatWeeklyReport(r: WeeklyReport): string {
  const spend = r.checksSpendUsd + r.llmSpendUsd;
  return [
    `NAMI weekly report · ${r.from.slice(0, 10)} → ${r.to.slice(0, 10)}`,
    `Checks run:          ${r.checks} (${r.cacheHits} reused from the shared graph)`,
    `Quests verified:     ${r.questsVerified}`,
    `Credits earned:      $${r.creditsEarnedUsd.toFixed(3)} (reuse dividends $${r.reuseDividendsUsd.toFixed(3)})`,
    `Spent:               $${spend.toFixed(3)} (checks $${r.checksSpendUsd.toFixed(3)} · LLM $${r.llmSpendUsd.toFixed(3)})`,
    `Since last start:    ${r.sinceStart.launchesWatched} launches watched · ${r.sinceStart.flaggedBlock} blocked · ${r.sinceStart.flaggedReview} to review`,
    `Credits are non-transferable usage discounts, not yield.`,
  ].join("\n");
}
