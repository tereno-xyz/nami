import { concat, createPublicClient, encodeAbiParameters, encodeFunctionData, getAddress, http, keccak256, numberToHex, parseAbi, parseAbiItem, type Address, type Hex } from "viem";
import { base } from "viem/chains";

/**
 * USDC <-> any Base token through Uniswap's own Universal Router: V2, V3 (direct or through WETH)
 * and V4 pools against ETH, WETH or USDC. Most new launches live in V4/ETH and V2/WETH pools, which
 * a direct USDC quote cannot reach. Read-only: it finds and quotes a route and encodes calldata.
 */
export const UNIVERSAL_ROUTER = getAddress("0x6ff5693b99212da76ad316178a184ab56d299b43");
export const PERMIT2 = getAddress("0x000000000022D473030F116dDEE9F6B43aC78BA3");
const USDC = getAddress("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
const WETH = getAddress("0x4200000000000000000000000000000000000006");
const ETH: Address = "0x0000000000000000000000000000000000000000";
const QUOTER_V3 = getAddress("0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a");
const QUOTER_V4 = getAddress("0x0d5e0f971ed27fbff6c2837bf31316121532048d");
const POSITIONS_V4 = getAddress("0x7c5f5a4bbd8fd63184577525326123b519429bdc");
const POOL_MANAGER = getAddress("0x498581ff718922c3f8e6a244956af099b2652b2b");
const FACTORY_V2 = getAddress("0x8909Dc15e40173Ff4699343b6eB8132c65e18eC6");
const HUB_FEE = 500; // the deep USDC/WETH V3 pool
const V3_FEES = [100, 500, 3000, 10000] as const;
const THIS: Address = "0x0000000000000000000000000000000000000002";
const ALL = 1n << 255n;

/** Pools of launchpads that never register with the position manager (same list Tereno uses). */
const LAUNCHPADS: ReadonlyArray<{ fee: number; tickSpacing: number; hooks: Address }> = [
  ...(["0xBDF938149ac6a781F94FAa0ed45E6A0e984c6544", "0xd60D6B218116cFd801E28F78d011a203D2b068Cc", "0xb429d62f8f3bFFb98CdB9569533eA23bF0Ba28CC"] as const).map((hooks) => ({ fee: 0x800000, tickSpacing: 200, hooks })),
  { fee: 10000, tickSpacing: 200, hooks: ETH },
  { fee: 3000, tickSpacing: 60, hooks: ETH },
  { fee: 500, tickSpacing: 10, hooks: ETH },
  { fee: 100, tickSpacing: 1, hooks: ETH },
];

export interface V4Key {
  currency0: Address;
  currency1: Address;
  fee: number;
  tickSpacing: number;
  hooks: Address;
}
export type TokenPool =
  | { kind: "v3"; quote: "usdc" | "weth"; fee: number }
  | { kind: "v2"; quote: "usdc" | "weth"; pair: Address; tokenIs0: boolean }
  | { kind: "v4"; quote: "usdc" | "weth" | "eth"; key: V4Key };

export interface RoutedQuote {
  pool: TokenPool;
  expectedOut: bigint;
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
const KEY = { type: "tuple", components: [{ name: "currency0", type: "address" }, { name: "currency1", type: "address" }, { name: "fee", type: "uint24" }, { name: "tickSpacing", type: "int24" }, { name: "hooks", type: "address" }] } as const;

export function v4PoolId(k: V4Key): Hex {
  return keccak256(encodeAbiParameters([{ type: "address" }, { type: "address" }, { type: "uint24" }, { type: "int24" }, { type: "address" }], [k.currency0, k.currency1, k.fee, k.tickSpacing, k.hooks]));
}

function v3Path(hops: Array<Address | number>): Hex {
  return concat(hops.map((h) => (typeof h === "number" ? numberToHex(h, { size: 3 }) : h)));
}
const pathOf = (token: Address, p: Extract<TokenPool, { kind: "v3" }>): Array<Address | number> => (p.quote === "usdc" ? [USDC, p.fee, token] : [USDC, HUB_FEE, WETH, p.fee, token]);

const enc = {
  v3: (to: Address, amountIn: bigint, min: bigint, path: Hex, user: boolean) => encodeAbiParameters([{ type: "address" }, { type: "uint256" }, { type: "uint256" }, { type: "bytes" }, { type: "bool" }], [to, amountIn, min, path, user]),
  v2: (to: Address, amountIn: bigint, min: bigint, path: Address[], user: boolean) => encodeAbiParameters([{ type: "address" }, { type: "uint256" }, { type: "uint256" }, { type: "address[]" }, { type: "bool" }], [to, amountIn, min, path, user]),
  wrap: (to: Address, amount: bigint) => encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [to, amount]),
  /** Settle first and swap what arrived, so a token that taxes transfers still works. */
  v4: (key: V4Key, input: Address, output: Address, amountIn: bigint, user: boolean, min: bigint, take: "wallet" | "router") => {
    const settle = encodeAbiParameters([{ type: "address" }, { type: "uint256" }, { type: "bool" }], [input, amountIn, user]);
    const swap = encodeAbiParameters(
      [{ type: "tuple", components: [{ name: "poolKey", ...KEY }, { name: "zeroForOne", type: "bool" }, { name: "amountIn", type: "uint128" }, { name: "amountOutMinimum", type: "uint128" }, { name: "hookData", type: "bytes" }] }],
      [{ poolKey: key, zeroForOne: same(input, key.currency0), amountIn: 0n, amountOutMinimum: min, hookData: "0x" }],
    );
    const out = take === "wallet" ? encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [output, min]) : encodeAbiParameters([{ type: "address" }, { type: "address" }, { type: "uint256" }], [output, THIS, 0n]);
    return encodeAbiParameters([{ type: "bytes" }, { type: "bytes[]" }], [take === "wallet" ? "0x0b060f" : "0x0b060e", [settle, swap, out]]);
  },
};

