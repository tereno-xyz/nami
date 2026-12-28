import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { PolicyGuard, type EconomicConfig, type EconomicLedger } from "@tereno/nami-economics";
import { BASE_UNISWAP_V3_ROUTER, BASE_USDC_ADDRESS, encodeBaseSwapCalldata, encodeExactApproveCalldata, type MarketAuditReport } from "@tereno/nami-markets";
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

export interface SwapQuote {
  fee: number;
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
  return { fee, minOut, expectedOut };
}

export interface PreparedTrade {
  id: string;
  side: "buy" | "sell";
  token: Address;
  symbol: string;
  wallet: Address;
  amountIn: bigint;
  decimals: number;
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

  private pack(t: Omit<PreparedTrade, "id" | "expiresAt">, q: SwapQuote): { plan: PreparedTrade; txs: WalletTx[]; expectedOut: string; minOut: string } {
    const now = this.now();
    for (const [k, v] of this.prepared) if (v.expiresAt < now - KEEP_MS) this.prepared.delete(k);
    const plan: PreparedTrade = { ...t, id: randomUUID(), expiresAt: now + TX_WINDOW_MS };
    this.prepared.set(plan.id, plan);
    this.save();
    const tokenIn = t.side === "buy" ? BASE_USDC_ADDRESS : t.token;
    const tokenOut = t.side === "buy" ? t.token : BASE_USDC_ADDRESS;
    return {
      plan,
      expectedOut: q.expectedOut.toString(),
      minOut: q.minOut.toString(),
      txs: [
        { label: "Allow this exact amount", from: t.wallet, to: tokenIn, data: encodeExactApproveCalldata(BASE_UNISWAP_V3_ROUTER, t.amountIn) },
        {
          label: t.side === "buy" ? "Buy" : "Sell",
          from: t.wallet,
          to: BASE_UNISWAP_V3_ROUTER,
          data: encodeBaseSwapCalldata({ tokenIn, tokenOut, fee: q.fee, recipient: t.wallet, amountInUnits: t.amountIn, amountOutMinimumUnits: q.minOut, deadlineUnixSec: BigInt(Math.floor(plan.expiresAt / 1000)) }),
        },
      ],
    };
  }

  /** Free: is there a direct USDC pool for this token right now? Asked before suggesting it or paying for a check. */
  async hasRoute(address: string, walletRaw: string, amountUsd: number): Promise<boolean> {
    const wallet = getAddress(walletRaw);
    const tokenOut = getAddress(address);
    const amountIn = BigInt(Math.round(amountUsd * 1_000_000));
    try {
      readQuote(await this.deps.quote({ walletAddress: wallet, tokenIn: BASE_USDC_ADDRESS, tokenOut, amountIn: amountIn.toString(), maxSlippageBps: SLIPPAGE_BPS }), { tokenIn: BASE_USDC_ADDRESS, tokenOut, amountIn, wallet });
      return true;
    } catch {
      return false;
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
      action: "uniswap_v3_swap",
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
    const plan = await this.deps.quote({ walletAddress: wallet, tokenIn: BASE_USDC_ADDRESS, tokenOut: token, amountIn: amountIn.toString(), maxSlippageBps: SLIPPAGE_BPS });
    const q = readQuote(plan, { tokenIn: BASE_USDC_ADDRESS, tokenOut: token, amountIn, wallet });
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
    const plan = await this.deps.quote({ walletAddress: wallet, tokenIn: token, tokenOut: BASE_USDC_ADDRESS, amountIn: amountIn.toString(), maxSlippageBps: SLIPPAGE_BPS });
    const q = readQuote(plan, { tokenIn: token, tokenOut: BASE_USDC_ADDRESS, amountIn, wallet });
    return this.pack({ side: "sell", token, symbol: p.symbol, wallet, amountIn, decimals, positionId: p.id, meta: { liquidityUsd: 0, sellTaxBps: 0, why: "" } }, q);
  }

  /** Reads what really moved. Null while the transaction is not mined yet. */
  async settle(planId: string, tx: string): Promise<{ plan: PreparedTrade; usd: number; qty: number } | null> {
    const plan = this.prepared.get(planId);
    if (!plan) throw new Error("This trade was prepared too long ago. Check your wallet's history before trying again.");
    if (!/^0x[0-9a-fA-F]{64}$/.test(tx)) throw new Error("Invalid transaction.");
    const r = await this.deps.chain.receipt(tx as Hex);
    if (!r) return null;
    if (r.from.toLowerCase() !== plan.wallet.toLowerCase() || r.to?.toLowerCase() !== BASE_UNISWAP_V3_ROUTER.toLowerCase()) throw new Error("That transaction is not this trade.");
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
