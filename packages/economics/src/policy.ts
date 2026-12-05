import { randomUUID } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { EconomicLedger } from "./ledger.js";
import type { ActionIntent, ChannelOrigin, EconomicConfig, PolicyDecision } from "./types.js";

const PUBLIC_ORIGINS = new Set<ChannelOrigin>([
  "discord_public",
  "telegram_public",
  "x_public",
  "farcaster_public",
]);

const MAX_TRACKED_TURNS = 500;
const MAX_TRACKED_COOLDOWNS = 2_000;

interface ActiveReservation {
  id: string;
  kind: "paid_capability" | "llm_inference";
  turnId: string;
  amountUsd: number;
  subjectKey?: string;
}

/**
 * Deterministic policy enforcement gate owned outside the LLM runtime.
 * Every paid Tereno call, metered LLM call, and financial execution intent must
 * pass `evaluate()` (or atomic `reserve()`) before any key or payment rail is invoked.
 */
export class PolicyGuard {
  private readonly turnCallCounts = new Map<string, number>();
  private readonly subjectCooldownUntilMs = new Map<string, number>();
  private readonly activeReservations = new Map<string, ActiveReservation>();
  private readonly inFlightSubjects = new Set<string>();

  constructor(
    private readonly config: EconomicConfig,
    private readonly ledger: EconomicLedger,
    private readonly now: () => number = Date.now,
  ) {}