/** One transaction: the whole route succeeds with at least `minOut` in the wallet, or nothing moves. */
export function encodeRoutedSwap(i: { side: "buy" | "sell"; token: Address; pool: TokenPool; wallet: Address; amountIn: bigint; minOut: bigint; deadline: bigint }): Hex {
  const { token, pool: p, wallet, amountIn, minOut } = i;
  if (amountIn <= 0n || minOut <= 0n) throw new Error("Amounts must be positive.");
  const steps: Array<[Hex, Hex]> = [];
  const toHub = () => steps.push(["0x00", enc.v3(THIS, amountIn, 0n, v3Path([USDC, HUB_FEE, WETH]), true)]);
  const fromHub = () => steps.push(["0x00", enc.v3(wallet, ALL, minOut, v3Path([WETH, HUB_FEE, USDC]), false)]);
  const buy = i.side === "buy";
  if (p.kind === "v3") {
    const path = pathOf(token, p);
    steps.push(["0x00", enc.v3(wallet, amountIn, minOut, v3Path(buy ? path : [...path].reverse()), true)]);
  } else if (p.kind === "v2") {
    if (p.quote === "usdc") steps.push(["0x08", enc.v2(wallet, amountIn, minOut, buy ? [USDC, token] : [token, USDC], true)]);
    else if (buy) {
      toHub();
      steps.push(["0x08", enc.v2(wallet, ALL, minOut, [WETH, token], false)]);
    } else {
      steps.push(["0x08", enc.v2(THIS, amountIn, 0n, [token, WETH], true)]);
      fromHub();
    }
  } else {
    const money = p.quote === "usdc" ? USDC : p.quote === "weth" ? WETH : ETH;
    if (p.quote === "usdc") steps.push(["0x10", buy ? enc.v4(p.key, USDC, token, amountIn, true, minOut, "wallet") : enc.v4(p.key, token, USDC, amountIn, true, minOut, "wallet")]);
    else if (buy) {
      toHub();
      if (p.quote === "eth") steps.push(["0x0c", enc.wrap(THIS, 0n)]);
      steps.push(["0x10", enc.v4(p.key, money, token, ALL, false, minOut, "wallet")]);
    } else {
      steps.push(["0x10", enc.v4(p.key, token, money, amountIn, true, 0n, "router")]);
      if (p.quote === "eth") steps.push(["0x0b", enc.wrap(THIS, ALL)]);
      fromHub();
    }
  }
  return encodeFunctionData({ abi: parseAbi(["function execute(bytes commands, bytes[] inputs, uint256 deadline) payable"]), functionName: "execute", args: [concat(steps.map((s) => s[0])), steps.map((s) => s[1]), i.deadline] });
}

/** Lets the router move this exact amount, and only until the deadline. */
export function encodePermit2Approve(token: Address, amount: bigint, expires: bigint): Hex {
  return encodeFunctionData({ abi: parseAbi(["function approve(address token, address spender, uint160 amount, uint48 expiration)"]), functionName: "approve", args: [token, UNIVERSAL_ROUTER, amount, Number(expires)] });
}

// The quoters change state and revert inside; declared as view so they run through eth_call only.
const ABI = parseAbi([
  "function quoteExactInput(bytes path, uint256 amountIn) view returns (uint256 amountOut, uint160[] a, uint32[] b, uint256 gas)",
  "function quoteExactInputSingle(((address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks) poolKey, bool zeroForOne, uint128 exactAmount, bytes hookData) params) view returns (uint256 amountOut, uint256 gas)",
  "function getPair(address a, address b) view returns (address)",
  "function getReserves() view returns (uint112 r0, uint112 r1, uint32 at)",
  "function poolKeys(bytes25 id) view returns (address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks)",
]);
const INITIALIZE = parseAbiItem("event Initialize(bytes32 indexed id, address indexed currency0, address indexed currency1, uint24 fee, int24 tickSpacing, address hooks, uint160 sqrtPriceX96, int24 tick)");

