import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname } from "node:path";
import type { BudgetSummary, LedgerEntry } from "./types.js";

function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const MAX_IN_MEMORY_ENTRIES = 10_000;

function isValidNonNegative(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= 0;
}

function validateLedgerEntry(raw: unknown): LedgerEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Record<string, unknown>;
  if (typeof e.at !== "string" || e.at.length < 10) return null;
  if (e.type === "capability_spend") {
    if (
      !isValidNonNegative(e.listPriceUsd) ||
      !isValidNonNegative(e.netPaidUsd) ||
      !isValidNonNegative(e.creditAppliedUsd)
    ) {
      return null;
    }
    return raw as LedgerEntry;
  }
  if (e.type === "llm_spend") {
    if (
      !isValidNonNegative(e.estimatedCostUsd) ||
      !isValidNonNegative(e.inputTokens) ||
      !isValidNonNegative(e.outputTokens)
    ) {
      return null;
    }
    return raw as LedgerEntry;
  }
  if (e.type === "credit_earned") {
    if (!isValidNonNegative(e.amountUsd)) {
      return null;
    }
    return raw as LedgerEntry;
  }
  if (e.type === "cosmetic_purchase") {
    if (!isValidNonNegative(e.amountUsd) || typeof e.itemId !== "string") {
      return null;
    }
    return raw as LedgerEntry;
  }
  return null;
}

/**
 * Append-only local JSONL economic ledger. Tracks real USDC spend, LLM token
 * costs, Tereno credits earned/redeemed, and cache reuse efficiency.
 */
export class EconomicLedger {
  private entries: LedgerEntry[] = [];
  private lastStatSize = -1;
  private lastStatMtimeMs = -1;
  private corruptionDetected = false;

  constructor(
    private readonly filePath: string,
    private readonly now: () => number = Date.now,
  ) {
    this.loadExisting();
  }

  hasCorruption(): boolean {
    return this.corruptionDetected;
  }

  reloadIfChanged(): void {
    if (!existsSync(this.filePath)) return;
    try {
      const st = statSync(this.filePath);
      if (st.size !== this.lastStatSize || st.mtimeMs !== this.lastStatMtimeMs) {
        this.loadExisting();
      }
    } catch {
      this.corruptionDetected = true;
    }
  }

  private loadExisting(): void {
    if (!existsSync(this.filePath)) {
      this.entries = [];
      this.lastStatSize = 0;
      this.lastStatMtimeMs = 0;
      return;
    }
    const st = statSync(this.filePath);
    const raw = readFileSync(this.filePath, "utf8");
    const lines = raw.split("\n").filter((l) => l.trim().length > 0);
    const parsedEntries: LedgerEntry[] = [];
    let corruptNonTrailing = false;

    for (let i = 0; i < lines.length; i += 1) {
      const trimmed = lines[i]!.trim();
      const isLast = i === lines.length - 1;
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        const valid = validateLedgerEntry(parsed);
        if (!valid) {
          if (!isLast) corruptNonTrailing = true;
          continue;
        }
        parsedEntries.push(valid);
      } catch {
        // Only tolerate a truncated trailing line after an abrupt crash
        if (!isLast) corruptNonTrailing = true;
      }
    }

    this.corruptionDetected = corruptNonTrailing;
    this.entries =
      parsedEntries.length > MAX_IN_MEMORY_ENTRIES
        ? parsedEntries.slice(parsedEntries.length - MAX_IN_MEMORY_ENTRIES)
        : parsedEntries;
    this.lastStatSize = st.size;
    this.lastStatMtimeMs = st.mtimeMs;
  }

  record(entry: LedgerEntry): void {
    const valid = validateLedgerEntry(entry);
    if (!valid) {
      throw new Error("Refusing to record invalid or negative/non-finite ledger entry");
    }
    this.entries.push(valid);
    if (this.entries.length > MAX_IN_MEMORY_ENTRIES) {
      this.entries.shift();
    }
    mkdirSync(dirname(this.filePath), { recursive: true, mode: 0o700 });
    appendFileSync(this.filePath, JSON.stringify(valid) + "\n", { mode: 0o600 });
    try {
      const st = statSync(this.filePath);
      this.lastStatSize = st.size;
      this.lastStatMtimeMs = st.mtimeMs;
    } catch {
      // best-effort stat refresh
    }
  }

  allEntries(): readonly LedgerEntry[] {
    return this.entries;
  }

  intelSpentForDay(dayUtc = utcDay(new Date(this.now()))): number {
    this.reloadIfChanged();
    let total = 0;
    for (const entry of this.entries) {
      if (entry.type === "capability_spend" && entry.at.slice(0, 10) === dayUtc) {
        total += entry.netPaidUsd;
      }
    }
    return Number(total.toFixed(6));
  }

  llmSpentForDay(dayUtc = utcDay(new Date(this.now()))): number {
    this.reloadIfChanged();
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
