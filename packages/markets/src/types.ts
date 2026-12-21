import type { InvokeMetadata, TerenoInvokeOutcome } from "@tereno/nami-tereno-bridge";

export type MarketVenueId = "base" | "polymarket" | "kalshi" | "predictasiax";

export interface EligibilityStatus {
  venue: MarketVenueId;
  readAllowed: boolean;
  executionAllowed: boolean;
  country?: string;
  region?: string;
  reason: string;
}

export interface DiscoveredOpportunity {
  venue: MarketVenueId;
  id: string;
  title: string;
  subject: string;
  url?: string;
  verdict?: "allow" | "review" | "block";
  metrics?: Record<string, unknown>;
}

export interface MarketAuditReport {
  venue: MarketVenueId | "cross-venue";
  subject: string;
  overallVerdict: "allow" | "review" | "block" | "unavailable";
  reasonCodes: string[];
  totalPaidUsd: number;
  checks: Array<{
    capabilityId: string;
    outcome: TerenoInvokeOutcome;
  }>;
  receiptUrls: string[];
  limitations: string[];
  eligibility?: EligibilityStatus;
}

/**
 * Pluggable MarketAdapter contract. Future ecosystems (Hyperliquid, Pendle,
 * Solana, etc.) implement this interface with zero changes to @nami/core.
 */
export interface MarketAdapter<TAuditInput = unknown> {
  readonly id: MarketVenueId;
  readonly name: string;
  checkEligibility(): Promise<EligibilityStatus>;
  discover(query?: string, limit?: number): Promise<DiscoveredOpportunity[]>;
  audit(input: TAuditInput, meta: InvokeMetadata): Promise<MarketAuditReport>;
}

export function combineVerdicts(
  verdicts: Array<"allow" | "review" | "block" | "unavailable">,
): "allow" | "review" | "block" | "unavailable" {
  if (verdicts.length === 0) return "unavailable";
  if (verdicts.includes("block")) return "block";
  if (verdicts.includes("unavailable")) return "unavailable";
  if (verdicts.includes("review")) return "review";
  return "allow";
}
