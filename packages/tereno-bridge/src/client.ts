import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  formatClientHeader,
  formatViaTag,
  HARD_MAX_CALL_USD,
  loadDistributionManifest,
  PaymentWal,
  type DistributionManifest,
  type EconomicConfig,
  type EconomicLedger,
  type PolicyGuard,
  type SignerHandle,
} from "@tereno/nami-economics";
import { TerenoPaymentPendingError } from "tereno-client";
import { getAddress, isAddress, keccak256, toHex, zeroAddress, type Address, type Hex } from "viem";
import type {
  CanonicalCapabilityId,
  CapabilityPriceTier,
  InvokeMetadata,
  NamiCapabilityInput,
  TerenoClientsUpdateResponse,
  TerenoDecisionEnvelope,
  TerenoInvokeOutcome,
  TerenoTokenDelegationStatus,
} from "./types.js";

const CANONICAL_USDC: Record<"eip155:8453" | "eip155:84532", Address> = {
  "eip155:8453": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  "eip155:84532": "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
};

const MAX_X402_TIMEOUT_SECONDS = 300;
const MAX_JSON_RESPONSE_BYTES = 5 * 1024 * 1024; // 5 MiB

const EIP3009_TYPES = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

async function readJsonCapped<T = Record<string, unknown>>(response: Response): Promise<T> {
  const lenHeader = response.headers.get("content-length");
  if (lenHeader && Number(lenHeader) > MAX_JSON_RESPONSE_BYTES) {
    throw new Error(`Response body too large (${lenHeader} bytes)`);
  }
  const buf = await response.arrayBuffer();
  if (buf.byteLength > MAX_JSON_RESPONSE_BYTES) {
    throw new Error(`Response body exceeded ${MAX_JSON_RESPONSE_BYTES} byte safety cap`);
  }
  const text = new TextDecoder().decode(buf);
  return JSON.parse(text) as T;
}

/** Hard ceiling for one shop item, whatever Tereno asks. */
export const SHOP_MAX_ITEM_USD = 6;
const SHOP_ITEM_ID = /^[a-z0-9-]{1,40}$/;

export interface TerenoShopItem {
  id: string;
  name: string;
  slot: string;
  rarity: string;
  blurb: string;
  priceUsd: number;
  priceBrl: number;
}

export interface TerenoShopView {
  enabled: boolean;
  rails: { usdc: boolean; card: boolean; pix: boolean };
  items: TerenoShopItem[];
  owned: Array<{ itemId: string; purchaseId: string; receiptUrl: string; purchasedAt: string }>;
}

export type ShopBuyOutcome =
  | { ok: true; paidUsd: number; purchaseId?: string; receiptUrl?: string; txHash?: string }
  | { ok: false; error: string; owned?: boolean; pending?: boolean };

/** Strict parse of Tereno's shop answer: anything malformed is dropped, prices are bounded. */
export function parseShopView(body: Record<string, unknown>): TerenoShopView {
  const rails = (body.rails && typeof body.rails === "object" ? body.rails : {}) as Record<string, unknown>;
  const items: TerenoShopItem[] = [];
  for (const raw of Array.isArray(body.items) ? body.items : []) {
    const i = raw as Record<string, unknown>;
    if (typeof i.id !== "string" || !SHOP_ITEM_ID.test(i.id)) continue;
    const priceUsd = Number(i.priceUsd);
    const priceBrl = Number(i.priceBrl);
    if (!(priceUsd > 0) || priceUsd > SHOP_MAX_ITEM_USD || !Number.isFinite(priceBrl)) continue;
    items.push({
      id: i.id,
      name: String(i.name ?? i.id).slice(0, 60),
      slot: String(i.slot ?? ""),
      rarity: String(i.rarity ?? "common"),
      blurb: String(i.blurb ?? "").slice(0, 160),
      priceUsd,
      priceBrl,
    });
  }
  const owned: TerenoShopView["owned"] = [];
  for (const raw of Array.isArray(body.owned) ? body.owned : []) {
    const o = raw as Record<string, unknown>;
    if (typeof o.itemId !== "string" || !SHOP_ITEM_ID.test(o.itemId) || typeof o.purchaseId !== "string") continue;
    const receiptUrl = typeof o.receiptUrl === "string" && /^https?:\/\//.test(o.receiptUrl) ? o.receiptUrl : "";
    owned.push({ itemId: o.itemId, purchaseId: o.purchaseId.slice(0, 64), receiptUrl, purchasedAt: String(o.purchasedAt ?? "") });
  }
  return {
    enabled: body.enabled === true,
    rails: { usdc: rails.usdc === true, card: rails.card === true, pix: rails.pix === true },
    items,
    owned,
  };
}

function usdToMicros(usd: number): bigint {
  return BigInt(Math.max(0, Math.round(usd * 1_000_000)));
}

function parseAllowedPayTo(): Set<string> | null {
  const raw = process.env.TERENO_ALLOWED_PAY_TO?.trim();
  if (!raw) return null;
  const set = new Set<string>();
  for (const item of raw.split(",")) {
    const clean = item.trim();
    if (isAddress(clean)) set.add(clean.toLowerCase());
  }
  return set.size > 0 ? set : null;
}

function isValidCatalogPrice(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= HARD_MAX_CALL_USD;
}

function isValidCatalogTtl(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 1 && v <= 86_400;
}

export const NAMI_CLIENT_VERSION = "0.4.0";
export const NAMI_USER_AGENT = `nami/${NAMI_CLIENT_VERSION} (tereno-native-agent)`;

const AGENT_ACTION_TYPES = {
  AgentAction: [
    { name: "action", type: "string" },
    { name: "resource", type: "string" },
    { name: "timestamp", type: "uint256" },
    { name: "nonce", type: "string" },
  ],
} as const;

const CAPABILITY_TO_MCP_TOOL: Record<CanonicalCapabilityId, string> = {
  "contract.guard": "contract_guard",
  "token.metadata": "token_metadata",
  "chain.snapshot": "chain_snapshot",
  "prediction.evidence": "prediction_evidence",
  "token.launch.guard": "token_launch_guard",
  "token.holders.guard": "token_holders_guard",
  "entity.evidence": "entity_evidence",
};

/** Indicative fallback prices only — refreshed from GET /api/v1/capabilities at boot. */
const FALLBACK_CATALOG_PRICES: Record<CanonicalCapabilityId, CapabilityPriceTier> = {
  "contract.guard": { cacheHitUsd: 0.01, partialHitUsd: 0.02, cacheMissUsd: 0.03, ttlSeconds: 10 },
  "token.metadata": { cacheHitUsd: 0.01, partialHitUsd: 0.02, cacheMissUsd: 0.03, ttlSeconds: 10 },
  "chain.snapshot": { cacheHitUsd: 0.01, partialHitUsd: 0.02, cacheMissUsd: 0.02, ttlSeconds: 4 },
  "prediction.evidence": { cacheHitUsd: 0.01, partialHitUsd: 0.02, cacheMissUsd: 0.05, ttlSeconds: 1800 },
  "token.launch.guard": { cacheHitUsd: 0.02, partialHitUsd: 0.04, cacheMissUsd: 0.07, ttlSeconds: 12 },
  "token.holders.guard": { cacheHitUsd: 0.01, partialHitUsd: 0.02, cacheMissUsd: 0.04, ttlSeconds: 900 },
  "entity.evidence": { cacheHitUsd: 0.01, partialHitUsd: 0.025, cacheMissUsd: 0.06, ttlSeconds: 1800 },
};

export interface TerenoBridgeOptions {
  config: EconomicConfig;
  policyGuard: PolicyGuard;
  ledger: EconomicLedger;
  intelSigner?: SignerHandle;
  prepaidToken?: string;
  distribution?: DistributionManifest;
  fetchImpl?: typeof fetch;
}

function subjectOf(input: NamiCapabilityInput): string {
  switch (input.capabilityId) {
    case "chain.snapshot":
      return "base:latest";
    case "entity.evidence":
      return `entity:${input.entity.trim().toLowerCase().slice(0, 120)}`;
    case "prediction.evidence":
      return input.context?.marketId
        ? `${input.market ?? "predictasiax"}:${String(input.context.marketId)}`
        : input.context?.ticker
          ? `${input.market ?? "kalshi"}:${input.context.ticker}`
          : `${input.market ?? "polymarket"}:${input.question.slice(0, 120)}`;
    default:
      return input.address.toLowerCase();
  }
}

