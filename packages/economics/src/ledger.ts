import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import type { BudgetSummary, LedgerEntry } from "./types.js";

function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Append-only local JSONL economic ledger. Tracks real USDC spend, LLM token
 * costs, Tereno credits earned/redeemed, and cache reuse efficiency.
 */
export class EconomicLedger {
  private readonly entries: LedgerEntry[] = [];

  constructor(
    private readonly filePath: string,
    private readonly now: () => number = Date.now,
  ) {
    this.loadExisting();
  }

  private loadExisting(): void {
    if (!existsSync(this.filePath)) return;
    const raw = readFileSync(this.filePath, "utf8");
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        this.entries.push(JSON.parse(trimmed) as LedgerEntry);
      } catch {
        // Ignore truncated trailing line after abrupt crash
      }
    }
  }

  record(entry: LedgerEntry): void {
    this.entries.push(entry);
    mkdirSync(dirname(this.filePath), { recursive: true, mode: 0o700 });
    appendFileSync(this.filePath, JSON.stringify(entry) + "\n", { mode: 0o600 });
  }

  allEntries(): readonly LedgerEntry[] {
    return this.entries;
  }

  intelSpentForDay(dayUtc = utcDay(new Date(this.now()))): number {
    let total = 0;
    for (const entry of this.entries) {
      if (entry.type === "capability_spend" && entry.at.slice(0, 10) === dayUtc) {
        total += entry.netPaidUsd;
      }
    }
    return Number(total.toFixed(6));
  }

  llmSpentForDay(dayUtc = utcDay(new Date(this.now()))): number {
    let total = 0;
    for (const entry of this.entries) {
      if (entry.type === "llm_spend" && entry.at.slice(0, 10) === dayUtc) {
        total += entry.estimatedCostUsd;
      }
    }
    return Number(total.toFixed(6));
  }

  summarize(caps: {
    intelDailyCapUsd: number;
    llmDailyCapUsd: number;
    killSwitchActive: boolean;
  }): BudgetSummary {
    const dayUtc = utcDay(new Date(this.now()));
    const intelSpentTodayUsd = this.intelSpentForDay(dayUtc);
    const llmSpentTodayUsd = this.llmSpentForDay(dayUtc);

    let creditsEarnedTotalUsd = 0;
    let creditsRedeemedTotalUsd = 0;
    let cacheHitsTotal = 0;
    let partialHitsTotal = 0;
    let coldMissesTotal = 0;
    let totalCalls = 0;

    for (const entry of this.entries) {
      if (entry.type === "credit_earned") {
        creditsEarnedTotalUsd += entry.amountUsd;
      } else if (entry.type === "capability_spend") {
        totalCalls += 1;
        creditsRedeemedTotalUsd += entry.creditAppliedUsd;
        if (entry.cacheStatus === "hit") cacheHitsTotal += 1;
        else if (entry.cacheStatus === "partial") partialHitsTotal += 1;
        else if (entry.cacheStatus === "miss") coldMissesTotal += 1;
      }
    }

    return {
      dayUtc,
      intelSpentTodayUsd,
      intelRemainingTodayUsd: Number(Math.max(0, caps.intelDailyCapUsd - intelSpentTodayUsd).toFixed(6)),
      intelDailyCapUsd: caps.intelDailyCapUsd,
      llmSpentTodayUsd,
      llmRemainingTodayUsd: Number(Math.max(0, caps.llmDailyCapUsd - llmSpentTodayUsd).toFixed(6)),
      llmDailyCapUsd: caps.llmDailyCapUsd,
      creditsEarnedTotalUsd: Number(creditsEarnedTotalUsd.toFixed(6)),
      creditsRedeemedTotalUsd: Number(creditsRedeemedTotalUsd.toFixed(6)),
      cacheHitsTotal,
      partialHitsTotal,
      coldMissesTotal,
      totalCalls,
      killSwitchActive: caps.killSwitchActive,
    };
  }
}
