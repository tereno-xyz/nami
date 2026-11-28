import { existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { EconomicLedger } from "./ledger.js";
import type { ActionIntent, ChannelOrigin, EconomicConfig, PolicyDecision } from "./types.js";

const PUBLIC_ORIGINS = new Set<ChannelOrigin>([
  "discord_public",
  "telegram_public",
  "x_public",
  "farcaster_public",
]);

/**
 * Deterministic policy enforcement gate owned outside the LLM runtime.
 * Every paid Tereno call, metered LLM call, and financial execution intent must
 * pass `evaluate()` before any key or payment rail is invoked.
 */
export class PolicyGuard {
  private readonly turnCallCounts = new Map<string, number>();
  private readonly subjectCooldownUntilMs = new Map<string, number>();

  constructor(
    private readonly config: EconomicConfig,
    private readonly ledger: EconomicLedger,
    private readonly now: () => number = Date.now,
  ) {}

  isKillSwitchActive(): boolean {
    return existsSync(this.config.killSwitchPath);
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

  markTurnCallExecuted(turnId: string): void {
    this.turnCallCounts.set(turnId, (this.turnCallCounts.get(turnId) ?? 0) + 1);
  }

  markSubjectAudited(capabilityId: string, subject: string, ttlSeconds: number): void {
    if (ttlSeconds <= 0) return;
    const key = `${capabilityId}:${subject.trim().toLowerCase()}`;
    this.subjectCooldownUntilMs.set(key, this.now() + ttlSeconds * 1000);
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

    const callsInTurn = this.turnCallCounts.get(intent.turnId) ?? 0;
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

      const spentToday = this.ledger.intelSpentForDay();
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
      const llmSpentToday = this.ledger.llmSpentForDay();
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