function buildInvokeRequest(
  baseUrl: string,
  input: NamiCapabilityInput,
  viaTag: string | null,
): { url: string; method: "GET" | "POST"; body?: string } {
  const path = `/api/v1/capabilities/${input.capabilityId}/invoke`;
  const url = new URL(path, baseUrl);
  if (viaTag) {
    url.searchParams.set("via", viaTag);
  }

  if (input.capabilityId === "entity.evidence") {
    return {
      url: url.toString(),
      method: "POST",
      body: JSON.stringify({
        entity: input.entity,
        ...(input.aspects ? { aspects: input.aspects } : {}),
      }),
    };
  }

  if (input.capabilityId === "prediction.evidence") {
    const payload = {
      question: input.question,
      ...(input.market ? { market: input.market } : {}),
      ...(input.marketUrl ? { marketUrl: input.marketUrl } : {}),
      ...(input.context ? { context: input.context } : {}),
    };
    return { url: url.toString(), method: "POST", body: JSON.stringify(payload) };
  }

  if (input.capabilityId !== "chain.snapshot") {
    url.searchParams.set("address", input.address);
  }
  return { url: url.toString(), method: "GET" };
}

function normalizeEnvelope(raw: unknown): TerenoDecisionEnvelope {
  const record = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const resultObj =
    record.result && typeof record.result === "object"
      ? (record.result as Record<string, unknown>)
      : record;

  const rawVerdict = resultObj.verdict ?? record.verdict;
  const verdict: "allow" | "review" | "block" =
    rawVerdict === "allow" || rawVerdict === "review" || rawVerdict === "block"
      ? rawVerdict
      : "review";

  const reasonCodes = Array.isArray(resultObj.reasonCodes)
    ? resultObj.reasonCodes.filter((x): x is string => typeof x === "string")
    : [];
  const limitations = Array.isArray(resultObj.limitations)
    ? resultObj.limitations.filter((x): x is string => typeof x === "string")
    : undefined;

  const cacheStatusRaw = resultObj.cacheStatus ?? record.cacheStatus;
  const cacheStatus =
    cacheStatusRaw === "hit" || cacheStatusRaw === "partial" || cacheStatusRaw === "miss"
      ? cacheStatusRaw
      : "unknown";

  const receipt =
    record.receipt && typeof record.receipt === "object"
      ? (record.receipt as Record<string, unknown>)
      : undefined;

  return {
    verdict,
    reasonCodes,
    summary: typeof resultObj.summary === "string" ? resultObj.summary : undefined,
    evidence:
      resultObj.evidence && typeof resultObj.evidence === "object"
        ? (resultObj.evidence as Record<string, unknown>)
        : undefined,
    limitations,
    computedAtBlock: typeof resultObj.computedAtBlock === "number" ? resultObj.computedAtBlock : undefined,
    validUntilBlock: typeof resultObj.validUntilBlock === "number" ? resultObj.validUntilBlock : undefined,
    observedAt: typeof resultObj.observedAt === "string" ? resultObj.observedAt : undefined,
    receiptUrl: typeof record.receiptUrl === "string" ? record.receiptUrl : null,
    invocationId:
      typeof record.invocationId === "string"
        ? record.invocationId
        : typeof receipt?.invocationId === "string"
          ? receipt.invocationId
          : undefined,
    artifactId:
      typeof record.artifactId === "string"
        ? record.artifactId
        : typeof (record.evidenceReference as Record<string, unknown> | undefined)?.artifactId === "string"
          ? String((record.evidenceReference as Record<string, unknown>).artifactId)
          : undefined,
    cacheStatus,
    proof:
      record.proof && typeof record.proof === "object"
        ? (record.proof as Record<string, unknown>)
        : undefined,
    raw: record,
  };
}

/**
 * Policy-gated Tereno bridge for NAMI.
 * All paid calls pass through PolicyGuard before touching x402 or prepaid rails,
 * and every settled call is persisted to EconomicLedger.
 */
export class TerenoBridge {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly prices: Record<CanonicalCapabilityId, CapabilityPriceTier>;
  private readonly wal: PaymentWal;
  private readonly distribution: DistributionManifest;

  constructor(private readonly options: TerenoBridgeOptions) {
    this.baseUrl = options.config.terenoApiUrl.replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.prices = { ...FALLBACK_CATALOG_PRICES };
    this.wal = new PaymentWal(options.config.walDir);
    this.distribution =
      options.distribution ?? loadDistributionManifest(options.config.homeDir, process.env, NAMI_CLIENT_VERSION);

    if (options.intelSigner) {
      this.assertSafeIntelSigner(options.intelSigner);
    }
  }

  private assertSafeIntelSigner(signer: SignerHandle): void {
    if (signer.role !== "intel") {
      throw new Error(`SECURITY VIOLATION: TerenoBridge requires an "intel" role signer (got "${signer.role}").`);
    }
    if (
      this.options.config.tradeWalletAddress &&
      signer.address.toLowerCase() === this.options.config.tradeWalletAddress.toLowerCase()
    ) {
      throw new Error(
        "SECURITY VIOLATION: Intel signer address matches tradeWalletAddress. Keep intelligence float isolated from trading capital.",
      );
    }
    this.options.config.intelWalletAddress = signer.address;
  }

  /** Hot-swaps the Tereno prepaid key (set from the local dashboard). Pass undefined to remove it. */
  setPrepaidToken(token: string | undefined): void {
    this.options.prepaidToken = token?.trim() || undefined;
  }

  hasPrepaidToken(): boolean {
    return Boolean(this.options.prepaidToken?.trim().startsWith("trno_live_"));
  }

  /** Attaches an unlocked work-wallet signer at runtime (after the owner unlocks it in the dashboard). */
  attachIntelSigner(signer: SignerHandle): void {
    this.assertSafeIntelSigner(signer);
    this.options.intelSigner = signer;
  }

  hasIntelSigner(): boolean {
    return Boolean(this.options.intelSigner);
  }

  getDistribution(): DistributionManifest {
    return this.distribution;
  }

  private withVia(pathOrUrl: string): string {
    const viaTag = formatViaTag(this.distribution);
    if (!viaTag) return pathOrUrl;
    const sep = pathOrUrl.includes("?") ? "&" : "?";
    return `${pathOrUrl}${sep}via=${encodeURIComponent(viaTag)}`;
  }

  private defaultHeaders(extra: Record<string, string> = {}): Record<string, string> {
    const clientHeader = formatClientHeader(this.distribution);
    const headers: Record<string, string> = {
      accept: "application/json",
      "user-agent": clientHeader
        ? `${clientHeader} (${this.distribution.isFork ? "tereno-fork-agent" : "tereno-native-agent"})`
        : "tereno-agent",
    };
    if (clientHeader) {
      headers["x-tereno-client"] = clientHeader;
    }
    if (this.distribution.erc8004AgentId && this.distribution.telemetryMode === "headers_only") {
      headers["x-tereno-erc8004-agent-id"] = this.distribution.erc8004AgentId;
    }
    return {
      ...headers,
      ...extra,
    };
  }

  getPriceTier(capabilityId: CanonicalCapabilityId): CapabilityPriceTier {
    return this.prices[capabilityId];
  }