export class BaseRouter {
  private readonly client;
  private readonly pools = new Map<string, { at: number; list: TokenPool[] }>();

  constructor(rpcUrl: string, private readonly fetchImpl: typeof fetch = fetch) {
    this.client = createPublicClient({ chain: base, transport: http(rpcUrl, { timeout: 12_000, retryCount: 4, retryDelay: 250 }) });
  }

  /** Best route now, or null. A failed network read throws instead of pretending there is no route. */
  async quote(side: "buy" | "sell", tokenRaw: string, amountIn: bigint): Promise<RoutedQuote | null> {
    const token = getAddress(tokenRaw);
    const list = await this.find(token);
    const outs = await this.amountsOut(side, token, list, amountIn);
    let best: RoutedQuote | null = null;
    outs.forEach((out, n) => {
      if (out > (best?.expectedOut ?? 0n)) best = { pool: list[n]!, expectedOut: out };
    });
    return best;
  }

  private async find(token: Address): Promise<TokenPool[]> {
    const hit = this.pools.get(token);
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.list;
    const [v2, v4] = await Promise.all([this.v2(token), this.v4(token)]);
    const list: TokenPool[] = [...v2, ...v4.pools, ...V3_FEES.flatMap((fee) => [{ kind: "v3", quote: "weth", fee } as const, { kind: "v3", quote: "usdc", fee } as const])];
    if (!v4.complete) return list; // a pool could not be read this time, so look again next time
    this.pools.set(token, { at: Date.now(), list });
    if (this.pools.size > 200) this.pools.delete(this.pools.keys().next().value!);
    return list;
  }

  private async v2(token: Address): Promise<TokenPool[]> {
    const quotes = [["weth", WETH], ["usdc", USDC]] as const;
    const pairs = await this.client.multicall({ allowFailure: false, contracts: quotes.map(([, q]) => ({ address: FACTORY_V2, abi: ABI, functionName: "getPair" as const, args: [token, q] as const })) });
    return quotes.flatMap(([quote, q], n) => (same(pairs[n]!, ETH) ? [] : [{ kind: "v2" as const, quote, pair: pairs[n]!, tokenIs0: token.toLowerCase() < q.toLowerCase() }]));
  }

