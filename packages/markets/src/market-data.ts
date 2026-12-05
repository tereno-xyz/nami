/**
 * Read-only market data for NAMI's trading terminal.
 *
 * - Base tokens: GeckoTerminal public API (trending pools + OHLCV candles).
 * - Polymarket: Gamma markets + CLOB price history.
 * - Kalshi: Trade API v2 events/markets + candlesticks.
 *
 * Every venue fails independently: one unreachable API never blanks the
 * others. Nothing here signs, trades or spends.
 */

export type TerminalVenue = "base" | "polymarket" | "kalshi";
export type ChartRange = "1D" | "1W" | "1M";

export interface MarketRow {
  venue: TerminalVenue;
  id: string;
  kind: "token" | "prediction";
  title: string;
  symbol: string;
  /** USD for tokens; YES probability 0..1 for predictions. */
  price: number;
  /** Percent change over 24h for tokens; absolute probability-point change for predictions. */
  change24h: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
  url?: string;
  endDate?: string | null;
  ref: Record<string, string>;
}

export interface Candle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface VenueListResult {
  rows: MarketRow[];
  errors: Partial<Record<TerminalVenue, string>>;
  fetchedAt: string;
}

const GECKO = "https://api.geckoterminal.com/api/v2";
const GAMMA = "https://gamma-api.polymarket.com";
const CLOB = "https://clob.polymarket.com";
const KALSHI = [
  "https://api.elections.kalshi.com/trade-api/v2",
  "https://trading-api.kalshi.com/trade-api/v2",
];

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function parseJsonArray(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  if (typeof v === "string") {
    try {
      const parsed = JSON.parse(v) as unknown;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

/** Kalshi returns cents (int) on older fields and dollar strings on `*_dollars` fields. */
function kalshiPrice(m: Record<string, unknown>, base: string): number | null {
  const dollars = num(m[`${base}_dollars`]);
  if (dollars !== null) return dollars;
  const cents = num(m[base]);
  return cents === null ? null : cents / 100;
}

const MAX_CACHE_ENTRIES = 200;
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;

export class MarketDataClient {
  private readonly cache = new Map<string, { at: number; value: unknown }>();

  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly ttlMs = 45_000,
  ) {}

  private async cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const now = Date.now();
    const hit = this.cache.get(key);
    if (hit && now - hit.at < this.ttlMs) return hit.value as T;
    const value = await load();
    this.cache.set(key, { at: Date.now(), value });
    if (this.cache.size > MAX_CACHE_ENTRIES) {
      for (const [k, v] of this.cache) {
        if (Date.now() - v.at >= this.ttlMs) this.cache.delete(k);
      }
      while (this.cache.size > MAX_CACHE_ENTRIES) {
        const oldest = this.cache.keys().next().value;
        if (oldest === undefined) break;
        this.cache.delete(oldest);
      }
    }
    return value;
  }

  private async getJson(url: string, timeoutMs = 8_000): Promise<unknown> {
    const res = await this.fetchImpl(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`${new URL(url).host} responded ${res.status}`);
    const contentLen = res.headers.get("content-length");
    if (contentLen && Number(contentLen) > MAX_RESPONSE_BYTES) {
      throw new Error(`Market data payload too large (${contentLen} bytes)`);
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength > MAX_RESPONSE_BYTES) {
      throw new Error(`Market data payload exceeded ${MAX_RESPONSE_BYTES} byte limit`);
    }
    return JSON.parse(new TextDecoder().decode(buf));
  }

  async listMarkets(venue: TerminalVenue | "all" = "all", limit = 16): Promise<VenueListResult> {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(Number.isFinite(limit) ? limit : 16)));
    const venues: TerminalVenue[] = venue === "all" ? ["base", "polymarket", "kalshi"] : [venue];
    const errors: VenueListResult["errors"] = {};
    const results = await Promise.all(
      venues.map(async (v) => {
        try {
          if (v === "base") return await this.cached(`list:base:${safeLimit}`, () => this.listBase(safeLimit));
          if (v === "polymarket") return await this.cached(`list:poly:${safeLimit}`, () => this.listPolymarket(safeLimit));
          return await this.cached(`list:kalshi:${safeLimit}`, () => this.listKalshi(safeLimit));
        } catch (err) {
          errors[v] = err instanceof Error ? err.message : String(err);
          return [] as MarketRow[];
        }
      }),
    );
    return { rows: results.flat(), errors, fetchedAt: new Date().toISOString() };
  }

  /** Finds a row in the cached lists (used to fill practice orders at the current price). */
  async findMarket(venue: TerminalVenue, id: string): Promise<MarketRow | null> {
    const list = await this.listMarkets(venue, 24);
    return list.rows.find((r) => r.id === id) ?? null;
  }

  async history(venue: TerminalVenue, ref: Record<string, string>, range: ChartRange = "1W"): Promise<Candle[]> {
    const key = `hist:${venue}:${JSON.stringify(ref)}:${range}`;
    return this.cached(key, async () => {
      if (venue === "base") return this.baseHistory(ref, range);
      if (venue === "polymarket") return this.polymarketHistory(ref, range);
      return this.kalshiHistory(ref, range);
    });
  }

  // ---------------- Base (GeckoTerminal) ----------------
  private async listBase(limit: number): Promise<MarketRow[]> {
    const body = (await this.getJson(`${GECKO}/networks/base/trending_pools?page=1`)) as { data?: Array<Record<string, unknown>> };
    return (body.data ?? []).slice(0, limit).map((pool) => {
      const a = (pool.attributes ?? {}) as Record<string, unknown>;
      const rel = (pool.relationships ?? {}) as Record<string, { data?: { id?: string } }>;
      const tokenId = String(rel.base_token?.data?.id ?? "");
      const tokenAddress = tokenId.startsWith("base_") ? tokenId.slice(5) : tokenId;
      const name = String(a.name ?? "Pool");
      const symbol = name.split("/")[0]!.trim() || name;
      const change = (a.price_change_percentage ?? {}) as Record<string, unknown>;
      const vol = (a.volume_usd ?? {}) as Record<string, unknown>;
      const poolAddress = String(a.address ?? "");
      return {
        venue: "base" as const,
        id: poolAddress,
        kind: "token" as const,
        title: name,
        symbol,
        price: num(a.base_token_price_usd) ?? 0,
        change24h: num(change.h24),
        volume24hUsd: num(vol.h24),
        liquidityUsd: num(a.reserve_in_usd),
        url: poolAddress ? `https://www.geckoterminal.com/base/pools/${encodeURIComponent(poolAddress)}` : undefined,
        endDate: typeof a.pool_created_at === "string" ? a.pool_created_at : null,
        ref: { poolAddress, tokenAddress },
      };
    });
  }

  private async baseHistory(ref: Record<string, string>, range: ChartRange): Promise<Candle[]> {
    const pool = ref.poolAddress;
    if (!pool) throw new Error("poolAddress is required for Base history.");
    const spec = range === "1D" ? { tf: "minute", agg: 15, limit: 96 } : range === "1W" ? { tf: "hour", agg: 1, limit: 168 } : { tf: "hour", agg: 4, limit: 180 };
    const body = (await this.getJson(
      `${GECKO}/networks/base/pools/${encodeURIComponent(pool)}/ohlcv/${spec.tf}?aggregate=${spec.agg}&limit=${spec.limit}&currency=usd`,
    )) as { data?: { attributes?: { ohlcv_list?: number[][] } } };
    const list = Array.isArray(body.data?.attributes?.ohlcv_list) ? body.data.attributes.ohlcv_list : [];
    return list
      .filter((r): r is number[] => Array.isArray(r) && r.length >= 5)
      .map((r) => ({
        t: (num(r[0]) ?? 0) * 1000,
        o: num(r[1]) ?? 0,
        h: num(r[2]) ?? 0,
        l: num(r[3]) ?? 0,
        c: num(r[4]) ?? 0,
        v: num(r[5]) ?? 0,
      }))
      .filter((c) => c.t > 0)
      .sort((a, b) => a.t - b.t);
  }

  // ---------------- Polymarket ----------------
  private async listPolymarket(limit: number): Promise<MarketRow[]> {
    const body = (await this.getJson(
      `${GAMMA}/markets?active=true&closed=false&order=volume24hr&ascending=false&limit=${limit}`,
    )) as Array<Record<string, unknown>>;
    return (Array.isArray(body) ? body : []).map((m) => {
      const prices = parseJsonArray(m.outcomePrices).map((p) => num(p) ?? 0);
      const tokens = parseJsonArray(m.clobTokenIds).map(String);
      const yes = prices[0] ?? num(m.lastTradePrice) ?? 0;
      const slug = String(m.slug ?? "");
      return {
        venue: "polymarket" as const,
        id: String(m.id ?? slug),
        kind: "prediction" as const,
        title: String(m.question ?? slug),
        symbol: "YES",
        price: yes,
        change24h: num(m.oneDayPriceChange),
        volume24hUsd: num(m.volume24hr),
        liquidityUsd: num(m.liquidityNum ?? m.liquidity),
        url: slug ? `https://polymarket.com/market/${encodeURIComponent(slug)}` : undefined,
        endDate: typeof m.endDate === "string" ? m.endDate : null,
        ref: { clobTokenId: tokens[0] ?? "", slug },
      };
    });
  }

  private async polymarketHistory(ref: Record<string, string>, range: ChartRange): Promise<Candle[]> {
    const token = ref.clobTokenId;
    if (!token) throw new Error("clobTokenId is required for Polymarket history.");
    const spec = range === "1D" ? { interval: "1d", fidelity: 15 } : range === "1W" ? { interval: "1w", fidelity: 60 } : { interval: "1m", fidelity: 240 };
    const body = (await this.getJson(
      `${CLOB}/prices-history?market=${encodeURIComponent(token)}&interval=${spec.interval}&fidelity=${spec.fidelity}`,
    )) as { history?: Array<{ t: number; p: number }> };
    const hist = Array.isArray(body.history) ? body.history : [];
    return hist
      .filter((pt): pt is { t: number; p: number } => Boolean(pt && typeof pt === "object" && Number.isFinite(pt.t) && Number.isFinite(pt.p)))
      .map((pt) => ({ t: pt.t * 1000, o: pt.p, h: pt.p, l: pt.p, c: pt.p, v: 0 }));
  }

  // ---------------- Kalshi ----------------
  private async kalshiGet(path: string): Promise<unknown> {
    let lastErr: unknown = null;
    for (const base of KALSHI) {
      try {
        return await this.getJson(`${base}${path}`, 6_000);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error("Kalshi API unreachable");
  }

  private async listKalshi(limit: number): Promise<MarketRow[]> {
    const body = (await this.kalshiGet(`/events?status=open&with_nested_markets=true&limit=${Math.min(60, limit * 3)}`)) as {
      events?: Array<Record<string, unknown>>;
    };
    const rows: MarketRow[] = [];
    for (const ev of body.events ?? []) {
      const markets = Array.isArray(ev.markets) ? (ev.markets as Array<Record<string, unknown>>) : [];
      const m = markets.find((x) => !Array.isArray(x.mve_selected_legs)) ?? markets[0];
      if (!m) continue;
      const ticker = String(m.ticker ?? "");
      if (!ticker) continue;
      const last = kalshiPrice(m, "last_price") ?? kalshiPrice(m, "yes_bid") ?? 0;
      const prev = kalshiPrice(m, "previous_price");
      const series = String(ev.series_ticker ?? "");
      rows.push({
        venue: "kalshi",
        id: ticker,
        kind: "prediction",
        title: String(m.title ?? ev.title ?? ticker),
        symbol: "YES",
        price: last,
        change24h: prev !== null && prev > 0 ? last - prev : null,
        volume24hUsd: num(m.volume_24h),
        liquidityUsd: num(m.liquidity_dollars) ?? (num(m.liquidity) !== null ? num(m.liquidity)! / 100 : null),
        url: `https://kalshi.com/markets/${encodeURIComponent((series || ticker).toLowerCase())}`,
        endDate: typeof m.close_time === "string" ? m.close_time : null,
        ref: { ticker, seriesTicker: series },
      });
      if (rows.length >= limit) break;
    }
    return rows;
  }

  private async kalshiHistory(ref: Record<string, string>, range: ChartRange): Promise<Candle[]> {
    const { ticker, seriesTicker } = ref;
    if (!ticker || !seriesTicker) throw new Error("ticker and seriesTicker are required for Kalshi history.");
    const end = Math.floor(Date.now() / 1000);
    const spec = range === "1D" ? { span: 86_400, period: 60 } : range === "1W" ? { span: 7 * 86_400, period: 60 } : { span: 30 * 86_400, period: 1_440 };
    const body = (await this.kalshiGet(
      `/series/${encodeURIComponent(seriesTicker)}/markets/${encodeURIComponent(ticker)}/candlesticks?start_ts=${end - spec.span}&end_ts=${end}&period_interval=${spec.period}`,
    )) as { candlesticks?: Array<Record<string, unknown>> };
    const out: Candle[] = [];
    for (const c of body.candlesticks ?? []) {
      const price = (c.price ?? {}) as Record<string, unknown>;
      const bid = (c.yes_bid ?? {}) as Record<string, unknown>;
      const pick = (k: string) => kalshiPrice(price, k) ?? kalshiPrice(bid, k);
      const close = pick("close");
      if (close === null) continue;
      out.push({
        t: (num(c.end_period_ts) ?? 0) * 1000,
        o: pick("open") ?? close,
        h: pick("high") ?? close,
        l: pick("low") ?? close,
        c: close,
        v: num(c.volume) ?? 0,
      });
    }
    return out;
  }
}