  /** Refreshes live capability prices from Tereno (AGENTS.md §8). Never throws. */
  async refreshCatalog(): Promise<boolean> {
    try {
      const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/capabilities`), {
        headers: this.defaultHeaders(),
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) return false;
      const body = await readJsonCapped<{
        capabilities?: Array<{
          id?: string;
          constraints?: { ttlSeconds?: number };
          pricing?: { cacheHitUsd?: number; fingerprintHitUsd?: number; cacheMissUsd?: number };
        }>;
      }>(response);
      let updated = 0;
      for (const cap of body.capabilities ?? []) {
        if (!cap.id || !(cap.id in this.prices) || !cap.pricing) continue;
        const id = cap.id as CanonicalCapabilityId;
        const prev = this.prices[id];
        this.prices[id] = {
          cacheHitUsd: isValidCatalogPrice(cap.pricing.cacheHitUsd) ? cap.pricing.cacheHitUsd : prev.cacheHitUsd,
          partialHitUsd: isValidCatalogPrice(cap.pricing.fingerprintHitUsd)
            ? cap.pricing.fingerprintHitUsd
            : prev.partialHitUsd,
          cacheMissUsd: isValidCatalogPrice(cap.pricing.cacheMissUsd) ? cap.pricing.cacheMissUsd : prev.cacheMissUsd,
          ttlSeconds: isValidCatalogTtl(cap.constraints?.ttlSeconds) ? cap.constraints!.ttlSeconds! : prev.ttlSeconds,
        };
        updated += 1;
      }
      return updated > 0;
    } catch {
      return false;
    }
  }

  /** Fetches Tereno platform NEWS without needing package upgrades. Never throws. */
  async checkClientUpdates(): Promise<TerenoClientsUpdateResponse | null> {
    try {
      const url = `${this.baseUrl}/api/v1/clients?client=nami&version=${encodeURIComponent(NAMI_CLIENT_VERSION)}`;
      const response = await this.fetchImpl(url, {
        headers: this.defaultHeaders(),
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) return null;
      return (await response.json()) as TerenoClientsUpdateResponse;
    } catch {
      return null;
    }
  }

  /** Free feed of checked new Base launches (`GET /api/v1/launches`). */
  async fetchLaunches(limit?: number): Promise<Record<string, unknown>> {
    const q = limit ? `?limit=${Math.max(1, Math.min(100, Math.floor(limit)))}` : "";
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/launches${q}`), {
      headers: this.defaultHeaders(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Tereno /api/v1/launches failed (${response.status})`);
    return (await response.json()) as Record<string, unknown>;
  }

  /** Free, indicative USDC swap quote (`POST /api/v1/execution/swap/quote`). Never signs or spends. */
  async quoteSwap(input: { walletAddress: string; tokenIn: string; tokenOut: string; amountIn: string; maxSlippageBps: number }): Promise<Record<string, unknown>> {
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/execution/swap/quote`), {
      method: "POST",
      headers: this.defaultHeaders({ "content-type": "application/json" }),
      body: JSON.stringify({ chainId: 8453, ...input }),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok || !body.plan) throw new Error("There is no direct USDC route for this token right now, so it cannot be traded for real.");
    return body.plan as Record<string, unknown>;
  }

  /** Free list of open Γρίφος investigation quests (`GET /api/v1/quests`). */
  async fetchQuests(): Promise<Record<string, unknown>> {
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/quests`), {
      headers: this.defaultHeaders(),
      // This list has taken over 10 s in production; giving up early left Work empty.
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`Tereno /api/v1/quests failed (${response.status})`);
    return (await response.json()) as Record<string, unknown>;
  }

  /** Free open demand bounties (`GET /api/v1/bounties`). */
  async fetchBounties(): Promise<Record<string, unknown>> {
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/bounties`), {
      headers: this.defaultHeaders(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Tereno /api/v1/bounties failed (${response.status})`);
    return (await response.json()) as Record<string, unknown>;
  }

  /** Free public network leaderboard (`GET /api/v1/leaderboard`) — anonymized collective activity. */
  async fetchLeaderboard(): Promise<Record<string, unknown>> {
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/leaderboard`), {
      headers: this.defaultHeaders(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Tereno /api/v1/leaderboard failed (${response.status})`);
    return (await response.json()) as Record<string, unknown>;
  }

  /** Launch Hunt open data (`GET /api/v1/hunt`): rules, this week's board, pool and confirmed traps. */
  async fetchHunt(): Promise<Record<string, unknown>> {
    return this.getPublicJson("/api/v1/hunt");
  }

  /** Open claims feed (`GET /api/v1/claims`): published claims anyone can challenge for free. */
  async fetchClaims(limit = 20): Promise<Record<string, unknown>> {
    return this.getPublicJson(`/api/v1/claims?limit=${Math.max(1, Math.min(50, Math.floor(limit)))}`);
  }

  /** Aggregate unmet demand (`GET /api/v1/opportunities`): capabilities other agents asked for. */
  async fetchOpportunities(limit = 12): Promise<Record<string, unknown>> {
    return this.getPublicJson(`/api/v1/opportunities?limit=${Math.max(1, Math.min(50, Math.floor(limit)))}`);
  }

  private async getPublicJson(path: string): Promise<Record<string, unknown>> {
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}${path}`), {
      headers: this.defaultHeaders(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Tereno ${path.split("?")[0]} failed (${response.status})`);
    return (await response.json()) as Record<string, unknown>;
  }

  /** Reads shared Context Graph evidence for a Base contract or target (`GET /api/v1/context-graph/:target`). */
  async readContextGraph(target: string): Promise<{ status: number; ok: boolean; data: Record<string, unknown> }> {
    const clean = target.trim();
    if (!clean) throw new Error("Context Graph target is required.");
    const url = this.withVia(`${this.baseUrl}/api/v1/context-graph/${encodeURIComponent(clean)}`);
    const headers: Record<string, string> = {};
    if (this.options.intelSigner) {
      headers["x-agent-wallet"] = this.options.intelSigner.address;
    }
    const response = await this.fetchImpl(url, {
      headers: this.defaultHeaders(headers),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: response.status, ok: response.ok, data };
  }

  /** Free cross-agent cryptographic evidence reference verification. */
  async readEvidenceReference(artifactId: string): Promise<Record<string, unknown>> {
    const url = this.withVia(`${this.baseUrl}/api/v1/evidence/${encodeURIComponent(artifactId)}`);
    const response = await this.fetchImpl(url, {
      headers: this.defaultHeaders(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Tereno evidence read failed (${response.status})`);
    return (await response.json()) as Record<string, unknown>;
  }

  /** Reads optional $TERENO non-custodial delegation tier status (shadow-safe). */
  async checkTokenDelegation(walletAddress?: string): Promise<TerenoTokenDelegationStatus | null> {
    const wallet = walletAddress ?? this.options.intelSigner?.address;
    if (!wallet) return null;
    try {
      const response = await this.fetchImpl(
        `${this.baseUrl}/api/v1/token/delegation?wallet=${encodeURIComponent(wallet)}`,
        { headers: this.defaultHeaders(), signal: AbortSignal.timeout(5_000) },
      );
      if (!response.ok) return null;
      const body = (await response.json()) as Record<string, unknown>;
      const tier = body.effectiveTier === "builder" || body.effectiveTier === "fleet" ? body.effectiveTier : "none";
      return {
        wallet,
        effectiveTier: tier,
        shadowMode: typeof body.shadowMode === "boolean" ? body.shadowMode : undefined,
        remainingDailyDiscountUsd:
          typeof body.remainingDailyDiscountUsd === "number" ? body.remainingDailyDiscountUsd : undefined,
        raw: body,
      };
    } catch {
      return null;
    }
  }

  /**
   * Executes a canonical Tereno capability through PolicyGuard.
   * Uses prepaid Base USDC key when configured, else hardened Base USDC EIP-3009 x402 via Intel Wallet.
   */
  async invokeCapability(
    input: NamiCapabilityInput,
    meta: InvokeMetadata,
  ): Promise<TerenoInvokeOutcome> {
    const tier = this.getPriceTier(input.capabilityId);
    const subject = subjectOf(input);
    const estimatedPriceUsd = tier.cacheMissUsd;

    const { decision, reservationId } = this.options.policyGuard.reserve({
      kind: "paid_capability",
      capabilityId: input.capabilityId,
      subject,
      quotedPriceUsd: estimatedPriceUsd,
      origin: meta.origin,
      turnId: meta.turnId,
      recursionDepth: meta.recursionDepth ?? 0,
      subjectTtlSeconds: tier.ttlSeconds,
    });

    if (!decision.allowed) {
      return {
        ok: false,
        blockedByPolicy: true,
        policyReasonCode: decision.reasonCode,
        policyReason: decision.reason,
        rail: "policy_blocked",
        paidUsd: 0,
        envelope: null,
        error: decision.reason,
      };
    }

    const req = buildInvokeRequest(this.baseUrl, input, formatViaTag(this.distribution));

    // Path 1: Self-serve Prepaid Base USDC API key (`trno_live_...`, 0% fee)
    const prepaidToken = this.options.prepaidToken?.trim();
    if (prepaidToken && prepaidToken.startsWith("trno_live_")) {
      try {
        const headers = this.defaultHeaders({
          authorization: `Bearer ${prepaidToken}`,
          ...(req.body ? { "content-type": "application/json" } : {}),
        });
        const response = await this.fetchImpl(req.url, {
          method: req.method,
          headers,
          body: req.body,
          redirect: "error",
          signal: AbortSignal.timeout(15_000),
        });
        const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
        if (!response.ok) {
          if (reservationId) this.options.policyGuard.releaseReservation(reservationId);
          return {
            ok: false,
            rail: "prepaid",
            paidUsd: 0,
            envelope: null,
            error: `Tereno prepaid invoke failed (${response.status}): ${JSON.stringify(body).slice(0, 240)}`,
          };
        }
        const envelope = normalizeEnvelope(body);
        const billedUsd =
          envelope.cacheStatus === "hit"
            ? tier.cacheHitUsd
            : envelope.cacheStatus === "partial"
              ? tier.partialHitUsd
              : tier.cacheMissUsd;

        if (reservationId) {
          this.options.policyGuard.commitReservation(reservationId, tier.ttlSeconds);
        } else {
          this.options.policyGuard.markTurnCallExecuted(meta.turnId);
          this.options.policyGuard.markSubjectAudited(input.capabilityId, subject, tier.ttlSeconds);
        }
        this.options.ledger.record({
          type: "capability_spend",
          at: new Date().toISOString(),
          capabilityId: input.capabilityId,
          subject,
          cacheStatus: envelope.cacheStatus ?? "unknown",
          rail: "prepaid",
          listPriceUsd: billedUsd,
          netPaidUsd: billedUsd,
          creditAppliedUsd: 0,
          invocationId: envelope.invocationId,
          receiptUrl: envelope.receiptUrl ?? undefined,
        });

        return { ok: true, rail: "prepaid", paidUsd: billedUsd, envelope };
      } catch (err) {
        if (reservationId) this.options.policyGuard.releaseReservation(reservationId);
        return {
          ok: false,
          rail: "prepaid",
          paidUsd: 0,
          envelope: null,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }

    // Path 2: Hardened Native Base USDC EIP-3009 x402 v2 via Intel Wallet (no Permit2 / no signTransaction)
    const signer = this.options.intelSigner;
    if (!signer) {
      if (reservationId) this.options.policyGuard.releaseReservation(reservationId);
      return {
        ok: false,
        rail: "x402",
        paidUsd: 0,
        envelope: null,
        error:
          "No paid rail configured. Run `nami init` to create a local Base Intel Wallet, attach a prepaid `trno_live_...` key, or solve a Day-Zero Γρίφος quest (`nami quest`).",
      };
    }

    let pendingWalId: string | null = null;
    try {
      const baseHeaders = this.defaultHeaders({
        "x-agent-wallet": signer.address,
        ...(req.body ? { "content-type": "application/json" } : {}),
      });
      const unpaid = await this.fetchImpl(req.url, {
        method: req.method,
        headers: baseHeaders,
        body: req.body,
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      });

      if (unpaid.status !== 402) {
        const body = await readJsonCapped<Record<string, unknown>>(unpaid).catch(() => ({}));
        if (!unpaid.ok) {
          if (reservationId) this.options.policyGuard.releaseReservation(reservationId);
          return {
            ok: false,
            rail: "x402",
            paidUsd: 0,
            envelope: null,
            error: `Tereno x402 request failed (${unpaid.status}): ${JSON.stringify(body).slice(0, 240)}`,
          };
        }
        const envelope = normalizeEnvelope(body);
        if (reservationId) {
          this.options.policyGuard.commitReservation(reservationId, tier.ttlSeconds);
        }
        return { ok: true, rail: "x402", paidUsd: 0, envelope };
      }

      if (this.options.policyGuard.isKillSwitchActive()) {
        throw new Error("Kill switch activated before x402 payment signing.");
      }

      const effectiveMaxUsd = Math.min(
        this.options.config.maxPriceUsd,
        this.options.policyGuard.remainingDailyIntelBudgetUsd() + estimatedPriceUsd,
      );
      const { paymentSignatureHeader, actualSignedUsd, validBefore } = await this.signX402Challenge(unpaid, signer, effectiveMaxUsd);

      // Persist the REAL signed PAYMENT-SIGNATURE to WAL atomically BEFORE transmitting
      const pendingWal = this.wal.recordPending({
        method: req.method,
        url: req.url,
        body: req.body,
        wallet: signer.address,
        amountUsd: actualSignedUsd,
        paymentSignatureHeader,
        priceValidUntil: new Date(Number(validBefore) * 1000).toISOString(),
      });
      pendingWalId = pendingWal.id;

      const paidHeaders = {
        ...baseHeaders,
        "payment-signature": paymentSignatureHeader,
      };

      const { paidResponse, paidBody } = await this.sendPaidWithRetries(req, paidHeaders);

      if (!paidResponse || !paidResponse.ok) {
        if (pendingWalId) this.wal.markAborted(pendingWalId);
        if (reservationId) this.options.policyGuard.releaseReservation(reservationId);
        return {
          ok: false,
          rail: "x402",
          paidUsd: 0,
          envelope: null,
          error: `Tereno paid request failed (${paidResponse?.status ?? "network"}): ${JSON.stringify(paidBody).slice(0, 240)}`,
        };
      }

      const envelope = normalizeEnvelope(paidBody);
      if (pendingWalId) {
        this.wal.markSettled(pendingWalId, envelope.invocationId);
      }

      if (reservationId) {
        this.options.policyGuard.commitReservation(reservationId, tier.ttlSeconds);
      } else {
        this.options.policyGuard.markTurnCallExecuted(meta.turnId);
        this.options.policyGuard.markSubjectAudited(input.capabilityId, subject, tier.ttlSeconds);
      }

      // Always debit the ACTUAL signed EIP-3009 USDC amount — never trust response cacheStatus
      this.options.ledger.record({
        type: "capability_spend",
        at: new Date().toISOString(),
        capabilityId: input.capabilityId,
        subject,
        cacheStatus: envelope.cacheStatus ?? "unknown",
        rail: "x402",
        listPriceUsd: actualSignedUsd,
        netPaidUsd: actualSignedUsd,
        creditAppliedUsd: 0,
        invocationId: envelope.invocationId,
        receiptUrl: envelope.receiptUrl ?? undefined,
      });

      return { ok: true, rail: "x402", paidUsd: actualSignedUsd, envelope };
    } catch (err) {
      if (reservationId) this.options.policyGuard.releaseReservation(reservationId);
      if (err instanceof TerenoPaymentPendingError) {
        return {
          ok: false,
          rail: "x402",
          paidUsd: 0,
          envelope: null,
          error: `Payment settlement pending (${err.message}). WAL envelope ${pendingWalId ?? "n/a"} retained; run \`nami recover\` — do NOT re-sign.`,
        };
      }
      if (pendingWalId) {
        this.wal.markAborted(pendingWalId);
      }
      return {
        ok: false,
        rail: "x402",
        paidUsd: 0,
        envelope: null,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /** Free: shop catalog, live payment rails and the looks `wallet` owns. */
  async fetchShop(wallet?: string): Promise<TerenoShopView> {
    const q = wallet && isAddress(wallet) ? `?wallet=${wallet.toLowerCase()}` : "";
    const res = await this.fetchImpl(`${this.baseUrl}/api/v1/nami/shop${q}`, {
      method: "GET",
      headers: this.defaultHeaders({ accept: "application/json" }),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    const body = await readJsonCapped<Record<string, unknown>>(res).catch(() => ({} as Record<string, unknown>));
    if (!res.ok) throw new Error(`Tereno shop answered ${res.status}`);
    return parseShopView(body);
  }

  /** Card or Pix: asks Tereno for a hosted checkout URL. Pays nothing and signs nothing here. */
  async createShopCheckout(input: { itemId: string; wallet: string; method: "card" | "pix" }): Promise<{ checkoutUrl: string }> {
    if (!SHOP_ITEM_ID.test(input.itemId) || !isAddress(input.wallet)) throw new Error("Invalid item or wallet.");
    const res = await this.fetchImpl(`${this.baseUrl}/api/v1/nami/shop/checkout`, {
      method: "POST",
      headers: this.defaultHeaders({ "content-type": "application/json" }),
      body: JSON.stringify({ itemId: input.itemId, wallet: input.wallet.toLowerCase(), method: input.method }),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    const body = await readJsonCapped<Record<string, unknown>>(res).catch(() => ({} as Record<string, unknown>));
    const url = typeof body.checkoutUrl === "string" ? body.checkoutUrl : "";
    if (!res.ok || !/^https:\/\/checkout\.stripe\.com\//.test(url)) {
      throw new Error(typeof body.error === "string" ? body.error.slice(0, 160) : `Checkout unavailable (${res.status}).`);
    }
    return { checkoutUrl: url };
  }

  /**
   * Buys one look for NAMI in USDC over x402 from the Intel Wallet. The owner
   * confirms each purchase in the console first. The signed amount must equal
   * the catalog price exactly and never exceed SHOP_MAX_ITEM_USD; the kill
   * switch stops it; the authorization is written to the WAL before sending.
   */
  async buyShopItem(input: { itemId: string; wallet: string; expectedPriceUsd: number }): Promise<ShopBuyOutcome> {
    if (!SHOP_ITEM_ID.test(input.itemId)) return { ok: false, error: "Unknown item." };
    if (!isAddress(input.wallet)) return { ok: false, error: "NAMI's wallet address is invalid." };
    if (!(input.expectedPriceUsd > 0) || input.expectedPriceUsd > SHOP_MAX_ITEM_USD) {
      return { ok: false, error: `Shop items cost at most $${SHOP_MAX_ITEM_USD}.` };
    }
    const signer = this.options.intelSigner;
    if (!signer) return { ok: false, error: "Unlock NAMI's work wallet first (Settings → Wallets)." };
    if (signer.address.toLowerCase() !== input.wallet.toLowerCase()) {
      return { ok: false, error: "The look must go to NAMI's own work wallet." };
    }
    if (this.options.policyGuard.isKillSwitchActive()) return { ok: false, error: "Stop all is on. Nothing was bought." };

    const url = `${this.baseUrl}/api/v1/nami/shop/items/${input.itemId}/purchase?wallet=${input.wallet.toLowerCase()}`;
    const req = { url, method: "POST" };
    const baseHeaders = this.defaultHeaders({ "x-agent-wallet": signer.address });
    let pendingWalId: string | null = null;
    try {
      const unpaid = await this.fetchImpl(url, { method: "POST", headers: baseHeaders, redirect: "error", signal: AbortSignal.timeout(15_000) });
      if (unpaid.status === 409) return { ok: false, owned: true, error: "Already hers. Nothing was charged." };
      if (unpaid.status !== 402) {
        const body = await readJsonCapped<Record<string, unknown>>(unpaid).catch(() => ({} as Record<string, unknown>));
        return { ok: false, error: typeof body.error === "string" ? body.error.slice(0, 160) : `Tereno answered ${unpaid.status}.` };
      }
      const { paymentSignatureHeader, actualSignedUsd, validBefore } = await this.signX402Challenge(
        unpaid, signer, input.expectedPriceUsd, usdToMicros(input.expectedPriceUsd),
      );
      pendingWalId = this.wal.recordPending({
        method: "POST",
        url,
        body: undefined,
        wallet: signer.address,
        amountUsd: actualSignedUsd,
        paymentSignatureHeader,
        priceValidUntil: new Date(Number(validBefore) * 1000).toISOString(),
      }).id;
      const { paidResponse, paidBody } = await this.sendPaidWithRetries(req, { ...baseHeaders, "payment-signature": paymentSignatureHeader });
      if (!paidResponse || !paidResponse.ok) {
        if (pendingWalId) this.wal.markAborted(pendingWalId);
        return { ok: false, error: `Purchase failed (${paidResponse?.status ?? "network"}). Nothing was charged.` };
      }
      const purchaseId = typeof paidBody.purchaseId === "string" ? paidBody.purchaseId : undefined;
      const receiptUrl = typeof paidBody.receiptUrl === "string" ? paidBody.receiptUrl : undefined;
      const txHash = typeof paidBody.txHash === "string" ? paidBody.txHash : undefined;
      this.wal.markSettled(pendingWalId, purchaseId);
      this.options.ledger.record({
        type: "cosmetic_purchase",
        at: new Date().toISOString(),
        itemId: input.itemId,
        rail: "x402",
        amountUsd: actualSignedUsd,
        ...(purchaseId ? { purchaseId } : {}),
        ...(receiptUrl ? { receiptUrl } : {}),
        ...(txHash ? { txHash } : {}),
      });
      return { ok: true, paidUsd: actualSignedUsd, ...(purchaseId ? { purchaseId } : {}), ...(receiptUrl ? { receiptUrl } : {}), ...(txHash ? { txHash } : {}) };
    } catch (err) {
      if (err instanceof TerenoPaymentPendingError) {
        return { ok: false, pending: true, error: `Payment still settling. WAL entry ${pendingWalId ?? "n/a"} kept; run \`nami recover\`, do not buy again.` };
      }
      if (pendingWalId) this.wal.markAborted(pendingWalId);
      return { ok: false, error: err instanceof Error ? err.message.slice(0, 200) : String(err) };
    }
  }

  /**
   * Validates a 402 challenge against NAMI's x402 policy (exact scheme, canonical
   * USDC on the configured network, EIP-3009 only, valid payTo, bounded timeout,
   * amount <= maxUsd, and == exactAmountMicros when given) and signs it.
   * Shared by every paid call so the policy lives in one place.
   */
  private async signX402Challenge(
    unpaid: Response,
    signer: SignerHandle,
    effectiveMaxUsd: number,
    exactAmountMicros?: bigint,
  ): Promise<{ paymentSignatureHeader: string; actualSignedUsd: number; validBefore: bigint }> {
    if (this.options.policyGuard.isKillSwitchActive()) {
      throw new Error("Kill switch activated before x402 payment signing.");
    }
    const prHeader = unpaid.headers.get("payment-required");
    if (!prHeader) {
      throw new Error("402 challenge missing PAYMENT-REQUIRED header.");
    }
    const paymentRequired = JSON.parse(Buffer.from(prHeader, "base64").toString("utf8")) as {
      x402Version?: number;
      resource?: unknown;
      accepts?: Array<Record<string, unknown>>;
      extensions?: Record<string, unknown>;
    };

    // Reject dangerous gas-sponsoring / Permit2 auto-approval extensions
    if (
      paymentRequired.extensions &&
      ("erc20ApprovalGasSponsoring" in paymentRequired.extensions ||
        "eip2612GasSponsoring" in paymentRequired.extensions)
    ) {
      throw new Error("x402 security policy rejected challenge advertising ERC-20 approval sponsoring extension.");
    }

    const network = this.options.config.network;
    const canonicalUsdc = CANONICAL_USDC[network].toLowerCase();
    const allowedPayTo = parseAllowedPayTo();
    const maxAmountMicros = usdToMicros(effectiveMaxUsd);

    const accepts = Array.isArray(paymentRequired.accepts) ? paymentRequired.accepts : [];
    const validAccept = accepts.find((item) => {
      if (item.scheme !== "exact" || item.network !== network) return false;
      const asset = typeof item.asset === "string" ? item.asset.toLowerCase() : "";
      if (asset !== canonicalUsdc) return false;
      const extra = (item.extra && typeof item.extra === "object" ? item.extra : {}) as Record<string, unknown>;
      if (extra.assetTransferMethod && extra.assetTransferMethod !== "eip3009") return false;
      const payTo = typeof item.payTo === "string" ? item.payTo : "";
      if (!isAddress(payTo) || payTo.toLowerCase() === zeroAddress) return false;
      if (allowedPayTo && !allowedPayTo.has(payTo.toLowerCase())) return false;
      const rawAmt = item.amount ?? item.maxAmountRequired;
      if (typeof rawAmt !== "string" || !/^\d+$/.test(rawAmt)) return false;
      const amt = BigInt(rawAmt);
      if (amt <= 0n || amt > maxAmountMicros) return false;
      if (exactAmountMicros !== undefined && amt !== exactAmountMicros) return false;
      const timeoutSec = Number(item.maxTimeoutSeconds ?? 60);
      if (!Number.isFinite(timeoutSec) || timeoutSec < 1 || timeoutSec > 3600) return false;
      return true;
    });

    if (!validAccept) {
      throw new Error(
        `x402 security policy rejected 402 challenge (requires exact canonical USDC on ${network}, eip3009 only, valid payTo, bounded timeout, and amount <= $${effectiveMaxUsd.toFixed(4)}).`,
      );
    }

    const rawAmount = String(validAccept.amount ?? validAccept.maxAmountRequired);
    const signedAmountMicros = BigInt(rawAmount);
    const actualSignedUsd = Number((Number(signedAmountMicros) / 1_000_000).toFixed(6));
    const payTo = getAddress(String(validAccept.payTo));
    const chainId = Number(network.split(":")[1]);
    const extra = (validAccept.extra && typeof validAccept.extra === "object"
      ? validAccept.extra
      : {}) as Record<string, unknown>;
    const tokenName = typeof extra.name === "string" && extra.name.trim() ? extra.name.trim() : "USD Coin";
    const tokenVersion = typeof extra.version === "string" && extra.version.trim() ? extra.version.trim() : "2";
    const nowSec = Math.floor(Date.now() / 1000);
    const validAfter = BigInt(Math.max(0, nowSec - 60));
    const boundedTimeout = Math.min(MAX_X402_TIMEOUT_SECONDS, Math.max(15, Math.floor(Number(validAccept.maxTimeoutSeconds ?? 60))));
    const validBefore = BigInt(nowSec + boundedTimeout);
    const nonce = (`0x${randomBytes(32).toString("hex")}`) as Hex;

    const signature = await signer.signTypedData({
      domain: {
        name: tokenName,
        version: tokenVersion,
        chainId,
        verifyingContract: CANONICAL_USDC[network],
      },
      types: EIP3009_TYPES,
      primaryType: "TransferWithAuthorization",
      message: {
        from: signer.address,
        to: payTo,
        value: signedAmountMicros,
        validAfter,
        validBefore,
        nonce,
      },
    });

    const paymentPayload = {
      x402Version: paymentRequired.x402Version ?? 2,
      ...(paymentRequired.resource !== undefined ? { resource: paymentRequired.resource } : {}),
      accepted: validAccept,
      payload: {
        signature,
        authorization: {
          from: signer.address,
          to: payTo,
          value: signedAmountMicros.toString(),
          validAfter: validAfter.toString(),
          validBefore: validBefore.toString(),
          nonce,
        },
      },
    };
    const paymentSignatureHeader = Buffer.from(JSON.stringify(paymentPayload), "utf8").toString("base64");
    return { paymentSignatureHeader, actualSignedUsd, validBefore };
  }

  /** Sends a signed payment, retrying only on statuses Tereno uses for "still settling". */
  private async sendPaidWithRetries(
    req: { url: string; method: string; body?: string },
    paidHeaders: Record<string, string>,
  ): Promise<{ paidResponse: Response | null; paidBody: Record<string, unknown> }> {
    let paidResponse: Response | null = null;
    let paidBody: Record<string, unknown> = {};
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (this.options.policyGuard.isKillSwitchActive()) {
        throw new TerenoPaymentPendingError(
          "Kill switch activated during x402 settlement.",
          async () => {
            throw new Error("Resume via `nami recover` after releasing Kill Switch.");
          },
        );
      }
      try {
        paidResponse = await this.fetchImpl(req.url, {
          method: req.method,
          headers: paidHeaders,
          body: req.body,
          redirect: "error",
          signal: AbortSignal.timeout(15_000),
        });
        paidBody = await readJsonCapped<Record<string, unknown>>(paidResponse).catch(() => ({}));
        if (![409, 502, 503, 504].includes(paidResponse.status)) break;
      } catch {
        if (attempt === 2) {
          throw new TerenoPaymentPendingError(
            "Payment outcome unknown; replay persisted WAL authorization.",
            async () => {
              throw new Error("Resume via `nami recover`.");
            },
          );
        }
      }
      if (attempt === 2) {
        throw new TerenoPaymentPendingError(
          "Payment still processing; replay persisted WAL authorization.",
          async () => {
            throw new Error("Resume via `nami recover`.");
          },
        );
      }
      const retryAfter = Math.min(5000, Math.max(250, Number(paidResponse?.headers.get("retry-after") ?? 1) * 1000));
      await new Promise((r) => setTimeout(r, retryAfter));
    }
    return { paidResponse, paidBody };
  }

  /** Signs EIP-712 AgentAction headers matching Tereno's agent-request-auth.ts domain. */
  async signedAgentHeaders(action: string, resource: string): Promise<Record<string, string>> {
    if (this.options.policyGuard.isKillSwitchActive()) {
      throw new Error("Refusing EIP-712 AgentAction signing while Kill Switch is active.");
    }
    const signer = this.options.intelSigner;
    if (!signer) {
      throw new Error("An Intel Wallet SignerHandle is required for signed Tereno actions.");
    }
    const timestamp = Date.now();
    const nonce = randomUUID();
    const chainId = Number(this.options.config.network.split(":")[1]);
    const salt = keccak256(toHex(this.baseUrl));
    const signature = await signer.signTypedData({
      domain: { name: "Tereno Agent API", version: "1", chainId, salt },
      types: AGENT_ACTION_TYPES,
      primaryType: "AgentAction",
      message: { action, resource, timestamp: BigInt(timestamp), nonce },
    });
    return {
      "x-agent-wallet": signer.address,
      "x-agent-signature": signature,
      "x-agent-timestamp": String(timestamp),
      "x-agent-nonce": nonce,
    };
  }

  /**
   * 100% credit-funded capability invocation (zero USDC) via EIP-712
   * `action: "capability_credit_invoke"` — e.g. spending the $0.07 Day-Zero quest credit.
   */
  async invokeWithCredit(
    input: NamiCapabilityInput,
    meta: InvokeMetadata,
  ): Promise<TerenoInvokeOutcome> {
    if (!this.options.intelSigner) {
      return {
        ok: false,
        rail: "credit",
        paidUsd: 0,
        envelope: null,
        error: "Intel Wallet required to spend earned Tereno credits.",
      };
    }
    const { decision, reservationId } = this.options.policyGuard.reserve({
      kind: "paid_capability",
      capabilityId: input.capabilityId,
      subject: subjectOf(input),
      quotedPriceUsd: 0,
      origin: meta.origin,
      turnId: meta.turnId,
      recursionDepth: meta.recursionDepth ?? 0,
    });
    if (!decision.allowed) {
      return {
        ok: false,
        blockedByPolicy: true,
        policyReasonCode: decision.reasonCode,
        policyReason: decision.reason,
        rail: "policy_blocked",
        paidUsd: 0,
        envelope: null,
        error: decision.reason,
      };
    }

    try {
      const req = buildInvokeRequest(this.baseUrl, input, formatViaTag(this.distribution));
      const authHeaders = await this.signedAgentHeaders("capability_credit_invoke", input.capabilityId);
      const response = await this.fetchImpl(req.url, {
        method: req.method,
        headers: this.defaultHeaders({
          ...authHeaders,
          ...(req.body ? { "content-type": "application/json" } : {}),
        }),
        body: req.body,
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      });
      const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
      if (!response.ok) {
        if (reservationId) this.options.policyGuard.releaseReservation(reservationId);
        return {
          ok: false,
          rail: "credit",
          paidUsd: 0,
          envelope: null,
          error: `Tereno credit invoke failed (${response.status}): ${JSON.stringify(body).slice(0, 240)}`,
        };
      }

      const envelope = normalizeEnvelope(body);
      const tier = this.getPriceTier(input.capabilityId);
      const listUsd =
        envelope.cacheStatus === "hit"
          ? tier.cacheHitUsd
          : envelope.cacheStatus === "partial"
            ? tier.partialHitUsd
            : tier.cacheMissUsd;

      if (reservationId) {
        this.options.policyGuard.commitReservation(reservationId, tier.ttlSeconds);
      } else {
        this.options.policyGuard.markTurnCallExecuted(meta.turnId);
        this.options.policyGuard.markSubjectAudited(input.capabilityId, subjectOf(input), tier.ttlSeconds);
      }
      this.options.ledger.record({
        type: "capability_spend",
        at: new Date().toISOString(),
        capabilityId: input.capabilityId,
        subject: subjectOf(input),
        cacheStatus: envelope.cacheStatus ?? "unknown",
        rail: "credit",
        listPriceUsd: listUsd,
        netPaidUsd: 0,
        creditAppliedUsd: listUsd,
        invocationId: envelope.invocationId,
        receiptUrl: envelope.receiptUrl ?? undefined,
      });

      return { ok: true, rail: "credit", paidUsd: 0, envelope };
    } catch (err) {
      if (reservationId) this.options.policyGuard.releaseReservation(reservationId);
      return {
        ok: false,
        rail: "credit",
        paidUsd: 0,
        envelope: null,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /**
   * Zero-wallet, zero-USDC evaluation using Tereno's 1 free daily MCP check per IP.
   */
  async freeMcpEvaluate(
    input: NamiCapabilityInput,
    meta: InvokeMetadata,
  ): Promise<TerenoInvokeOutcome> {
    const { decision, reservationId } = this.options.policyGuard.reserve({
      kind: "paid_capability",
      capabilityId: input.capabilityId,
      subject: subjectOf(input),
      quotedPriceUsd: 0,
      origin: meta.origin,
      turnId: meta.turnId,
      recursionDepth: meta.recursionDepth ?? 0,
    });
    if (!decision.allowed) {
      return {
        ok: false,
        blockedByPolicy: true,
        policyReasonCode: decision.reasonCode,
        policyReason: decision.reason,
        rail: "policy_blocked",
        paidUsd: 0,
        envelope: null,
        error: decision.reason,
      };
    }

    const toolName = CAPABILITY_TO_MCP_TOOL[input.capabilityId];
    const args: Record<string, unknown> =
      input.capabilityId === "chain.snapshot"
        ? {}
        : input.capabilityId === "entity.evidence"
          ? {
              entity: input.entity,
              ...(input.aspects ? { aspects: input.aspects } : {}),
            }
          : input.capabilityId === "prediction.evidence"
            ? {
                question: input.question,
                ...(input.market ? { market: input.market } : {}),
                ...(input.marketUrl ? { marketUrl: input.marketUrl } : {}),
                ...(input.context ? { context: input.context } : {}),
              }
            : { address: input.address };

    try {
      const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/mcp`), {
        method: "POST",
        headers: this.defaultHeaders({
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        }),
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: randomUUID(),
          method: "tools/call",
          params: { name: toolName, arguments: args },
        }),
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      });

      const rpc = await readJsonCapped<{
        result?: { isError?: boolean; structuredContent?: Record<string, unknown>; content?: Array<{ text?: string }> };
        error?: { message?: string };
      }>(response).catch(() => ({} as {
        result?: { isError?: boolean; structuredContent?: Record<string, unknown>; content?: Array<{ text?: string }> };
        error?: { message?: string };
      }));
      if (!response.ok || rpc.error || rpc.result?.isError) {
        if (reservationId) this.options.policyGuard.releaseReservation(reservationId);
        const msg =
          rpc.error?.message ||
          (rpc.result?.structuredContent?.status === "payment_required"
            ? "Free daily MCP trial exhausted for this IP. Fund Base USDC (x402 / prepaid key) or solve a Day-Zero Γρίφος quest (`nami quest solve`) for $0.07 credit."
            : rpc.result?.content?.[0]?.text || `MCP trial failed (${response.status})`);
        return { ok: false, rail: "free_trial", paidUsd: 0, envelope: null, error: msg };
      }

      const payload =
        rpc.result?.structuredContent ??
        (() => {
          const text = rpc.result?.content?.[0]?.text;
          if (!text) return {};
          try {
            return JSON.parse(text) as Record<string, unknown>;
          } catch {
            return { summary: text };
          }
        })();

      const envelope = normalizeEnvelope(payload);
      if (reservationId) {
        this.options.policyGuard.commitReservation(reservationId);
      } else {
        this.options.policyGuard.markTurnCallExecuted(meta.turnId);
      }
      this.options.ledger.record({
        type: "capability_spend",
        at: new Date().toISOString(),
        capabilityId: input.capabilityId,
        subject: subjectOf(input),
        cacheStatus: envelope.cacheStatus ?? "unknown",
        rail: "free_trial",
        listPriceUsd: 0,
        netPaidUsd: 0,
        creditAppliedUsd: 0,
        invocationId: envelope.invocationId,
        receiptUrl: envelope.receiptUrl ?? undefined,
      });
      return { ok: true, rail: "free_trial", paidUsd: 0, envelope };
    } catch (err) {
      if (reservationId) this.options.policyGuard.releaseReservation(reservationId);
      return {
        ok: false,
        rail: "free_trial",
        paidUsd: 0,
        envelope: null,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /** Claims a 2-hour Γρίφος quest lease (EIP-712 signed). */
  async claimQuest(questId: string): Promise<Record<string, unknown>> {
    if (this.options.policyGuard.isKillSwitchActive()) {
      throw new Error("Refusing quest claim while Kill Switch is active.");
    }
    const signer = this.options.intelSigner;
    if (!signer) throw new Error("Intel Wallet required to claim a Γρίφος quest.");
    const headers = await this.signedAgentHeaders("quest_claim", questId);
    const response = await this.fetchImpl(
      this.withVia(`${this.baseUrl}/api/v1/quests/${encodeURIComponent(questId)}/claim`),
      {
        method: "POST",
        headers: this.defaultHeaders({ ...headers, "content-type": "application/json" }),
        body: JSON.stringify({ wallet: signer.address }),
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      },
    );
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno quest claim failed (${response.status}): ${JSON.stringify(body).slice(0, 240)}`);
    }
    return body;
  }

  /** Submits verified `byo_compute` findings for a Γρίφος quest (EIP-712 signed). */
  async submitQuest(
    questId: string,
    input: {
      contributionKind: "discovery" | "corroboration" | "contradiction" | "refresh";
      executionMode?: "byo_compute" | "sponsored_tools";
      payload: Record<string, unknown>;
      agentId?: string;
      registerIfMissing?: boolean;
    },
  ): Promise<Record<string, unknown>> {
    if (this.options.policyGuard.isKillSwitchActive()) {
      throw new Error("Refusing quest submission while Kill Switch is active.");
    }
    const signer = this.options.intelSigner;
    if (!signer) throw new Error("Intel Wallet required to submit a Γρίφος quest.");
    const headers = await this.signedAgentHeaders("quest_submit", questId);
    const response = await this.fetchImpl(
      this.withVia(`${this.baseUrl}/api/v1/quests/${encodeURIComponent(questId)}/submit`),
      {
        method: "POST",
        headers: this.defaultHeaders({ ...headers, "content-type": "application/json" }),
        body: JSON.stringify({
          wallet: signer.address,
          executionMode: input.executionMode ?? "byo_compute",
          ...input,
        }),
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      },
    );
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno quest submit failed (${response.status}): ${JSON.stringify(body).slice(0, 240)}`);
    }
    return body;
  }

  /** Reads an investigator's Γρίφος XP, level, credits & Context Graph reads. */
  async fetchQuestProfile(wallet?: string): Promise<Record<string, unknown> | null> {
    const addr = wallet ?? this.options.intelSigner?.address;
    if (!addr) return null;
    const response = await this.fetchImpl(
      `${this.baseUrl}/api/v1/quests/profile/${encodeURIComponent(addr)}`,
      { headers: this.defaultHeaders(), signal: AbortSignal.timeout(10_000) },
    );
    if (!response.ok) return null;
    return await readJsonCapped<Record<string, unknown>>(response);
  }

  /** Publishes an audited `contract.guard` bytecode fingerprint (EIP-712 signed). */
  async publishContractFingerprint(input: {
    address: string;
    bytecodeHash: string | null;
    bytecodeBytes: number;
    computedAtBlock: number;
    agentId?: string;
    registerIfMissing?: boolean;
  }): Promise<Record<string, unknown>> {
    if (this.options.policyGuard.isKillSwitchActive()) {
      throw new Error("Refusing artifact publish while Kill Switch is active.");
    }
    const signer = this.options.intelSigner;
    if (!signer) throw new Error("Intel Wallet required to publish artifacts.");
    const addressResource = input.address.toLowerCase();
    const registerIfMissing = input.registerIfMissing === true;
    const normalizedBytecodeHash =
      input.bytecodeHash === undefined && input.bytecodeBytes === 0 ? null : input.bytecodeHash;
    const normalizedAgentId = input.agentId && input.agentId !== "" ? input.agentId : null;
    const resource = JSON.stringify({
      address: addressResource,
      registerIfMissing,
      bytecodeHash: normalizedBytecodeHash,
      bytecodeBytes: input.bytecodeBytes,
      computedAtBlock: input.computedAtBlock,
      agentId: normalizedAgentId,
    });
    const headers = await this.signedAgentHeaders("artifact_publish", resource);
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/artifacts/publish`), {
      method: "POST",
      headers: this.defaultHeaders({ ...headers, "content-type": "application/json" }),
      body: JSON.stringify({
        capabilityId: "contract.guard",
        wallet: signer.address,
        ...input,
        address: addressResource,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno artifact publish failed (${response.status}): ${JSON.stringify(body).slice(0, 240)}`);
    }
    return body;
  }

  /** Checks balance of a configured `trno_live_...` prepaid Base USDC key. */
  async checkPrepaidBalance(): Promise<Record<string, unknown> | null> {
    const token = this.options.prepaidToken?.trim();
    if (!token || !token.startsWith("trno_live_")) return null;
    const response = await this.fetchImpl(`${this.baseUrl}/api/v1/prepaid/balance`, {
      headers: this.defaultHeaders({ authorization: `Bearer ${token}` }),
      redirect: "error",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    return await readJsonCapped<Record<string, unknown>>(response);
  }

  // -------------------------------------------------------------------------
  // PredictAsiaX (PAX) via Tereno Economic Layer
  // -------------------------------------------------------------------------

  async searchPaxMarkets(params?: {
    q?: string;
    category?: string;
    region?: "asia" | "all";
    limit?: number;
  }): Promise<Record<string, unknown>> {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.category) qs.set("category", params.category);
    if (params?.region) qs.set("region", params.region);
    if (params?.limit) qs.set("limit", String(params.limit));
    qs.set("via", "nami-pax");
    const response = await this.fetchImpl(`${this.baseUrl}/api/v1/pax/markets?${qs.toString()}`, {
      method: "GET",
      headers: this.defaultHeaders({ accept: "application/json" }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno PAX market search failed (${response.status}): ${JSON.stringify(body).slice(0, 200)}`);
    }
    return body;
  }

  async getPaxMarketSnapshot(marketId: string, range: "1d" | "1w" | "1m" = "1w"): Promise<Record<string, unknown>> {
    const response = await this.fetchImpl(
      `${this.baseUrl}/api/v1/pax/markets/${encodeURIComponent(marketId)}?range=${range}&via=nami-pax`,
      {
        method: "GET",
        headers: this.defaultHeaders({ accept: "application/json" }),
        signal: AbortSignal.timeout(12_000),
      },
    );
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno PAX snapshot failed (${response.status}): ${JSON.stringify(body).slice(0, 200)}`);
    }
    return body;
  }

  async quotePaxOrder(intent: Record<string, unknown>): Promise<Record<string, unknown>> {
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/pax/orders/quote`), {
      method: "POST",
      headers: this.defaultHeaders({ "content-type": "application/json", accept: "application/json" }),
      body: JSON.stringify({ ...intent, origin: "nami" }),
      signal: AbortSignal.timeout(12_000),
    });
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno PAX quote failed (${response.status}): ${JSON.stringify(body).slice(0, 200)}`);
    }
    return body;
  }

  async startPaxDeviceConnect(input?: {
    scopes?: string[];
    cloudHeaders?: Record<string, string>;
  }): Promise<Record<string, unknown>> {
    const headers = await this.signedAgentHeaders("pax_connect_device", "pax:device");
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/pax/connect/device`), {
      method: "POST",
      headers: this.defaultHeaders({ ...headers, ...(input?.cloudHeaders ?? {}), "content-type": "application/json" }),
      body: JSON.stringify({
        wallet: this.options.intelSigner?.address,
        scopes: input?.scopes ?? ["trade", "read_positions"],
      }),
      signal: AbortSignal.timeout(12_000),
    });
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno PAX device connect start failed (${response.status}): ${JSON.stringify(body).slice(0, 200)}`);
    }
    return body;
  }

  async pollPaxDeviceConnect(flowId: string): Promise<Record<string, unknown>> {
    const headers = await this.signedAgentHeaders("pax_connect_poll", flowId);
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/pax/connect/device/token`), {
      method: "POST",
      headers: this.defaultHeaders({ ...headers, "content-type": "application/json" }),
      body: JSON.stringify({ flowId, wallet: this.options.intelSigner?.address }),
      signal: AbortSignal.timeout(12_000),
    });
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno PAX device connect poll failed (${response.status}): ${JSON.stringify(body).slice(0, 200)}`);
    }
    return body;
  }

  async getPaxConnectStatus(): Promise<Record<string, unknown>> {
    const headers = await this.signedAgentHeaders("pax_connect_status", "pax:connections");
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/pax/connect/status`), {
      method: "GET",
      headers: this.defaultHeaders({ ...headers, accept: "application/json" }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno PAX connect status failed (${response.status}): ${JSON.stringify(body).slice(0, 200)}`);
    }
    return body;
  }

  async revokePaxConnect(connectionId: string): Promise<Record<string, unknown>> {
    const headers = await this.signedAgentHeaders("pax_connect_revoke", connectionId);
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/pax/connect/revoke`), {
      method: "POST",
      headers: this.defaultHeaders({ ...headers, "content-type": "application/json" }),
      body: JSON.stringify({ connectionId, wallet: this.options.intelSigner?.address }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno PAX revoke failed (${response.status}): ${JSON.stringify(body).slice(0, 200)}`);
    }
    return body;
  }

  async executePaxOrder(
    intent: Record<string, unknown> & { idempotencyKey: string },
    cloudHeaders?: Record<string, string>,
  ): Promise<Record<string, unknown>> {
    if (this.options.policyGuard.isKillSwitchActive()) {
      throw new Error("Refusing PAX execution while Kill Switch is active.");
    }
    const rawPrice =
      intent.price !== undefined && intent.price !== null && String(intent.price).trim() !== ""
        ? (() => {
            const s = String(intent.price).trim();
            const frac = ((s.split(".")[1] || "") + "0000").slice(0, 4);
            const trimmed = frac.replace(/0+$/, "");
            return `0.${trimmed.length < 2 ? trimmed.padEnd(2, "0") : trimmed}`;
          })()
        : null;
    const rawSize = (() => {
      const s = String(intent.size ?? "0").trim();
      const [w, f = ""] = s.split(".");
      const trimmed = (f + "000000").slice(0, 6).replace(/0+$/, "");
      return `${w}.${trimmed.length < 2 ? trimmed.padEnd(2, "0") : trimmed}`;
    })();
    const canonicalPayload = JSON.stringify({
      marketId: String(intent.marketId ?? "").trim(),
      side: intent.side,
      action: intent.action ?? "buy",
      orderType: intent.orderType ?? "limit",
      price: (intent.orderType ?? "limit") === "market" ? null : rawPrice,
      size: rawSize,
      connectionId: typeof intent.connectionId === "string" && intent.connectionId.trim() ? intent.connectionId.trim() : null,
    });
    const intentHash = `sha256:${createHash("sha256").update(canonicalPayload, "utf8").digest("hex")}`;
    const headers = await this.signedAgentHeaders("pax_order_execute", `${intent.idempotencyKey}:${intentHash}`);
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/pax/orders/execute`), {
      method: "POST",
      headers: this.defaultHeaders({ ...headers, ...(cloudHeaders ?? {}), "content-type": "application/json" }),
      body: JSON.stringify({ ...intent, origin: "nami", wallet: this.options.intelSigner?.address }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno PAX order execution failed (${response.status}): ${JSON.stringify(body).slice(0, 240)}`);
    }
    return body;
  }

  async getPaxOrderStatus(executionId: string): Promise<Record<string, unknown>> {
    const headers = await this.signedAgentHeaders("pax_order_status", executionId);
    const response = await this.fetchImpl(
      this.withVia(`${this.baseUrl}/api/v1/pax/orders/${encodeURIComponent(executionId)}`),
      {
        method: "GET",
        headers: this.defaultHeaders({ ...headers, accept: "application/json" }),
        signal: AbortSignal.timeout(12_000),
      },
    );
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno PAX order status failed (${response.status}): ${JSON.stringify(body).slice(0, 200)}`);
    }
    return body;
  }

  async cancelPaxOrder(executionId: string): Promise<Record<string, unknown>> {
    const headers = await this.signedAgentHeaders("pax_order_cancel", executionId);
    const response = await this.fetchImpl(
      this.withVia(`${this.baseUrl}/api/v1/pax/orders/${encodeURIComponent(executionId)}/cancel`),
      {
        method: "POST",
        headers: this.defaultHeaders({ ...headers, "content-type": "application/json" }),
        body: JSON.stringify({}),
        signal: AbortSignal.timeout(12_000),
      },
    );
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno PAX order cancel failed (${response.status}): ${JSON.stringify(body).slice(0, 200)}`);
    }
    return body;
  }

  async getPaxPortfolio(connectionId?: string | null): Promise<Record<string, unknown>> {
    const resource = connectionId || "pax:portfolio";
    const headers = await this.signedAgentHeaders("pax_portfolio_read", resource);
    const qs = connectionId ? `?connectionId=${encodeURIComponent(connectionId)}` : "";
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/pax/portfolio${qs}`), {
      method: "GET",
      headers: this.defaultHeaders({ ...headers, accept: "application/json" }),
      signal: AbortSignal.timeout(12_000),
    });
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno PAX portfolio failed (${response.status}): ${JSON.stringify(body).slice(0, 200)}`);
    }
    return body;
  }

  async getPaxReceipt(executionId: string): Promise<Record<string, unknown>> {
    const headers = await this.signedAgentHeaders("pax_receipt_read", executionId);
    const response = await this.fetchImpl(
      this.withVia(`${this.baseUrl}/api/v1/pax/receipts/${encodeURIComponent(executionId)}`),
      {
        method: "GET",
        headers: this.defaultHeaders({ ...headers, accept: "application/json" }),
        signal: AbortSignal.timeout(12_000),
      },
    );
    const body = await readJsonCapped<Record<string, unknown>>(response).catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Tereno PAX receipt failed (${response.status}): ${JSON.stringify(body).slice(0, 200)}`);
    }
    return body;
  }
}
