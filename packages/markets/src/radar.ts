/**
 * Tereno's free Base launches radar plus live pool data, as the mission reads them.
 * Read-only: nothing here spends, signs or needs a key.
 */

export interface LaunchCheck {
  address: string;
  symbol: string;
  observedAt: string;
  verdict: "allow" | "review" | "block" | "unknown";
  canSell: boolean | null;
  sellTaxBps: number | null;
  top10Pct: number | null;
  reasonCodes: string[];
}

export interface RadarSnapshot {
  generatedAt: string;
  windowHours: number;
  observed: number;
  /** Newest first; only launches Tereno actually checked. */
  launches: LaunchCheck[];
}

export interface PoolQuote {
  priceUsd: number;
  /** Null when the source does not report it: unknown, never "enough". */
  liquidityUsd: number | null;
  volume24hUsd: number;
}

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const finite = (v: unknown): number | null => (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

export function parseRadar(raw: unknown, now = new Date()): RadarSnapshot {
  const feed = rec(raw);
  const items = Array.isArray(feed.launches) ? feed.launches : [];
  const seen = new Set<string>();
  const launches: LaunchCheck[] = [];
  for (const item of items.slice(0, 200)) {
    const r = rec(item);
    const c = rec(r.check);
    const address = String(r.address ?? "").toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(address) || !c.verdict || seen.has(address)) continue;
    seen.add(address);
    const observed = Date.parse(String(r.observedAt ?? ""));
    launches.push({
      address,
      symbol: String(c.symbol ?? address.slice(0, 8)).replace(/\s+/g, " ").trim().slice(0, 24) || address.slice(0, 8),
      observedAt: new Date(Number.isFinite(observed) ? observed : now.getTime()).toISOString(),
      verdict: c.verdict === "allow" || c.verdict === "review" || c.verdict === "block" ? c.verdict : "unknown",
      canSell: typeof c.canSell === "boolean" ? c.canSell : null,
      sellTaxBps: finite(c.sellTaxBps),
      top10Pct: finite(c.top10ConcentrationPct),
      reasonCodes: Array.isArray(c.reasonCodes) ? c.reasonCodes.map(String).slice(0, 8) : [],
    });
  }
  launches.sort((a, b) => b.observedAt.localeCompare(a.observedAt));
  return {
    generatedAt: typeof feed.generatedAt === "string" ? feed.generatedAt : now.toISOString(),
    windowHours: finite(feed.windowHours) ?? 24,
    observed: finite(feed.observed) ?? launches.length,
    launches,
  };
}

/** Deepest pool per token from DexScreener's free endpoint (30 addresses a call). */
export async function fetchPoolQuotes(addresses: readonly string[], fetchImpl: typeof fetch = fetch): Promise<Map<string, PoolQuote>> {
  const out = new Map<string, PoolQuote>();
  const list = [...new Set(addresses.map((a) => a.toLowerCase()))].filter((a) => /^0x[0-9a-f]{40}$/.test(a));
  for (let i = 0; i < list.length; i += 30) {
    const res = await fetchImpl(`https://api.dexscreener.com/tokens/v1/base/${list.slice(i, i + 30).join(",")}`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) throw new Error(`Pool data responded ${res.status}`);
    const body = (await res.json()) as unknown;
    for (const p of Array.isArray(body) ? body : []) {
      const pair = rec(p);
      const address = String(rec(pair.baseToken).address ?? "").toLowerCase();
      const priceUsd = finite(pair.priceUsd);
      if (!list.includes(address) || priceUsd === null || priceUsd <= 0) continue;
      const q: PoolQuote = {
        priceUsd,
        liquidityUsd: finite(rec(pair.liquidity).usd),
        volume24hUsd: finite(rec(pair.volume).h24) ?? 0,
      };
      const prev = out.get(address);
      if (!prev || (q.liquidityUsd ?? -1) > (prev.liquidityUsd ?? -1)) out.set(address, q);
    }
  }
  return out;
}

export const GATE = { maxSellTaxBps: 500, maxTop10Pct: 40, minLiquidityUsd: 10_000, minVolumeUsd: 1_000 } as const;

