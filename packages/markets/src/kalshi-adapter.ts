import type { EconomicConfig } from "@tereno/nami-economics";
import type { InvokeMetadata, TerenoBridge } from "@tereno/nami-tereno-bridge";
import type {
  DiscoveredOpportunity,
  EligibilityStatus,
  MarketAdapter,
  MarketAuditReport,
} from "./types.js";

const KALSHI_PRIMARY_API = "https://api.elections.kalshi.com/trade-api/v2";
const KALSHI_FALLBACK_API = "https://external-api.kalshi.com/trade-api/v2";
const KALSHI_TICKER_RE = /\b(KX[A-Z0-9]{2,}(?:-[A-Z0-9]+)*)\b/i;

export interface KalshiAuditInput {
  question: string;
  ticker?: string;
  marketUrl?: string;
  compareVenues?: boolean;
  useFreeTrial?: boolean;
  useCredit?: boolean;
}

export class KalshiAdapter implements MarketAdapter<KalshiAuditInput> {
  readonly id = "kalshi" as const;
  readonly name = "Kalshi (CFTC DCM & Cross-Venue Diff)";

  constructor(
    private readonly config: EconomicConfig,
    private readonly bridge: TerenoBridge,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly env: Record<string, string | undefined> = process.env,
  ) {}

  /**
   * Public Kalshi market reads are open globally.
   * Execution strictly requires operator KYC attestation + RSA/Ed25519 API keys.
   */
  async checkEligibility(): Promise<EligibilityStatus> {
    const hasKeyId = Boolean(this.env.KALSHI_API_KEY_ID?.trim());
    const hasKeyPath = Boolean(this.env.KALSHI_PRIVATE_KEY_PATH?.trim());
    const kycConfirmed = this.env.KALSHI_US_KYC_CONFIRMED?.trim().toLowerCase() === "true";

    const executionAllowed =
      hasKeyId &&
      hasKeyPath &&
      kycConfirmed &&
      this.config.executionEnabled &&
      !this.config.dryRun;

    return {
      venue: "kalshi",
      readAllowed: true,
      executionAllowed,
      reason: executionAllowed
        ? "Kalshi KYC credentials confirmed and live execution enabled."
        : "Kalshi public rule/contract auditing active; live execution requires KYC account keys + KALSHI_US_KYC_CONFIRMED=true + non-blocked US egress (deferred to v0.2).",
    };
  }

  async discover(_query?: string, limit = 10): Promise<DiscoveredOpportunity[]> {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(Number.isFinite(limit) ? limit : 10)));
    const urls = [
      `${KALSHI_PRIMARY_API}/events?status=open&with_nested_markets=true&limit=${safeLimit}`,
      `${KALSHI_FALLBACK_API}/events?status=open&with_nested_markets=true&limit=${safeLimit}`,
    ];

    let body: { events?: Array<Record<string, unknown>> } | null = null;
    for (const url of urls) {
      try {
        const res = await this.fetchImpl(url, {
          headers: { accept: "application/json" },
          signal: AbortSignal.timeout(6_000),
        });
        if (res.ok) {
          body = (await res.json()) as { events?: Array<Record<string, unknown>> };
          break;
        }
      } catch {
        // Fallback to secondary Kalshi base URL
      }
    }
    if (!body) throw new Error("Kalshi Trade API v2 unreachable on primary and fallback endpoints.");

    const results: DiscoveredOpportunity[] = [];
    for (const ev of body.events ?? []) {
      const markets = Array.isArray(ev.markets) ? (ev.markets as Array<Record<string, unknown>>) : [];
      const firstMarket = markets.find((m) => !Array.isArray(m.mve_selected_legs)) ?? markets[0];
      const ticker = String(firstMarket?.ticker ?? ev.event_ticker ?? "");
      if (!ticker) continue;
      results.push({
        venue: "kalshi",
        id: ticker,
        title: String(ev.title ?? firstMarket?.title ?? ticker),
        subject: ticker,
        url: `https://kalshi.com/markets/${encodeURIComponent(String(ev.series_ticker ?? ticker).toLowerCase())}`,
        metrics: {
          eventTicker: ev.event_ticker,
          closeTime: firstMarket?.close_time,
          yesBid: firstMarket?.yes_bid_dollars ?? firstMarket?.yes_bid,
          yesAsk: firstMarket?.yes_ask_dollars ?? firstMarket?.yes_ask,
          canCloseEarly: firstMarket?.can_close_early,
        },
      });
      if (results.length >= limit) break;
    }
    return results;
  }

  async audit(input: KalshiAuditInput, meta: InvokeMetadata): Promise<MarketAuditReport> {
    const inferredTicker =
      input.ticker?.trim().toUpperCase() ||
      input.question.match(KALSHI_TICKER_RE)?.[1]?.toUpperCase();
    const market = input.compareVenues ? ("cross-venue" as const) : ("kalshi" as const);

    const capInput = {
      capabilityId: "prediction.evidence" as const,
      question: input.question,
      market,
      ...(input.marketUrl ? { marketUrl: input.marketUrl } : {}),
      context: {
        ...(inferredTicker ? { ticker: inferredTicker } : {}),
        ...(input.compareVenues ? { compareVenues: true } : {}),
      },
    };

    const outcome = input.useFreeTrial
      ? await this.bridge.freeMcpEvaluate(capInput, meta)
      : input.useCredit
        ? await this.bridge.invokeWithCredit(capInput, meta)
        : await this.bridge.invokeCapability(capInput, meta);

    const env = outcome.envelope;
    return {
      venue: market,
      subject: inferredTicker ?? input.question,
      overallVerdict: outcome.ok && env ? env.verdict : this.config.failMode === "closed" ? "block" : "unavailable",
      reasonCodes: outcome.ok && env ? env.reasonCodes : outcome.policyReasonCode ? [outcome.policyReasonCode] : [],
      totalPaidUsd: outcome.paidUsd,
      checks: [{ capabilityId: "prediction.evidence", outcome }],
      receiptUrls: env?.receiptUrl ? [env.receiptUrl] : [],
      limitations: [
        ...(env?.limitations ?? []),
        ...(!outcome.ok && outcome.error ? [outcome.error] : []),
      ],
      eligibility: await this.checkEligibility(),
    };
  }
}
