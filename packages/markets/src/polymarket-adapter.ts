import type { EconomicConfig } from "@tereno/nami-economics";
import type { InvokeMetadata, TerenoBridge } from "@tereno/nami-tereno-bridge";
import type {
  DiscoveredOpportunity,
  EligibilityStatus,
  MarketAdapter,
  MarketAuditReport,
} from "./types.js";

const GAMMA_BASE_URL = "https://gamma-api.polymarket.com";
const POLYMARKET_GEOBLOCK_URL = "https://polymarket.com/api/geoblock";

export interface PolymarketAuditInput {
  question: string;
  marketUrl?: string;
  useFreeTrial?: boolean;
  useCredit?: boolean;
}

export class PolymarketAdapter implements MarketAdapter<PolymarketAuditInput> {
  readonly id = "polymarket" as const;
  readonly name = "Polymarket (UMA Optimistic Oracle)";

  constructor(
    private readonly config: EconomicConfig,
    private readonly bridge: TerenoBridge,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  /**
   * Programmatic compliance check against Polymarket's official geoblock API.
   * Research/auditing remains available globally; execution is strictly gated.
   */
  async checkEligibility(): Promise<EligibilityStatus> {
    try {
      const response = await this.fetchImpl(POLYMARKET_GEOBLOCK_URL, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) {
        return {
          venue: "polymarket",
          readAllowed: true,
          executionAllowed: false,
          reason: `Polymarket geoblock check returned HTTP ${response.status} (fail-closed for execution).`,
        };
      }
      const data = (await response.json()) as { blocked?: boolean; country?: string; region?: string };
      const blocked = data.blocked !== false;
      const executionAllowed = !blocked && this.config.executionEnabled && !this.config.dryRun;
      return {
        venue: "polymarket",
        readAllowed: true,
        executionAllowed,
        country: data.country,
        region: data.region,
        reason: blocked
          ? `Jurisdiction ${data.country ?? "unknown"} is geoblocked on Polymarket international CLOB; read/audit only.`
          : executionAllowed
            ? `Jurisdiction ${data.country ?? "ok"} eligible and execution explicitly enabled.`
            : `Jurisdiction ${data.country ?? "ok"} eligible; execution disabled in v0.1.0 dry-run/audit mode.`,
      };
    } catch (err) {
      return {
        venue: "polymarket",
        readAllowed: true,
        executionAllowed: false,
        reason: `Geoblock check unreachable (${err instanceof Error ? err.message : String(err)}); fail-closed for execution.`,
      };
    }
  }

  async discover(query?: string, limit = 8): Promise<DiscoveredOpportunity[]> {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(Number.isFinite(limit) ? limit : 8)));
    const url = query?.trim()
      ? `${GAMMA_BASE_URL}/public-search?q=${encodeURIComponent(query.trim())}&limit_per_type=${safeLimit}&keep_closed_markets=0&events_status=active`
      : `${GAMMA_BASE_URL}/events?active=true&closed=false&limit=${safeLimit}&order=volume&ascending=false`;
    const response = await this.fetchImpl(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error(`Polymarket Gamma API failed (${response.status})`);
    const body = (await response.json()) as unknown;
    const events = Array.isArray(body)
      ? body
      : body && typeof body === "object" && Array.isArray((body as { events?: unknown[] }).events)
        ? (body as { events: unknown[] }).events
        : [];

    return events.slice(0, limit).map((item, idx) => {
      const rec = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      const slug = typeof rec.slug === "string" ? rec.slug : "";
      const title = String(rec.title ?? rec.question ?? `Polymarket Event #${idx}`);
      return {
        venue: "polymarket",
        id: String(rec.id ?? slug ?? idx),
        title,
        subject: title,
        url: slug ? `https://polymarket.com/event/${encodeURIComponent(slug)}` : undefined,
        metrics: { volume: rec.volume, active: rec.active, endDate: rec.endDate },
      };
    });
  }

  async audit(input: PolymarketAuditInput, meta: InvokeMetadata): Promise<MarketAuditReport> {
    const capInput = {
      capabilityId: "prediction.evidence" as const,
      question: input.question,
      market: "polymarket" as const,
      ...(input.marketUrl ? { marketUrl: input.marketUrl } : {}),
    };
    const outcome = input.useFreeTrial
      ? await this.bridge.freeMcpEvaluate(capInput, meta)
      : input.useCredit
        ? await this.bridge.invokeWithCredit(capInput, meta)
        : await this.bridge.invokeCapability(capInput, meta);

    const env = outcome.envelope;
    return {
      venue: "polymarket",
      subject: input.question,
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
