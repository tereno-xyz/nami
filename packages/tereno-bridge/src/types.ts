import type { ChannelOrigin } from "@tereno/nami-economics";

export type CanonicalCapabilityId =
  | "contract.guard"
  | "token.metadata"
  | "chain.snapshot"
  | "prediction.evidence"
  | "token.launch.guard"
  | "token.holders.guard"
  | "entity.evidence";

export interface PredictionEvidenceContext {
  ticker?: string;
  eventTicker?: string;
  kalshiTicker?: string;
  marketId?: string;
  paxMarketId?: string;
  compareVenues?: boolean;
  [key: string]: unknown;
}

export type NamiCapabilityInput =
  | { capabilityId: "contract.guard"; address: string }
  | { capabilityId: "token.metadata"; address: string }
  | { capabilityId: "chain.snapshot" }
  | { capabilityId: "token.launch.guard"; address: string }
  | { capabilityId: "token.holders.guard"; address: string }
  | {
      capabilityId: "entity.evidence";
      entity: string;
      aspects?: string[];
    }
  | {
      capabilityId: "prediction.evidence";
      question: string;
      market?: "polymarket" | "kalshi" | "predictasiax" | "cross-venue" | string;
      marketUrl?: string;
      context?: PredictionEvidenceContext;
    };

export interface CapabilityPriceTier {
  cacheHitUsd: number;
  partialHitUsd: number;
  cacheMissUsd: number;
  ttlSeconds: number;
}

export interface TerenoDecisionEnvelope {
  verdict: "allow" | "review" | "block";
  reasonCodes: string[];
  summary?: string;
  evidence?: Record<string, unknown>;
  limitations?: string[];
  computedAtBlock?: number;
  validUntilBlock?: number;
  observedAt?: string;
  receiptUrl?: string | null;
  invocationId?: string;
  artifactId?: string;
  cacheStatus?: "hit" | "partial" | "miss" | "unknown";
  proof?: Record<string, unknown>;
  raw: Record<string, unknown>;
}

export interface InvokeMetadata {
  origin: ChannelOrigin;
  turnId: string;
  recursionDepth?: number;
}

export interface TerenoInvokeOutcome {
  ok: boolean;
  blockedByPolicy?: boolean;
  policyReasonCode?: string;
  policyReason?: string;
  rail: "x402" | "prepaid" | "credit" | "free_trial" | "policy_blocked";
  paidUsd: number;
  envelope: TerenoDecisionEnvelope | null;
  error?: string;
}

export interface TerenoClientNewsItem {
  date: string;
  title: string;
  summary: string;
  url?: string;
}

export interface TerenoClientsUpdateResponse {
  latest?: string;
  updateAvailable?: boolean;
  message?: string;
  news?: TerenoClientNewsItem[];
}

export interface TerenoTokenDelegationStatus {
  wallet: string;
  effectiveTier: "none" | "builder" | "fleet";
  shadowMode?: boolean;
  remainingDailyDiscountUsd?: number;
  raw: Record<string, unknown>;
}
