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

import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";

export type TerminalVenue = "base" | "polymarket" | "kalshi" | "predictasiax";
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
  category?: string;
  isAsiaFocused?: boolean;
  attribution?: string;
  ref: Record<string, string>;
}

export interface PaxOrderBookSummary {
  marketId: string;
  bids: Array<{ price: string; size: string }>;
  asks: Array<{ price: string; size: string }>;
  bestBid: string | null;
  bestAsk: string | null;
  spread: string | null;
  attribution: "Market data via PredictAsiaX";
}

export interface PaxResolutionSummary {
  marketId: string;
  status: string;
  pendingOutcome: string | null;
  settledOutcome: string | null;
  settlementTime: string | null;
  rulesText: string | null;
  resolutionSource: string | null;
  attribution: "Market data via PredictAsiaX";
}

/** A resolved PredictAsiaX market as it looked while still open: served for Replay without its outcome. */
export interface PaxReplayCandidate {
  marketId: string;
  title: string;
  question: string;
  category: string;
  isAsiaFocused: boolean;
  /** UTC day of the export the price comes from (the market was open then). */
  snapshotDay: string;
  /** YES probability on snapshotDay. */
  yesPrice: number;
  closesAt: string | null;
}

const REPLAY_POOL_TTL_MS = 6 * 60 * 60 * 1000;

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
const PAX_API = "https://api.predictasiax.com";
const PAX_ASIA_RE =
  /\b(?:asia|asian|japan|japanese|tokyo|nikkei|boj|jgb|topix|yen|jpy|usdjpy|china|chinese|beijing|shanghai|pboc|yuan|rmb|cny|politburo|xi jinping|hong kong|hsi|hang seng|taiwan|taipei|tsmc|korea|korean|seoul|kospi|won|krw|k-?pop|singapore|mas|sgd|india|indian|mumbai|nifty|sensex|rbi|rupee|inr|modi|indonesia|jakarta|vietnam|thailand|bangkok|philippines|malaysia|asean|apac|australia|rba|samsung|sony|nintendo|alibaba|tencent|byd|softbank|huawei|grab|sea limited)\b/i;

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}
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
  private replayPool: { at: number; rows: PaxReplayCandidate[] } | null = null;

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
    const venues: TerminalVenue[] = venue === "all" ? ["base", "predictasiax", "polymarket", "kalshi"] : [venue];
    const errors: VenueListResult["errors"] = {};
    const results = await Promise.all(
      venues.map(async (v) => {
        try {
          if (v === "base") return await this.cached(`list:base:${safeLimit}`, () => this.listBase(safeLimit));
          if (v === "predictasiax") return await this.cached(`list:pax:${safeLimit}`, () => this.listPredictAsiaX(safeLimit));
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
      if (venue === "predictasiax") return this.paxHistory(ref, range);
      if (venue === "polymarket") return this.polymarketHistory(ref, range);
      return this.kalshiHistory(ref, range);
    });
  }

  async paxOrderBook(marketId: string): Promise<PaxOrderBookSummary> {
    return this.cached(`pax:ob:${marketId}`, async () => {
      const body = (await this.getJson(`${PAX_API}/v1/markets/${encodeURIComponent(marketId)}/orderbook`)) as Record<string, unknown>;
      const root = (body.data && typeof body.data === "object" ? body.data : body) as Record<string, unknown>;
      const mapLvl = (x: unknown) => {
        const r = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
        const p = r.price !== undefined ? String(r.price) : "";
        const s = r.size !== undefined ? String(r.size) : "";
        return p && s ? { price: p, size: s } : null;
      };
      const bids = (Array.isArray(root.bids) ? root.bids : []).map(mapLvl).filter((x): x is { price: string; size: string } => x !== null).slice(0, 12);
      const asks = (Array.isArray(root.asks) ? root.asks : []).map(mapLvl).filter((x): x is { price: string; size: string } => x !== null).slice(0, 12);
      const bestBid = bids[0]?.price ?? null;
      const bestAsk = asks[0]?.price ?? null;
      const spread = bestBid && bestAsk && Number(bestAsk) >= Number(bestBid)
        ? (Number(bestAsk) - Number(bestBid)).toFixed(4).replace(/0+$/, "")
        : null;
      return {
        marketId,
        bids,
        asks,
        bestBid,
        bestAsk,
        spread,
        attribution: "Market data via PredictAsiaX" as const,
      };
    });
  }

  async paxResolution(marketId: string): Promise<PaxResolutionSummary> {
    return this.cached(`pax:res:${marketId}`, async () => {
      const body = (await this.getJson(`${PAX_API}/v1/markets/${encodeURIComponent(marketId)}/resolution`)) as { data?: Record<string, unknown> };
      const d = body.data ?? {};
      return {
        marketId,
        status: String(d.status ?? "open"),
        pendingOutcome: d.pending_outcome ? String(d.pending_outcome) : null,
        settledOutcome: d.settled_outcome ? String(d.settled_outcome) : null,
        settlementTime:
          typeof d.settlement_time === "string"
            ? d.settlement_time
            : typeof d.settled_at_ms === "number"
              ? new Date(d.settled_at_ms).toISOString()
              : null,
        rulesText: typeof d.rules_text === "string" ? d.rules_text : null,
        resolutionSource: typeof d.resolution_source === "string" ? d.resolution_source : null,
        attribution: "Market data via PredictAsiaX" as const,
      };
    });
  }

  async paxCategories(): Promise<Array<{ category: string; marketCount: number; volumeUsdt: string }>> {
    return this.cached("pax:categories", async () => {
      const body = (await this.getJson(`${PAX_API}/v1/markets/categories`)) as { data?: { categories?: Array<Record<string, unknown>> } };
      const list = Array.isArray(body.data?.categories) ? body.data!.categories : [];
      return list.map((c) => ({
        category: String(c.category ?? "General"),
        marketCount: num(c.n_markets) ?? 0,
        volumeUsdt: String(c.volume_usdt ?? "0"),
      }));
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

  // ---------------- PredictAsiaX (PAX) ----------------
  /** Rows of one daily markets export (sha256-checked when the manifest gives one). */
  private async paxExportFile(file: { path: string; sha256?: string }): Promise<Array<Record<string, string>>> {
    const res = await this.fetchImpl(`${PAX_API}/v1/data/exports/${file.path}`, {
      headers: { accept: "*/*" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return [];
    const gzBuf = Buffer.from(await res.arrayBuffer());
    if (gzBuf.byteLength > MAX_RESPONSE_BYTES) return [];
    if (file.sha256) {
      const digest = createHash("sha256").update(gzBuf).digest("hex");
      if (digest.toLowerCase() !== file.sha256.toLowerCase()) return [];
    }
    const lines = gunzipSync(gzBuf).toString("utf8").split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return [];
    const cols = parseCsvLine(lines[0]!);
    return lines.slice(1).map((line) => {
      const vals = parseCsvLine(line);
      const row: Record<string, string> = {};
      cols.forEach((c, i) => (row[c] = (vals[i] ?? "").trim()));
      return row;
    });
  }

  /**
   * Replay pool: markets settled in the newest export, priced from an export a few days
   * earlier when they were still open and not yet decided (YES between 6¢ and 94¢).
   * The outcome is not part of this list; read it with paxResolution after the seal.
   */
  async paxReplayPool(): Promise<PaxReplayCandidate[]> {
    if (this.replayPool && Date.now() - this.replayPool.at < REPLAY_POOL_TTL_MS) return this.replayPool.rows;
    const manifest = (await this.getJson(`${PAX_API}/v1/data/exports`, 8_000)) as {
      files?: Array<{ kind?: string; path?: string; sha256?: string }>;
    };
    const files = (manifest.files ?? [])
      .filter((f): f is { kind: string; path: string; sha256?: string } => f.kind === "markets" && typeof f.path === "string" && f.path.endsWith(".csv.gz"))
      .sort((a, b) => b.path.localeCompare(a.path));
    if (files.length < 3) return [];
    const latest = await this.paxExportFile(files[0]!);
    const settled = latest.filter((r) => r.status === "settled" && r.market_id);
    if (!settled.length) return [];
    const pending = new Map(settled.map((r) => [r.market_id!, r]));
    const rows: PaxReplayCandidate[] = [];
    // Day -2, -4 and -7: newest first, so the price is as recent as it can be while undecided.
    for (const idx of [2, 4, 7]) {
      const file = files[idx];
      if (!file || !pending.size) continue;
      const day = (file.path.match(/(\d{4}-\d{2}-\d{2})/) ?? [])[1] ?? "";
      for (const old of await this.paxExportFile(file)) {
        const id = old.market_id ?? "";
        const now = pending.get(id);
        if (!now || old.status !== "open") continue;
        const yes = num(old.yes_price);
        if (yes === null || yes < 0.06 || yes > 0.94) continue;
        const title = now.title || old.title || id;
        const category = now.category || old.category || "General";
        rows.push({
          marketId: id,
          title,
          question: now.question || old.question || title,
          category,
          isAsiaFocused: PAX_ASIA_RE.test(`${title} ${category}`),
          snapshotDay: day,
          yesPrice: yes,
          closesAt: now.closes_at || old.closes_at || null,
        });
        pending.delete(id);
      }
    }
    this.replayPool = { at: Date.now(), rows };
    return rows;
  }

  private async loadPaxExportRows(): Promise<MarketRow[]> {
    return this.cached("pax:export:markets", async () => {
      const manifest = (await this.getJson(`${PAX_API}/v1/data/exports`, 8_000)) as {
        files?: Array<{ kind?: string; path?: string; sha256?: string }>;
      };
      const latest = (manifest.files ?? []).find((f) => f.kind === "markets" && typeof f.path === "string" && f.path.endsWith(".csv.gz"));
      if (!latest?.path) return [];
      const res = await this.fetchImpl(`${PAX_API}/v1/data/exports/${latest.path}`, {
        headers: { accept: "*/*" },
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) return [];
      const gzBuf = Buffer.from(await res.arrayBuffer());
      if (latest.sha256) {
        const digest = createHash("sha256").update(gzBuf).digest("hex");
        if (digest.toLowerCase() !== latest.sha256.toLowerCase()) return [];
      }
      const csvText = gunzipSync(gzBuf).toString("utf8");
      const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) return [];
      const cols = parseCsvLine(lines[0]!);
      const idx = (k: string) => cols.indexOf(k);
      const out: MarketRow[] = [];
      for (let i = 1; i < lines.length; i += 1) {
        const vals = parseCsvLine(lines[i]!);
        if ((vals[idx("status")] || "").trim().toLowerCase() !== "open") continue;
        const id = (vals[idx("market_id")] || "").trim();
        if (!id) continue;
        const title = (vals[idx("title")] || id).trim();
        const category = (vals[idx("category")] || "General").trim();
        const yes = num(vals[idx("yes_price")]) ?? 0.5;
        const vol = num(vals[idx("volume_usd")]);
        const oi = num(vals[idx("open_interest_usd")]);
        out.push({
          venue: "predictasiax",
          id,
          kind: "prediction",
          title,
          symbol: "YES",
          price: yes,
          change24h: null,
          volume24hUsd: vol,
          liquidityUsd: oi,
          url: `https://predictasiax.com/markets/${encodeURIComponent(id)}`,
          endDate: vals[idx("closes_at")] || null,
          category,
          isAsiaFocused: PAX_ASIA_RE.test(`${title} ${category}`),
          attribution: "Market data via PredictAsiaX",
          ref: { marketId: id },
        });
      }
      return out;
    });
  }

  private async listPredictAsiaX(limit: number): Promise<MarketRow[]> {
    const [eventsBody, exportRows] = await Promise.all([
      this.getJson(`${PAX_API}/v1/events?limit=${Math.min(50, Math.max(20, limit * 2))}`).catch(() => ({ data: { events: [] } })) as Promise<{
        data?: { events?: Array<Record<string, unknown>> };
      }>,
      this.loadPaxExportRows().catch(() => [] as MarketRow[]),
    ]);

    const events = Array.isArray(eventsBody.data?.events) ? eventsBody.data!.events : [];
    const seen = new Set<string>();
    const rows: MarketRow[] = [];
    for (const ev of events) {
      const evCat = String(ev.category ?? "General");
      const evDate = typeof ev.event_date === "string" ? ev.event_date : null;
      const evId = String(ev.id ?? "");
      const top = Array.isArray(ev.top_markets) ? (ev.top_markets as Array<Record<string, unknown>>) : [];
      for (const m of top) {
        const id = String(m.id ?? "");
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const title = String(m.title ?? ev.title ?? id);
        const yes = num(m.yes_price) ?? 0.5;
        const vol = num(m.volume);
        rows.push({
          venue: "predictasiax",
          id,
          kind: "prediction",
          title,
          symbol: "YES",
          price: yes,
          change24h: null,
          volume24hUsd: vol,
          liquidityUsd: null,
          url: `https://predictasiax.com/markets/${encodeURIComponent(id)}`,
          endDate: evDate,
          category: evCat,
          isAsiaFocused: PAX_ASIA_RE.test(`${title} ${evCat} ${String(ev.subtitle ?? "")}`),
          attribution: "Market data via PredictAsiaX",
          ref: { marketId: id, eventId: evId },
        });
      }
    }
    for (const r of exportRows) {
      if (!seen.has(r.id)) {
        seen.add(r.id);
        rows.push(r);
      }
    }
    // Balance featured Asia-focused markets alongside top-volume global PAX markets
    const asia = rows.filter((r) => r.isAsiaFocused).sort((a, b) => (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0));
    const global = rows.filter((r) => !r.isAsiaFocused).sort((a, b) => (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0));
    const asiaQuota = Math.min(asia.length, Math.max(8, Math.ceil(limit * 0.6)));
    const combined = [...asia.slice(0, asiaQuota), ...global.slice(0, Math.max(0, limit - asiaQuota))];
    return combined.slice(0, limit);
  }

  private async paxHistory(ref: Record<string, string>, range: ChartRange): Promise<Candle[]> {
    const marketId = ref.marketId || ref.id;
    if (!marketId) throw new Error("marketId is required for PredictAsiaX history.");
    const paxRange = range === "1D" ? "1d" : range === "1W" ? "1w" : "1m";
    try {
      const body = (await this.getJson(
        `${PAX_API}/v1/data/history?market_id=${encodeURIComponent(marketId)}&range=${paxRange}`,
      )) as { data?: { points?: Array<Record<string, unknown>> } };
      const pts = Array.isArray(body.data?.points) ? body.data!.points : [];
      const mapped = pts
        .map((pt) => {
          const t = num(pt.ts_ms);
          const yes = num(pt.yes);
          if (t === null || yes === null) return null;
          return { t, o: yes, h: yes, l: yes, c: yes, v: 0 };
        })
        .filter((c): c is Candle => c !== null);
      if (mapped.length > 0) return mapped;
    } catch {
      // Fallback to candles endpoint
    }
    const interval = range === "1D" ? "1h" : range === "1W" ? "4h" : "1d";
    const cBody = (await this.getJson(
      `${PAX_API}/v1/markets/${encodeURIComponent(marketId)}/candles?interval=${interval}&limit=48`,
    )) as { data?: { candles?: Array<Record<string, unknown>> } };
    const candles = Array.isArray(cBody.data?.candles) ? cBody.data!.candles : [];
    return candles
      .map((c) => {
        const t = num(c.start_ms);
        const close = num(c.close);
        if (t === null || close === null) return null;
        return {
          t,
          o: num(c.open) ?? close,
          h: num(c.high) ?? close,
          l: num(c.low) ?? close,
          c: close,
          v: num(c.volume) ?? 0,
        };
      })
      .filter((c): c is Candle => c !== null);
  }
}