  isKillSwitchActive(): boolean {
    try {
      lstatSync(this.config.killSwitchPath);
      return true;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | null)?.code;
      if (code === "ENOENT") return false;
      // Fail closed on unexpected filesystem/permission errors
      return true;
    }
  }

  engageKillSwitch(reason = "operator_halt"): void {
    mkdirSync(dirname(this.config.killSwitchPath), { recursive: true, mode: 0o700 });
    writeFileSync(
      this.config.killSwitchPath,
      JSON.stringify({ haltedAt: new Date(this.now()).toISOString(), reason }) + "\n",
      { mode: 0o600 },
    );
  }

  releaseKillSwitch(): void {
    if (existsSync(this.config.killSwitchPath)) {
      unlinkSync(this.config.killSwitchPath);
    }
  }

  private pruneMaps(): void {
    const nowMs = this.now();
    if (this.subjectCooldownUntilMs.size > MAX_TRACKED_COOLDOWNS) {
      for (const [k, until] of this.subjectCooldownUntilMs) {
        if (until <= nowMs) this.subjectCooldownUntilMs.delete(k);
      }
      while (this.subjectCooldownUntilMs.size > MAX_TRACKED_COOLDOWNS) {
        const oldest = this.subjectCooldownUntilMs.keys().next().value;
        if (oldest === undefined) break;
        this.subjectCooldownUntilMs.delete(oldest);
      }
    }
    while (this.turnCallCounts.size > MAX_TRACKED_TURNS) {
      const oldest = this.turnCallCounts.keys().next().value;
      if (oldest === undefined) break;
      this.turnCallCounts.delete(oldest);
    }
  }

  private pendingIntelUsd(): number {
    let sum = 0;
    for (const r of this.activeReservations.values()) {
      if (r.kind === "paid_capability") sum += r.amountUsd;
    }
    return sum;
  }

  private pendingLlmUsd(): number {
    let sum = 0;
    for (const r of this.activeReservations.values()) {
      if (r.kind === "llm_inference") sum += r.amountUsd;
    }
    return sum;
  }

  private pendingCallsForTurn(turnId: string): number {
    let count = 0;
    for (const r of this.activeReservations.values()) {
      if (r.turnId === turnId) count += 1;
    }
    return count;
  }

  remainingDailyIntelBudgetUsd(): number {
    const spent = this.ledger.intelSpentForDay() + this.pendingIntelUsd();
    return Number(Math.max(0, this.config.dailyIntelBudgetUsd - spent).toFixed(6));
  }

  markTurnCallExecuted(turnId: string): void {
    this.turnCallCounts.set(turnId, (this.turnCallCounts.get(turnId) ?? 0) + 1);
    this.pruneMaps();
  }

  markSubjectAudited(capabilityId: string, subject: string, ttlSeconds: number): void {
    if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) return;
    const key = `${capabilityId}:${subject.trim().toLowerCase()}`;
    this.subjectCooldownUntilMs.set(key, this.now() + ttlSeconds * 1000);
    this.pruneMaps();
  }

  /**
   * Atomically evaluates and reserves budget + turn slot + subject in-flight lock
   * synchronously before any async network/signing I/O to prevent TOCTOU races.
   */
  reserve(intent: ActionIntent): { decision: PolicyDecision; reservationId?: string } {
    const decision = this.evaluate(intent);
    if (!decision.allowed) {
      return { decision };
    }
    if (intent.kind === "paid_capability") {
      const id = randomUUID();
      const subjectKey = `${intent.capabilityId}:${intent.subject.trim().toLowerCase()}`;
      this.activeReservations.set(id, {
        id,
        kind: "paid_capability",
        turnId: intent.turnId,
        amountUsd: intent.quotedPriceUsd,
        subjectKey: intent.quotedPriceUsd > 0 ? subjectKey : undefined,
      });
      if (intent.quotedPriceUsd > 0) {
        this.inFlightSubjects.add(subjectKey);
      }
      return { decision, reservationId: id };
    }
    if (intent.kind === "llm_inference") {
      const id = randomUUID();
      this.activeReservations.set(id, {
        id,
        kind: "llm_inference",
        turnId: intent.turnId,
        amountUsd: intent.estimatedCostUsd,
      });
      return { decision, reservationId: id };
    }
    return { decision };
  }

  commitReservation(reservationId: string, ttlSeconds?: number): void {
    const res = this.activeReservations.get(reservationId);
    if (!res) return;
    this.activeReservations.delete(reservationId);
    if (res.subjectKey) {
      this.inFlightSubjects.delete(res.subjectKey);
      if (ttlSeconds && Number.isFinite(ttlSeconds) && ttlSeconds > 0) {
        this.subjectCooldownUntilMs.set(res.subjectKey, this.now() + ttlSeconds * 1000);
      }
    }
    this.markTurnCallExecuted(res.turnId);
  }

  releaseReservation(reservationId: string): void {
    const res = this.activeReservations.get(reservationId);
    if (!res) return;
    this.activeReservations.delete(reservationId);
    if (res.subjectKey) {
      this.inFlightSubjects.delete(res.subjectKey);
    }
  }

  evaluate(intent: ActionIntent): PolicyDecision {
    if (this.isKillSwitchActive()) {
      return {
        allowed: false,
        reasonCode: "KILL_SWITCH_ACTIVE",
        reason: `Kill switch file present at ${this.config.killSwitchPath}. Run 'nami resume' or remove the file to continue.`,
      };
    }

    if (this.config.privateOnly && PUBLIC_ORIGINS.has(intent.origin)) {
      return {
        allowed: false,
        reasonCode: "PUBLIC_CHANNEL_BLOCKED",
        reason: `Refused ${intent.kind} from public origin "${intent.origin}" (NAMI_PRIVATE_ONLY=true).`,
      };
    }

    if (intent.recursionDepth > this.config.maxRecursionDepth) {
      return {
        allowed: false,
        reasonCode: "RECURSION_DEPTH_EXCEEDED",
        reason: `Recursion depth ${intent.recursionDepth} exceeds limit ${this.config.maxRecursionDepth}.`,
      };
    }

    const callsInTurn =
      (this.turnCallCounts.get(intent.turnId) ?? 0) + this.pendingCallsForTurn(intent.turnId);
    if (callsInTurn >= this.config.maxCallsPerTurn) {
      return {
        allowed: false,
        reasonCode: "TURN_CALL_CAP_EXCEEDED",
        reason: `Turn ${intent.turnId} already executed ${callsInTurn} metered calls (cap: ${this.config.maxCallsPerTurn}).`,
      };
    }

    if (intent.kind === "paid_capability") {
      if (!Number.isFinite(intent.quotedPriceUsd) || intent.quotedPriceUsd < 0) {
        return {
          allowed: false,
          reasonCode: "INVALID_AMOUNT",
          reason: `Invalid quoted price: ${intent.quotedPriceUsd}`,
        };
      }

      const subjectKey = `${intent.capabilityId}:${intent.subject.trim().toLowerCase()}`;
      if (intent.quotedPriceUsd > 0 && this.inFlightSubjects.has(subjectKey)) {
        return {
          allowed: false,
          reasonCode: "SUBJECT_COOLDOWN_ACTIVE",
          reason: `Concurrent duplicate paid call for ${subjectKey} blocked while another call is in flight.`,
        };
      }
      const cooldownUntil = this.subjectCooldownUntilMs.get(subjectKey) ?? 0;
      if (cooldownUntil > this.now()) {
        const remainingSec = Math.ceil((cooldownUntil - this.now()) / 1000);
        return {
          allowed: false,
          reasonCode: "SUBJECT_COOLDOWN_ACTIVE",
          reason: `Duplicate paid call for ${subjectKey} blocked during active TTL (${remainingSec}s remaining). Reuse local cached result.`,
        };
      }

      if (intent.quotedPriceUsd > this.config.maxPriceUsd) {
        return {
          allowed: false,
          reasonCode: "PER_CALL_CAP_EXCEEDED",
          reason: `Quoted $${intent.quotedPriceUsd.toFixed(4)} exceeds per-call cap $${this.config.maxPriceUsd.toFixed(4)}.`,
        };
      }

      const spentToday = this.ledger.intelSpentForDay() + this.pendingIntelUsd();
      if (this.ledger.hasCorruption() && intent.quotedPriceUsd > 0) {
        return {
          allowed: false,
          reasonCode: "DAILY_INTEL_BUDGET_EXCEEDED",
          reason: "Fail-closed: ledger corruption detected; refusing paid intel spend until repaired.",
        };
      }
      if (spentToday + intent.quotedPriceUsd > this.config.dailyIntelBudgetUsd) {
        return {
          allowed: false,
          reasonCode: "DAILY_INTEL_BUDGET_EXCEEDED",
          reason: `Daily intel budget $${this.config.dailyIntelBudgetUsd.toFixed(4)} would be exceeded (spent $${spentToday.toFixed(4)} + $${intent.quotedPriceUsd.toFixed(4)}).`,
        };
      }

      return { allowed: true, reasonCode: "ALLOW", reason: "Paid capability approved by PolicyGuard." };
    }

    if (intent.kind === "llm_inference") {
      if (!Number.isFinite(intent.estimatedCostUsd) || intent.estimatedCostUsd < 0) {
        return {
          allowed: false,
          reasonCode: "INVALID_AMOUNT",
          reason: `Invalid estimated LLM cost: ${intent.estimatedCostUsd}`,
        };
      }
      const llmSpentToday = this.ledger.llmSpentForDay() + this.pendingLlmUsd();
      if (llmSpentToday + intent.estimatedCostUsd > this.config.dailyLlmBudgetUsd) {
        return {
          allowed: false,
          reasonCode: "DAILY_LLM_BUDGET_EXCEEDED",
          reason: `Daily LLM budget $${this.config.dailyLlmBudgetUsd.toFixed(4)} would be exceeded (spent $${llmSpentToday.toFixed(4)}).`,
        };
      }
      return { allowed: true, reasonCode: "ALLOW", reason: "LLM inference call approved by PolicyGuard." };
    }

    // Financial execution intent (Base swap / Polymarket / Kalshi order)
    if (!this.config.executionEnabled) {
      return {
        allowed: false,
        reasonCode: "EXECUTION_DISABLED",
        reason: "Financial execution is disabled (NAMI_EXECUTION_ENABLED=false). Research/audit mode only.",
      };
    }

    if (this.config.dryRun) {
      return {
        allowed: false,
        reasonCode: "DRY_RUN_ONLY",
        reason: "Financial execution blocked in dry-run mode (NAMI_DRY_RUN=true).",
      };
    }

    if (intent.terenoVerdict !== "allow") {
      return {
        allowed: false,
        reasonCode: "VERDICT_NOT_ALLOW",
        reason: `Fail-closed: Tereno pre-action verdict is "${intent.terenoVerdict}" (must be "allow").`,
      };
    }

    if (!intent.geoEligible) {
      return {
        allowed: false,
        reasonCode: "GEO_RESTRICTED",
        reason: `Geographic / compliance eligibility check failed for venue "${intent.venue}".`,
      };
    }

    if (!Number.isFinite(intent.notionalUsd) || intent.notionalUsd <= 0) {
      return {
        allowed: false,
        reasonCode: "INVALID_AMOUNT",
        reason: `Invalid execution notional: ${intent.notionalUsd}`,
      };
    }

    if (intent.notionalUsd > this.config.maxExecutionNotionalUsd) {
      return {
        allowed: false,
        reasonCode: "EXECUTION_NOTIONAL_CAP_EXCEEDED",
        reason: `Notional $${intent.notionalUsd.toFixed(2)} exceeds hard cap $${this.config.maxExecutionNotionalUsd.toFixed(2)}.`,
      };
    }

    if (intent.notionalUsd > this.config.humanApprovalThresholdUsd && !intent.humanApproved) {
      return {
        allowed: false,
        reasonCode: "HUMAN_APPROVAL_REQUIRED",
        reason: `Notional $${intent.notionalUsd.toFixed(2)} exceeds human approval threshold ($${this.config.humanApprovalThresholdUsd.toFixed(2)}).`,
      };
    }

    return { allowed: true, reasonCode: "ALLOW", reason: "Financial execution approved by PolicyGuard." };
  }
}