  private async v4(token: Address): Promise<{ pools: TokenPool[]; complete: boolean }> {
    const res = await this.fetchImpl(`https://api.dexscreener.com/tokens/v1/base/${token}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8_000) });
    if (!res.ok) throw new Error(`Pool data responded ${res.status}`);
    const body = (await res.json()) as Array<{ dexId?: string; pairAddress?: string; pairCreatedAt?: number; liquidity?: { usd?: number } }>;
    const found = (Array.isArray(body) ? body : []).filter((p) => p.dexId === "uniswap" && /^0x[0-9a-fA-F]{64}$/.test(p.pairAddress ?? "")).sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0));
    const keys = await this.v4Keys(token, found.slice(0, 3).map((p) => ({ id: p.pairAddress!.toLowerCase() as Hex, createdAt: p.pairCreatedAt })));
    const pools = keys.flatMap((key): TokenPool[] => {
      if (!key) return [];
      const other = same(key.currency0, token) ? key.currency1 : same(key.currency1, token) ? key.currency0 : null;
      const quote = other === null ? null : same(other, ETH) ? "eth" : same(other, WETH) ? "weth" : same(other, USDC) ? "usdc" : null;
      return quote ? [{ kind: "v4", quote, key }] : [];
    });
    return { pools, complete: keys.every(Boolean) };
  }

  /** The key must hash to the pool id, so a wrong answer from any source is discarded. */
  private async v4Keys(token: Address, wanted: Array<{ id: Hex; createdAt?: number }>): Promise<Array<V4Key | null>> {
    if (!wanted.length) return [];
    const rows = await this.client.multicall({ allowFailure: false, contracts: wanted.map(({ id }) => ({ address: POSITIONS_V4, abi: ABI, functionName: "poolKeys" as const, args: [id.slice(0, 52) as Hex] as const })) });
    return Promise.all(
      wanted.map(async ({ id, createdAt }, n) => {
        const fits = (k: V4Key): boolean => v4PoolId(k) === id;
        const [currency0, currency1, fee, tickSpacing, hooks] = rows[n]!;
        const known = { currency0, currency1, fee, tickSpacing, hooks };
        if (fits(known)) return known;
        const guess = LAUNCHPADS.flatMap((l) => [ETH, WETH, USDC].map((q): V4Key => (token.toLowerCase() < q.toLowerCase() ? { currency0: token, currency1: q, ...l } : { currency0: q, currency1: token, ...l }))).find(fits);
        return guess ?? (createdAt ? this.v4KeyFromBirth(id, createdAt, fits) : null);
      }),
    );
  }

  /** Launchpads that skip the position manager: read the pool's creation event around its birth. */
  private async v4KeyFromBirth(id: Hex, createdAt: number, fits: (k: V4Key) => boolean): Promise<V4Key | null> {
    const head = await this.client.getBlock();
    const at = head.number - BigInt(Math.max(0, Math.round((Number(head.timestamp) - createdAt / 1000) / 2)));
    // Some RPCs refuse log reads. The token's other pools still count, and this one is tried again later.
    const logs = await this.client.getLogs({ address: POOL_MANAGER, event: INITIALIZE, args: { id }, fromBlock: at > 900n ? at - 900n : 0n, toBlock: at + 900n < head.number ? at + 900n : head.number }).catch(() => []);
    const a = logs[0]?.args;
    if (!a?.currency0 || !a.currency1 || !a.hooks || a.fee === undefined || a.tickSpacing === undefined) return null;
    const key = { currency0: a.currency0, currency1: a.currency1, fee: a.fee, tickSpacing: a.tickSpacing, hooks: a.hooks };
    return fits(key) ? key : null;
  }

  /** Quotes every pool in at most two requests. A pool that reverts is worth 0; a failed request throws. */
  private async amountsOut(side: "buy" | "sell", token: Address, list: TokenPool[], amountIn: bigint): Promise<bigint[]> {
    const buy = side === "buy";
    const v3 = (path: Array<Address | number>, amount: bigint) => ({ address: QUOTER_V3, abi: ABI, functionName: "quoteExactInput" as const, args: [v3Path(path), amount] as const });
    const viaHub = (p: TokenPool) => p.kind !== "v3" && p.quote !== "usdc";
    let hub = 0n;
    if (buy && list.some(viaHub)) hub = (await this.client.readContract(v3([USDC, HUB_FEE, WETH], amountIn)))[0];
    const inputs = list.map((p) => (buy && viaHub(p) ? hub : amountIn));
    const first = await this.batch(
      list.map((p, n) =>
        p.kind === "v3"
          ? v3(buy ? pathOf(token, p) : pathOf(token, p).reverse(), inputs[n]!)
          : p.kind === "v2"
            ? { address: p.pair, abi: ABI, functionName: "getReserves" as const }
            : { address: QUOTER_V4, abi: ABI, functionName: "quoteExactInputSingle" as const, args: [{ poolKey: p.key, zeroForOne: same(p.key.currency0, token) === !buy, exactAmount: inputs[n]!, hookData: "0x" }] as const },
      ),
    );
    const outs = list.map((p, n) => {
      const r = first[n];
      if (!r) return 0n;
      if (p.kind !== "v2") return r[0]!;
      const [rIn, rOut] = p.tokenIs0 === !buy ? [r[0]!, r[1]!] : [r[1]!, r[0]!];
      const net = inputs[n]! * 997n;
      return rIn > 0n ? (net * rOut) / (rIn * 1000n + net) : 0n;
    });
    if (buy) return outs;
    const last = list.map((p, n) => (viaHub(p) && outs[n]! > 0n ? n : -1)).filter((n) => n >= 0);
    const usd = await this.batch(last.map((n) => v3([WETH, HUB_FEE, USDC], outs[n]!)));
    last.forEach((n, i) => (outs[n] = usd[i]?.[0] ?? 0n));
    return outs;
  }

  private async batch(contracts: readonly unknown[]): Promise<Array<readonly bigint[] | null>> {
    if (!contracts.length) return [];
    const rows = (await this.client.multicall({ contracts: contracts as never, batchSize: 0 })) as unknown as Array<{ status: string; result?: unknown; error?: Error }>;
    // Multicall also reports a failed request row by row; a revert carries contract data, an outage hits every row.
    const outage = rows.find((r) => r.status === "failure" && /HttpRequestError|RpcRequestError|TimeoutError|LimitExceeded/.test(errorNames(r.error)));
    if (outage) throw new Error("Base is not answering right now. Try again in a minute.");
    return rows.map((r) => (r.status === "success" ? (r.result as readonly bigint[]) : null));
  }
}

function errorNames(e: unknown): string {
  let names = "";
  for (let x = e as (Error & { cause?: unknown }) | undefined, i = 0; x && i < 8; x = x.cause as typeof x, i += 1) names += `${x.name} `;
  return names;
}
