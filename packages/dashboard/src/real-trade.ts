import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { PolicyGuard, type EconomicConfig, type EconomicLedger } from "@tereno/nami-economics";
import { BASE_UNISWAP_V3_ROUTER, BASE_USDC_ADDRESS, encodeBaseSwapCalldata, encodeExactApproveCalldata, encodePermit2Approve, encodeRoutedSwap, MAX_ROUND_TRIP_LOSS_PCT, PERMIT2, UNIVERSAL_ROUTER, type MarketAuditReport, type RoutedQuote, type TokenPool } from "@tereno/nami-markets";
import { createPublicClient, getAddress, http, isAddress, parseAbi, type Address, type Hex } from "viem";
import { base } from "viem/chains";
import { RULES, type MissionPosition } from "./mission.js";

/**
 * Real-money swaps on Base. NAMI holds no trading key: this module prepares exact calldata
 * (exact approval, minimum output, deadline) and the owner's own wallet signs and sends it.
 * A trade enters the book only from its on-chain receipt, never from what the browser says.
 */

export const TX_WINDOW_MS = 10 * 60_000;
const MAX_IMPACT_BPS = 300;
const SLIPPAGE_BPS = 200;
/** New tokens move faster than the ones with a direct USDC pool. */
const ROUTED_SLIPPAGE_BPS = 300n;
const POOL_FEES = new Set([100, 500, 3000, 10000]);
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const ERC20 = parseAbi(["function decimals() view returns (uint8)", "function balanceOf(address) view returns (uint256)"]);

export interface ReceiptLike {
  status: "success" | "reverted";
  from: string;
  to: string | null;
  logs: ReadonlyArray<{ address: string; topics: readonly string[]; data: string }>;
}
export interface ChainReader {
  receipt(tx: Hex): Promise<ReceiptLike | null>;
  decimals(token: Address): Promise<number>;
  balance(token: Address, owner: Address): Promise<bigint>;
}

export function baseChainReader(rpcUrl: string): ChainReader {
  const client = createPublicClient({ chain: base, transport: http(rpcUrl, { timeout: 12_000 }) });
  return {
    async receipt(hash) {
      try {
        return (await client.getTransactionReceipt({ hash })) as unknown as ReceiptLike;
      } catch (err) {
        if (err instanceof Error && err.name === "TransactionReceiptNotFoundError") return null;
        throw err;
      }
    },
    decimals: (token) => client.readContract({ address: token, abi: ERC20, functionName: "decimals" }),
    balance: (token, owner) => client.readContract({ address: token, abi: ERC20, functionName: "balanceOf", args: [owner] }),
  };
}

/** The market itself says no, as opposed to a network that did not answer. */
export class NoFairRoute extends Error {}

export interface SwapQuote {
  /** The direct USDC pool, or the pool the universal router goes through. */
  via: { fee: number } | { pool: TokenPool };
  minOut: bigint;
  expectedOut: bigint;
}

/** Trusts nothing in the quote it can check: router, pool path, amount, recipient, impact and minimum output. */
export function readQuote(plan: Record<string, unknown>, want: { tokenIn: Address; tokenOut: Address; amountIn: bigint; wallet: Address }): SwapQuote {
  const bad = (why: string): never => {
    throw new Error(`The swap quote was refused: ${why}.`);
  };
  const same = (a: unknown, b: string) => typeof a === "string" && a.toLowerCase() === b.toLowerCase();
  const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const route = Array.isArray(plan.route) ? plan.route.map(obj) : [];
  if (plan.protocol !== "uniswap_v3" || Number(plan.chainId) !== 8453 || !same(obj(plan.contracts).router, BASE_UNISWAP_V3_ROUTER)) bad("unexpected exchange");
  if (route.length !== 1 || !same(route[0]!.tokenIn, want.tokenIn) || !same(route[0]!.tokenOut, want.tokenOut)) bad("no direct pool");
  if (String(plan.amountInAtomic) !== want.amountIn.toString() || !same(plan.recipient, want.wallet)) bad("it does not match the request");
  const fee = Number(route[0]!.feeTierPpm);
  if (!POOL_FEES.has(fee)) bad("unknown pool fee");
  const impact = Number(plan.priceImpactBps);
  if (!Number.isFinite(impact) || impact > MAX_IMPACT_BPS) bad("the price would move too much");
  const digits = (v: unknown) => (/^\d{1,78}$/.test(String(v)) ? BigInt(String(v)) : 0n);
  const minOut = digits(plan.minAmountOutAtomic);
  const expectedOut = digits(plan.expectedAmountOutAtomic);
  // One atomic unit of slack: quotes round the minimum down.
  if (minOut <= 0n || expectedOut < minOut || (minOut + 1n) * 10_000n < expectedOut * BigInt(10_000 - SLIPPAGE_BPS)) bad("the minimum output is too low");
  return { via: { fee }, minOut, expectedOut };
}