export type GateResult = "stopped" | "held" | "cleared";
export interface GateDecision {
  result: GateResult;
  /** Which gate decided: Tereno's token check, or the pool check that follows it. */
  by: "token" | "pool";
  why: string;
}

const usd = (n: number): string => `$${Math.round(n).toLocaleString("en-US")}`;

/**
 * Two gates, in order. Tereno's check says whether a token can be sold; it does not say
 * whether anyone is left to sell to, so an "allow" still has to show a funded, trading pool.
 * Anything unknown is held, never waved through.
 */
export function gate(c: LaunchCheck, q: PoolQuote | null | undefined): GateDecision {
  const token = (result: GateResult, why: string): GateDecision => ({ result, by: "token", why });
  const pool = (result: GateResult, why: string): GateDecision => ({ result, by: "pool", why });
  // What Tereno saw, not proof that nobody can sell: some of these tokens do trade elsewhere.
  if (c.canSell === false) return token("stopped", "Tereno's test sale failed. It may still sell somewhere else, but she doesn't enter without proof.");
  if (c.sellTaxBps !== null && c.sellTaxBps > GATE.maxSellTaxBps) return token("stopped", `Selling costs ${Math.round(c.sellTaxBps / 100)}% of what you sell.`);
  if (c.top10Pct !== null && c.top10Pct > GATE.maxTop10Pct) return token("stopped", `Ten wallets hold ${c.top10Pct.toFixed(0)}% of it.`);
  if (c.verdict === "block") return token("stopped", "Tereno's check blocked it.");
  if (c.verdict !== "allow" || c.canSell !== true || c.sellTaxBps === null || c.top10Pct === null) return token("held", "The check did not get a full answer. No full answer, no trade.");
  if (!q) return pool("held", "It passed the token check, but no pool data is available yet.");
  if (q.liquidityUsd === null) return pool("held", "It passed the token check, but the pool size is unknown.");
  if (q.liquidityUsd < GATE.minLiquidityUsd) return pool("stopped", q.liquidityUsd < 100 ? "It can be sold, but the pool is empty. There is no one to sell to." : `Only ${usd(q.liquidityUsd)} in the pool. She needs ${usd(GATE.minLiquidityUsd)}.`);
  if (q.volume24hUsd < GATE.minVolumeUsd) return pool("held", "The pool is funded, but almost nobody is trading it.");
  return pool("cleared", `Sells cleanly, with ${usd(q.liquidityUsd)} in the pool.`);
}

export interface TradeQuoter {
  quote(side: "buy" | "sell", token: string, amountIn: bigint): Promise<{ expectedOut: bigint } | null>;
}

/** Buying and selling straight back may lose at most this much. */
export const MAX_ROUND_TRIP_LOSS_PCT = 10;

/**
 * Last word on a cleared token, asked to Base itself: quote a buy, then quote selling it straight back.
 * Pool sizes come from an indexer that can keep showing money hours after it was taken out.
 */
export async function confirmOnBase(d: GateDecision, c: LaunchCheck, amountUsd: number, router: TradeQuoter): Promise<GateDecision> {
  if (d.result !== "cleared") return d;
  try {
    const paid = BigInt(Math.max(1, Math.round(amountUsd * 1_000_000)));
    const buy = await router.quote("buy", c.address, paid);
    const back = buy && (await router.quote("sell", c.address, (buy.expectedOut * BigInt(10_000 - Math.ceil(c.sellTaxBps ?? 0))) / 10_000n));
    if (!back) return { result: "stopped", by: "pool", why: "A test trade on Base found no way out. The pool size shown elsewhere is out of date." };
    const loss = 100 - Number((back.expectedOut * 10_000n) / paid) / 100;
    if (loss > MAX_ROUND_TRIP_LOSS_PCT) return { result: "stopped", by: "pool", why: `Buying it and selling straight back would lose ${Math.round(loss)}%.` };
    return d;
  } catch {
    return { result: "held", by: "pool", why: "It passed both checks, but Base did not confirm a way out yet." };
  }
}
