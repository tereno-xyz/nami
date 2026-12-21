import type { Address, Hex, LocalAccount } from "viem";

export type NamiNetwork = "eip155:8453" | "eip155:84532";
export type FailMode = "closed" | "open";
export type ChannelOrigin =
  | "cli"
  | "local_ui"
  | "watcher"
  | "private_dm"
  | "discord_public"
  | "telegram_public"
  | "x_public"
  | "farcaster_public";

export type ActionIntentKind = "paid_capability" | "llm_inference" | "financial_execution";

export interface PaidCapabilityIntent {
  kind: "paid_capability";
  capabilityId: string;
  subject: string;
  quotedPriceUsd: number;
  origin: ChannelOrigin;
  turnId: string;
  recursionDepth: number;
  subjectTtlSeconds?: number;
}

export interface LlmInferenceIntent {
  kind: "llm_inference";
  provider: string;
  model: string;
  estimatedCostUsd: number;
  origin: ChannelOrigin;
  turnId: string;
  recursionDepth: number;
}

export interface FinancialExecutionIntent {
  kind: "financial_execution";
  venue: "base" | "polymarket" | "kalshi" | "predictasiax";
  action: string;
  subject: string;
  notionalUsd: number;
  terenoVerdict: "allow" | "review" | "block" | "unavailable";
  terenoReceiptId?: string;
  geoEligible: boolean;
  humanApproved: boolean;
  origin: ChannelOrigin;
  turnId: string;
  recursionDepth: number;
}

export type ActionIntent =
  | PaidCapabilityIntent
  | LlmInferenceIntent
  | FinancialExecutionIntent;

export interface PolicyDecision {
  allowed: boolean;
  reasonCode:
    | "ALLOW"
    | "KILL_SWITCH_ACTIVE"
    | "PUBLIC_CHANNEL_BLOCKED"
    | "RECURSION_DEPTH_EXCEEDED"
    | "TURN_CALL_CAP_EXCEEDED"
    | "SUBJECT_COOLDOWN_ACTIVE"
    | "INVALID_AMOUNT"
    | "PER_CALL_CAP_EXCEEDED"
    | "DAILY_INTEL_BUDGET_EXCEEDED"
    | "DAILY_LLM_BUDGET_EXCEEDED"
    | "EXECUTION_DISABLED"
    | "DRY_RUN_ONLY"
    | "VERDICT_NOT_ALLOW"
    | "GEO_RESTRICTED"
    | "HUMAN_APPROVAL_REQUIRED"
    | "EXECUTION_NOTIONAL_CAP_EXCEEDED";
  reason: string;
}

export interface EconomicConfig {
  homeDir: string;
  killSwitchPath: string;
  ledgerPath: string;
  walDir: string;
  network: NamiNetwork;
  terenoApiUrl: string;
  baseRpcUrl: string;
  maxPriceUsd: number;
  dailyIntelBudgetUsd: number;
  dailyLlmBudgetUsd: number;
  maxCallsPerTurn: number;
  maxRecursionDepth: number;
  failMode: FailMode;
  privateOnly: boolean;
  dryRun: boolean;
  executionEnabled: boolean;
  iUnderstandRealFunds: boolean;
  maxExecutionNotionalUsd: number;
  humanApprovalThresholdUsd: number;
  intelWalletAddress?: Address;
  tradeWalletAddress?: Address;
  prepaidTokenConfigured: boolean;
}

export type LedgerEntry =
  | {
      type: "capability_spend";
      at: string;
      capabilityId: string;
      subject: string;
      cacheStatus: "hit" | "partial" | "miss" | "unknown";
      rail: "x402" | "prepaid" | "credit" | "free_trial";
      listPriceUsd: number;
      netPaidUsd: number;
      creditAppliedUsd: number;
      invocationId?: string;
      receiptUrl?: string;
      txHash?: string;
      replayed?: boolean;
    }
  | {
      type: "llm_spend";
      at: string;
      provider: string;
      model: string;
      inputTokens: number;
      outputTokens: number;
      estimatedCostUsd: number;
    }
  | {
      type: "credit_earned";
      at: string;
      source: "quest_day_zero" | "quest_seed" | "reuse_dividend" | "bounty_seed";
      amountUsd: number;
      referenceId?: string;
    }
  | {
      /** A look bought for NAMI in the shop. Cosmetic only: never part of the
       *  intel budget, XP or Trust. */
      type: "cosmetic_purchase";
      at: string;
      itemId: string;
      rail: "x402";
      amountUsd: number;
      purchaseId?: string;
      receiptUrl?: string;
      txHash?: string;
    };

export interface BudgetSummary {
  dayUtc: string;
  intelSpentTodayUsd: number;
  intelRemainingTodayUsd: number;
  intelDailyCapUsd: number;
  llmSpentTodayUsd: number;
  llmRemainingTodayUsd: number;
  llmDailyCapUsd: number;
  creditsEarnedTotalUsd: number;
  creditsRedeemedTotalUsd: number;
  cacheHitsTotal: number;
  partialHitsTotal: number;
  coldMissesTotal: number;
  totalCalls: number;
  killSwitchActive: boolean;
}

export interface PendingPaymentEnvelope {
  id: string;
  createdAt: string;
  method: "GET" | "POST";
  url: string;
  bodyHash: string;
  wallet: Address;
  amountUsd: number;
  paymentSignatureHeader: string;
  priceValidUntil?: string;
  status: "pending" | "settled" | "aborted";
  updatedAt: string;
  receiptId?: string;
}

/**
 * Bounded signing boundary owned strictly by @tereno/nami-economics.
 * Never exposes the raw private key string to callers or LLM prompts.
 */
export interface SignerHandle {
  readonly address: Address;
  readonly role: "intel" | "trade";
  signMessage(message: string): Promise<Hex>;
  signTypedData(parameters: Parameters<LocalAccount["signTypedData"]>[0]): Promise<Hex>;
  /** Internal escape hatch strictly for x402 viem LocalAccount binding. */
  getAccountForTransport(): LocalAccount;
  toJSON(): { address: Address; role: "intel" | "trade" };
}