export interface PreparedTrade {
  id: string;
  side: "buy" | "sell";
  token: Address;
  symbol: string;
  wallet: Address;
  amountIn: bigint;
  decimals: number;
  router: Address;
  positionId?: string;
  meta: { liquidityUsd: number; sellTaxBps: number; why: string };
  expiresAt: number;
}

export interface WalletTx {
  label: string;
  from: Address;
  to: Address;
  data: Hex;
}

export interface RealTradeDeps {
  config: EconomicConfig;
  ledger: EconomicLedger;
  quote(input: { walletAddress: string; tokenIn: string; tokenOut: string; amountIn: string; maxSlippageBps: number }): Promise<Record<string, unknown>>;
  chain: ChainReader;
  /** Finds V2, V3 and V4 pools when there is no direct USDC quote. */
  router: { quote(side: "buy" | "sell", token: string, amountIn: bigint): Promise<RoutedQuote | null> };
  now?(): number;
  /** Prepared trades survive a restart, so a swap already sent can still be booked. */
  file?: string;
}

const KEEP_MS = 24 * 60 * 60_000;

export class RealTrades {
  private readonly prepared = new Map<string, PreparedTrade>();
  constructor(private readonly deps: RealTradeDeps) {
    if (!deps.file || !existsSync(deps.file)) return;
    try {
      for (const p of JSON.parse(readFileSync(deps.file, "utf8")) as Array<PreparedTrade & { amountIn: string }>) this.prepared.set(p.id, { ...p, amountIn: BigInt(p.amountIn) });
    } catch {
      // an unreadable file only means older swaps must be checked in the wallet
    }
  }

  private save(): void {
    if (!this.deps.file) return;
    const tmp = `${this.deps.file}.tmp`;
    writeFileSync(tmp, JSON.stringify([...this.prepared.values()].map((p) => ({ ...p, amountIn: p.amountIn.toString() }))), { mode: 0o600 });
    renameSync(tmp, this.deps.file);
  }

