import type { EconomicConfig } from "@tereno/nami-economics";
import type { InvokeMetadata, TerenoBridge } from "@tereno/nami-tereno-bridge";
import { combineVerdicts, type DiscoveredOpportunity, type EligibilityStatus, type MarketAdapter, type MarketAuditReport } from "./types.js";

const PAX_PUBLIC_API = "https://api.predictasiax.com";

export interface PaxAuditInput {
  question: string;
  marketId?: string;
  marketUrl?: string;
  compareVenues?: boolean;
  useFreeTrial?: boolean;
  useCredit?: boolean;
}

/**
 * PredictAsiaX (PAX) MarketAdapter for NAMI Companion.
 * - Read-only discovery uses Tereno's PAX discovery surface with direct public
 *   PAX fallback (`GET /v1/events`, `GET /v1/markets/{id}`), preserving clear
 *   `Market data via PredictAsiaX` attribution.
 * - Independent verification & resolution auditing routes through Tereno's
 *   `prediction.evidence` (`Intelligence powered by Tereno`).
 * - Authorized execution ALWAYS routes through Tereno's PAX Economic Adapter;
 *   NAMI Companion never holds PAX builder credentials.
 */
export class PaxAdapter implements MarketAdapter<PaxAuditInput> {
  readonly id = "predictasiax" as const;
  readonly name = "PredictAsiaX (Asia-Focused Prediction Markets)";

  constructor(
    private readonly config: EconomicConfig,
    private readonly bridge: TerenoBridge,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly env: Record<string, string | undefined> = process.env,
  ) {}

  async checkEligibility(): Promise<EligibilityStatus> {
    const rawPax = (this.env.NAMI_PAX_ENABLED || "").trim().toLowerCase();
    const pmOn = (this.env.NAMI_ENABLE_PREDICTION_MARKETS || "").trim().toLowerCase() === "true";
    const paxEnabled = rawPax === "false" || rawPax === "0" ? false : rawPax === "true" || rawPax === "1" || pmOn;
    const sandboxAllowed = (this.env.NAMI_PAX_SANDBOX_ENABLED || "").trim().toLowerCase() === "true";

    return {
      venue: "predictasiax",
      readAllowed: paxEnabled,
      executionAllowed: paxEnabled && sandboxAllowed && !this.config.dryRun,
      reason: paxEnabled
        ? sandboxAllowed
          ? "PredictAsiaX read-only terminal active; simulated sandbox intents routed through Tereno (live real-money execution disabled pending founder & PAX signoff)."
          : "PredictAsiaX read-only terminal active (Market data via PredictAsiaX); confirm local jurisdiction eligibility before connecting an account."
        : "PredictAsiaX integration is disabled by feature flag (set NAMI_PAX_ENABLED=true).",
    };
  }

  async discover(query?: string, limit = 12): Promise<DiscoveredOpportunity[]> {
    const safeLimit = Math.max(1, Math.min(50, Math.floor(Number.isFinite(limit) ? limit : 12)));

    // Prefer Tereno's canonical PAX discovery endpoint; gracefully fall back to PAX public /v1/events
    try {
      const fromTereno = await this.bridge.searchPaxMarkets({ q: query, limit: safeLimit });
      const markets = Array.isArray(fromTereno.markets) ? (fromTereno.markets as Array<Record<string, unknown>>) : [];
      if (markets.length > 0) {
        return markets.slice(0, safeLimit).map((m) => {
          const id = String(m.marketId ?? m.id ?? "");
          const obs = (m.observedPrices ?? {}) as Record<string, unknown>;
          return {
            venue: "predictasiax" as const,
            id,
            title: String(m.title ?? id),
            subject: id,
            url: typeof m.url === "string" ? m.url : `https://predictasiax.com/markets/${encodeURIComponent(id)}`,
            metrics: {
              category: m.category,
              isAsiaFocused: m.isAsiaFocused,
              yesPrice: obs.yes ?? null,
              noPrice: obs.no ?? null,
              volumeUsdt: m.volumeUsdt ?? null,
              attribution: "Market data via PredictAsiaX",
            },
          };
        });
      }
    } catch {
      // Fallback to PAX public read-only events endpoint (no key required)
    }

    const res = await this.fetchImpl(`${PAX_PUBLIC_API}/v1/events?limit=30`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) throw new Error(`PredictAsiaX public events returned HTTP ${res.status}`);
    const body = (await res.json()) as { data?: { events?: Array<Record<string, unknown>> } };
    const events = Array.isArray(body.data?.events) ? body.data!.events : [];
    const qLower = (query ?? "").trim().toLowerCase();
    const out: DiscoveredOpportunity[] = [];
    for (const ev of events) {
      const top = Array.isArray(ev.top_markets) ? (ev.top_markets as Array<Record<string, unknown>>) : [];
      for (const m of top) {
        const id = String(m.id ?? "");
        const title = String(m.title ?? ev.title ?? id);
        if (!id) continue;
        if (qLower && !`${id} ${title} ${String(ev.category ?? "")}`.toLowerCase().includes(qLower)) continue;
        out.push({
          venue: "predictasiax",
          id,
          title,
          subject: id,
          url: `https://predictasiax.com/markets/${encodeURIComponent(id)}`,
          metrics: {
            category: ev.category ?? "General",
            yesPrice: m.yes_price ?? null,
            volumeUsdt: m.volume ?? null,
            attribution: "Market data via PredictAsiaX",
          },
        });
        if (out.length >= safeLimit) return out;
      }
    }
    return out;
  }

  async audit(input: PaxAuditInput, meta: InvokeMetadata): Promise<MarketAuditReport> {
    const market = input.compareVenues ? ("cross-venue" as const) : ("predictasiax" as const);
    const capInput = {
      capabilityId: "prediction.evidence" as const,
      question: input.question,
      market,
      ...(input.marketUrl
        ? { marketUrl: input.marketUrl }
        : input.marketId
          ? { marketUrl: `https://predictasiax.com/markets/${encodeURIComponent(input.marketId)}` }
          : {}),
      context: {
        ...(input.marketId ? { marketId: input.marketId, paxMarketId: input.marketId } : {}),
        ...(input.compareVenues ? { compareVenues: true } : {}),
      },
    };

    const outcome = input.useFreeTrial
      ? await this.bridge.freeMcpEvaluate(capInput, meta)
      : input.useCredit
        ? await this.bridge.invokeWithCredit(capInput, meta)
        : await this.bridge.invokeCapability(capInput, meta);

    const eligibility = await this.checkEligibility();
    const verdict = outcome.envelope?.verdict ?? "unavailable";
    const reasonCodes = outcome.envelope?.reasonCodes ?? (outcome.policyReasonCode ? [outcome.policyReasonCode] : []);
    const receiptUrls = outcome.envelope?.receiptUrl ? [outcome.envelope.receiptUrl] : [];
    const limitations = [
      ...(outcome.envelope?.limitations ?? []),
      "Market data via PredictAsiaX; Intelligence powered by Tereno.",
      "Observed market prices are not independent statistical forecasts or investment advice.",
    ];

    return {
      venue: market === "cross-venue" ? "cross-venue" : "predictasiax",
      subject: input.marketId || input.question,
      overallVerdict: combineVerdicts([verdict]),
      reasonCodes,
      totalPaidUsd: outcome.paidUsd,
      checks: [{ capabilityId: "prediction.evidence", outcome }],
      receiptUrls,
      limitations,
      eligibility,
    };
  }
}