  /** Call once the trade is booked (or known to have failed). */
  forget(id: string): void {
    this.prepared.delete(id);
    this.save();
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  private pack(t: Omit<PreparedTrade, "id" | "expiresAt" | "router">, q: SwapQuote): { plan: PreparedTrade; txs: WalletTx[]; expectedOut: string; minOut: string } {
    const now = this.now();
    for (const [k, v] of this.prepared) if (v.expiresAt < now - KEEP_MS) this.prepared.delete(k);
    const plan: PreparedTrade = { ...t, router: "fee" in q.via ? BASE_UNISWAP_V3_ROUTER : UNIVERSAL_ROUTER, id: randomUUID(), expiresAt: now + TX_WINDOW_MS };
    this.prepared.set(plan.id, plan);
    this.save();
    const tokenIn = t.side === "buy" ? BASE_USDC_ADDRESS : t.token;
    const tokenOut = t.side === "buy" ? t.token : BASE_USDC_ADDRESS;
    const deadline = BigInt(Math.floor(plan.expiresAt / 1000));
    const label = t.side === "buy" ? "Buy" : "Sell";
    const { via } = q;
    const steps: Array<Omit<WalletTx, "from">> =
      "fee" in via
        ? [
            { label: "Allow this exact amount", to: tokenIn, data: encodeExactApproveCalldata(BASE_UNISWAP_V3_ROUTER, t.amountIn) },
            { label, to: BASE_UNISWAP_V3_ROUTER, data: encodeBaseSwapCalldata({ tokenIn, tokenOut, fee: via.fee, recipient: t.wallet, amountInUnits: t.amountIn, amountOutMinimumUnits: q.minOut, deadlineUnixSec: deadline }) },
          ]
        : [
            { label: "Allow this exact amount", to: tokenIn, data: encodeExactApproveCalldata(PERMIT2, t.amountIn) },
            { label: "Let Uniswap use it for 10 minutes", to: PERMIT2, data: encodePermit2Approve(tokenIn, t.amountIn, deadline) },
            { label, to: UNIVERSAL_ROUTER, data: encodeRoutedSwap({ side: t.side, token: t.token, pool: via.pool, wallet: t.wallet, amountIn: t.amountIn, minOut: q.minOut, deadline }) },
          ];
    return { plan, expectedOut: q.expectedOut.toString(), minOut: q.minOut.toString(), txs: steps.map((x) => ({ ...x, from: t.wallet })) };
  }

  /** Tereno's direct quote first; then every Uniswap pool the token has. */
  private async route(side: "buy" | "sell", token: Address, wallet: Address, amountIn: bigint, sellTaxBps: number): Promise<SwapQuote> {
    const [tokenIn, tokenOut] = side === "buy" ? [BASE_USDC_ADDRESS, token] : [token, BASE_USDC_ADDRESS];
    try {
      return readQuote(await this.deps.quote({ walletAddress: wallet, tokenIn, tokenOut, amountIn: amountIn.toString(), maxSlippageBps: SLIPPAGE_BPS }), { tokenIn, tokenOut, amountIn, wallet });
    } catch {
      // no direct pool, or one too thin: look wider
    }
    const r = await this.deps.router.quote(side, token, amountIn);
    if (!r) throw new NoFairRoute("No Uniswap pool can trade this token right now.");
    const keep = BigInt(10_000 - Math.min(9_000, Math.max(0, Math.ceil(sellTaxBps))));
    if (side === "buy") {
      const back = await this.deps.router.quote("sell", token, (r.expectedOut * keep) / 10_000n);
      if (!back || back.expectedOut * 100n < amountIn * BigInt(100 - MAX_ROUND_TRIP_LOSS_PCT)) throw new NoFairRoute("Buying this and selling it straight back would lose more than 10%, so she will not enter.");
    }
    const expectedOut = side === "sell" ? (r.expectedOut * keep) / 10_000n : r.expectedOut;
    const minOut = (expectedOut * (10_000n - ROUTED_SLIPPAGE_BPS)) / 10_000n;
    if (minOut <= 0n) throw new Error("This amount is too small to trade.");
    return { via: { pool: r.pool }, expectedOut, minOut };
  }

  /** Free: can this token be bought, and sold back, right now? Asked before suggesting it or paying for a check. Throws when Base does not answer. */
  async hasRoute(address: string, wallet: string, amountUsd: number, sellTaxBps = 0): Promise<boolean> {
    try {
      await this.route("buy", getAddress(address), getAddress(wallet), BigInt(Math.round(amountUsd * 1_000_000)), sellTaxBps);
      return true;
    } catch (err) {
      if (err instanceof NoFairRoute) return false;
      throw err;
    }
  }

  /** Fail-closed: needs a fresh Tereno "allow" for this exact token, whatever the free radar said earlier. */
  async prepareBuy(i: { address: string; symbol: string; wallet: string; amountUsd: number; report: MarketAuditReport; liquidityUsd: number; sellTaxBps: number; why: string }) {
    if (!isAddress(i.address) || !isAddress(i.wallet)) throw new Error("Invalid address.");
    const token = getAddress(i.address);
    const wallet = getAddress(i.wallet);
    if (token.toLowerCase() === BASE_USDC_ADDRESS.toLowerCase()) throw new Error("Pick a token other than USDC.");
    const r = i.report;
    const answered = r.checks.length > 0 && r.checks.every((c) => c.outcome.ok && c.outcome.envelope?.verdict === "allow");
    const fresh = r.checks.every((c) => {
      const at = c.outcome.envelope?.observedAt;
      return !at || this.now() - Date.parse(at) <= TX_WINDOW_MS;
    });
    const bound = r.venue === "base" && r.subject?.toLowerCase() === token.toLowerCase();
    const policy = new PolicyGuard(
      { ...this.deps.config, executionEnabled: true, dryRun: false, maxExecutionNotionalUsd: Math.min(this.deps.config.maxExecutionNotionalUsd, RULES.maxRealTradeUsd) },
      this.deps.ledger,
    ).evaluate({
      kind: "financial_execution",
      venue: "base",
      action: "uniswap_swap",
      subject: token,
      notionalUsd: i.amountUsd,
      terenoVerdict: answered && fresh && bound ? r.overallVerdict : "block",
      terenoReceiptId: r.receiptUrls[0],
      geoEligible: true,
      humanApproved: true,
      origin: "local_ui",
      turnId: `real-${randomUUID()}`,
      recursionDepth: 0,
    });
    if (!policy.allowed) throw new Error(policy.reasonCode === "VERDICT_NOT_ALLOW" ? "The fresh check did not clear this token, so nothing was prepared." : policy.reason);
    const amountIn = BigInt(Math.round(i.amountUsd * 1_000_000));
    if ((await this.deps.chain.balance(BASE_USDC_ADDRESS, wallet)) < amountIn) throw new Error(`This wallet holds less than $${i.amountUsd.toFixed(2)} in USDC on Base.`);
    const q = await this.route("buy", token, wallet, amountIn, i.sellTaxBps);
    return this.pack({ side: "buy", token, symbol: i.symbol, wallet, amountIn, decimals: await this.deps.chain.decimals(token), meta: { liquidityUsd: i.liquidityUsd, sellTaxBps: i.sellTaxBps, why: i.why } }, q);
  }

  /** Leaving a trade is never blocked by a check, the daily stop or the kill switch. */
  async prepareSell(p: MissionPosition, walletRaw: string) {
    const wallet = getAddress(walletRaw);
    const token = getAddress(p.ref);
    const [held, decimals] = await Promise.all([this.deps.chain.balance(token, wallet), this.deps.chain.decimals(token)]);
    const booked = BigInt(Math.floor(p.qty * 10 ** Math.min(decimals, 9))) * 10n ** BigInt(Math.max(0, decimals - 9));
    // Float rounding may sit a hair above the balance; sell what is there, never more than was bought.
    const amountIn = held < booked ? held : booked;
    if (amountIn <= 0n) throw new Error("This wallet no longer holds that token.");
    const q = await this.route("sell", token, wallet, amountIn, p.sellTaxBps);
    return this.pack({ side: "sell", token, symbol: p.symbol, wallet, amountIn, decimals, positionId: p.id, meta: { liquidityUsd: 0, sellTaxBps: 0, why: "" } }, q);
  }

  /** Reads what really moved. Null while the transaction is not mined yet. */
  async settle(planId: string, tx: string): Promise<{ plan: PreparedTrade; usd: number; qty: number } | null> {
    const plan = this.prepared.get(planId);
    if (!plan) throw new Error("This trade was prepared too long ago. Check your wallet's history before trying again.");
    if (!/^0x[0-9a-fA-F]{64}$/.test(tx)) throw new Error("Invalid transaction.");
    const r = await this.deps.chain.receipt(tx as Hex);
    if (!r) return null;
    if (r.from.toLowerCase() !== plan.wallet.toLowerCase() || r.to?.toLowerCase() !== (plan.router ?? BASE_UNISWAP_V3_ROUTER).toLowerCase()) throw new Error("That transaction is not this trade.");
    if (r.status !== "success") {
      this.forget(planId);
      throw new Error("The swap failed on Base. Nothing was traded; only the network fee was spent.");
    }
    const me = plan.wallet.toLowerCase().slice(2).padStart(64, "0");
    const moved = (token: string, topic: 1 | 2) =>
      r.logs
        .filter((l) => l.address.toLowerCase() === token.toLowerCase() && l.topics[0] === TRANSFER && l.topics[topic]?.toLowerCase().slice(2) === me)
        .reduce((s, l) => s + BigInt(l.data), 0n);
    const buy = plan.side === "buy";
    const usdc = moved(BASE_USDC_ADDRESS, buy ? 1 : 2);
    const token = moved(plan.token, buy ? 2 : 1);
    if (usdc <= 0n || token <= 0n) throw new Error("That transaction did not trade this token.");
    return { plan, usd: Number(usdc) / 1e6, qty: Number(token) / 10 ** plan.decimals };
  }
}
