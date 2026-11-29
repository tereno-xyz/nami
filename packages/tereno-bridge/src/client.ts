import { randomUUID } from "node:crypto";
import {
  formatClientHeader,
  formatViaTag,
  loadDistributionManifest,
  PaymentWal,
  type DistributionManifest,
  type EconomicConfig,
  type EconomicLedger,
  type PolicyGuard,
  type SignerHandle,
} from "@tereno/nami-economics";
import { createTerenoClient, TerenoPaymentPendingError } from "tereno-client";
import { keccak256, toHex } from "viem";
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

export const NAMI_CLIENT_VERSION = "0.1.2";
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
};

/** Indicative fallback prices only — refreshed from GET /api/v1/capabilities at boot. */
const FALLBACK_CATALOG_PRICES: Record<CanonicalCapabilityId, CapabilityPriceTier> = {
  "contract.guard": { cacheHitUsd: 0.01, partialHitUsd: 0.02, cacheMissUsd: 0.03, ttlSeconds: 10 },
  "token.metadata": { cacheHitUsd: 0.01, partialHitUsd: 0.02, cacheMissUsd: 0.03, ttlSeconds: 10 },
  "chain.snapshot": { cacheHitUsd: 0.01, partialHitUsd: 0.02, cacheMissUsd: 0.02, ttlSeconds: 4 },
  "prediction.evidence": { cacheHitUsd: 0.01, partialHitUsd: 0.02, cacheMissUsd: 0.05, ttlSeconds: 1800 },
  "token.launch.guard": { cacheHitUsd: 0.02, partialHitUsd: 0.04, cacheMissUsd: 0.07, ttlSeconds: 12 },
  "token.holders.guard": { cacheHitUsd: 0.01, partialHitUsd: 0.02, cacheMissUsd: 0.04, ttlSeconds: 900 },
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
    case "prediction.evidence":
      return input.context?.ticker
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
  private x402Client: ReturnType<typeof createTerenoClient> | null;
  private readonly wal: PaymentWal;
  private readonly distribution: DistributionManifest;

  constructor(private readonly options: TerenoBridgeOptions) {
    this.baseUrl = options.config.terenoApiUrl.replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.prices = { ...FALLBACK_CATALOG_PRICES };
    this.wal = new PaymentWal(options.config.walDir);
    this.distribution =
      options.distribution ?? loadDistributionManifest(options.config.homeDir, {}, NAMI_CLIENT_VERSION);

    this.x402Client = options.intelSigner
      ? createTerenoClient({
          baseUrl: this.baseUrl,
          account: options.intelSigner.getAccountForTransport(),
          network: options.config.network,
          rpcUrl: options.config.baseRpcUrl,
          maxPriceUsd: options.config.maxPriceUsd,
        })
      : null;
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
    this.options.intelSigner = signer;
    this.x402Client = createTerenoClient({
      baseUrl: this.baseUrl,
      account: signer.getAccountForTransport(),
      network: this.options.config.network,
      rpcUrl: this.options.config.baseRpcUrl,
      maxPriceUsd: this.options.config.maxPriceUsd,
    });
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
      const body = (await response.json()) as {
        capabilities?: Array<{
          id?: string;
          constraints?: { ttlSeconds?: number };
          pricing?: { cacheHitUsd?: number; fingerprintHitUsd?: number; cacheMissUsd?: number };
        }>;
      };
      let updated = 0;
      for (const cap of body.capabilities ?? []) {
        if (!cap.id || !(cap.id in this.prices) || !cap.pricing) continue;
        const id = cap.id as CanonicalCapabilityId;
        const prev = this.prices[id];
        this.prices[id] = {
          cacheHitUsd: typeof cap.pricing.cacheHitUsd === "number" ? cap.pricing.cacheHitUsd : prev.cacheHitUsd,
          partialHitUsd:
            typeof cap.pricing.fingerprintHitUsd === "number"
              ? cap.pricing.fingerprintHitUsd
              : prev.partialHitUsd,
          cacheMissUsd:
            typeof cap.pricing.cacheMissUsd === "number" ? cap.pricing.cacheMissUsd : prev.cacheMissUsd,
          ttlSeconds:
            typeof cap.constraints?.ttlSeconds === "number" ? cap.constraints.ttlSeconds : prev.ttlSeconds,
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
  async fetchLaunches(): Promise<Record<string, unknown>> {
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/launches`), {
      headers: this.defaultHeaders(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Tereno /api/v1/launches failed (${response.status})`);
    return (await response.json()) as Record<string, unknown>;
  }

  /** Free list of open Γρίφος investigation quests (`GET /api/v1/quests`). */
  async fetchQuests(): Promise<Record<string, unknown>> {
    const response = await this.fetchImpl(this.withVia(`${this.baseUrl}/api/v1/quests`), {
      headers: this.defaultHeaders(),
      signal: AbortSignal.timeout(10_000),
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
   * Uses prepaid Base USDC key when configured, else Base USDC x402 via Intel Wallet.
   */
  async invokeCapability(
    input: NamiCapabilityInput,
    meta: InvokeMetadata,
  ): Promise<TerenoInvokeOutcome> {
    const tier = this.getPriceTier(input.capabilityId);
    const subject = subjectOf(input);
    const estimatedPriceUsd = tier.cacheMissUsd;

    const decision = this.options.policyGuard.evaluate({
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
      const headers = this.defaultHeaders({
        authorization: `Bearer ${prepaidToken}`,
        ...(req.body ? { "content-type": "application/json" } : {}),
      });
      const response = await this.fetchImpl(req.url, {
        method: req.method,
        headers,
        body: req.body,
        signal: AbortSignal.timeout(15_000),
      });
      const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) {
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

      this.options.policyGuard.markTurnCallExecuted(meta.turnId);
      this.options.policyGuard.markSubjectAudited(input.capabilityId, subject, tier.ttlSeconds);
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
    }

    // Path 2: Native Base USDC x402 v2 via Intel Wallet
    if (!this.x402Client) {
      return {
        ok: false,
        rail: "x402",
        paidUsd: 0,
        envelope: null,
        error:
          "No paid rail configured. Run `nami init` to create a local Base Intel Wallet, attach a prepaid `trno_live_...` key, or solve a Day-Zero Γρίφος quest (`nami quest`).",
      };
    }

    const pendingWal = this.options.intelSigner
      ? this.wal.recordPending({
          method: req.method,
          url: req.url,
          body: req.body,
          wallet: this.options.intelSigner.address,
          amountUsd: estimatedPriceUsd,
          paymentSignatureHeader: "[MANAGED_BY_TERENO_CLIENT_X402]",
        })
      : null;

    try {
      const buyResult = await this.x402Client.buy(req.url, {
        method: req.method,
        headers: this.defaultHeaders(req.body ? { "content-type": "application/json" } : {}),
        body: req.body,
      });
      const envelope = normalizeEnvelope(buyResult.data);
      if (pendingWal) {
        this.wal.markSettled(pendingWal.id, envelope.invocationId);
      }
      const billedUsd =
        envelope.cacheStatus === "hit"
          ? tier.cacheHitUsd
          : envelope.cacheStatus === "partial"
            ? tier.partialHitUsd
            : tier.cacheMissUsd;

      this.options.policyGuard.markTurnCallExecuted(meta.turnId);
      this.options.policyGuard.markSubjectAudited(input.capabilityId, subject, tier.ttlSeconds);
      this.options.ledger.record({
        type: "capability_spend",
        at: new Date().toISOString(),
        capabilityId: input.capabilityId,
        subject,
        cacheStatus: envelope.cacheStatus ?? "unknown",
        rail: "x402",
        listPriceUsd: billedUsd,
        netPaidUsd: billedUsd,
        creditAppliedUsd: 0,
        invocationId: envelope.invocationId,
        receiptUrl: envelope.receiptUrl ?? undefined,
      });

      return { ok: true, rail: "x402", paidUsd: billedUsd, envelope };
    } catch (err) {
      if (err instanceof TerenoPaymentPendingError) {
        return {
          ok: false,
          rail: "x402",
          paidUsd: 0,
          envelope: null,
          error: `Payment settlement pending (${err.message}). WAL envelope ${pendingWal?.id ?? "n/a"} retained; run \`nami recover\` — do NOT re-sign.`,
        };
      }
      if (pendingWal) {
        this.wal.markAborted(pendingWal.id);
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

  /** Signs EIP-712 AgentAction headers matching Tereno's agent-request-auth.ts domain. */
  async signedAgentHeaders(action: string, resource: string): Promise<Record<string, string>> {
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
    const decision = this.options.policyGuard.evaluate({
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

    const req = buildInvokeRequest(this.baseUrl, input, formatViaTag(this.distribution));
    const authHeaders = await this.signedAgentHeaders("capability_credit_invoke", input.capabilityId);
    const response = await this.fetchImpl(req.url, {
      method: req.method,
      headers: this.defaultHeaders({
        ...authHeaders,
        ...(req.body ? { "content-type": "application/json" } : {}),
      }),
      body: req.body,
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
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

    this.options.policyGuard.markTurnCallExecuted(meta.turnId);
    this.options.policyGuard.markSubjectAudited(input.capabilityId, subjectOf(input), tier.ttlSeconds);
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
  }

  /**
   * Zero-wallet, zero-USDC evaluation using Tereno's 1 free daily MCP check per IP.
   */
  async freeMcpEvaluate(
    input: NamiCapabilityInput,
    meta: InvokeMetadata,
  ): Promise<TerenoInvokeOutcome> {
    const decision = this.options.policyGuard.evaluate({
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
        : input.capabilityId === "prediction.evidence"
          ? {
              question: input.question,
              ...(input.market ? { market: input.market } : {}),
              ...(input.marketUrl ? { marketUrl: input.marketUrl } : {}),
              ...(input.context ? { context: input.context } : {}),
            }
          : { address: input.address };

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
      signal: AbortSignal.timeout(15_000),
    });

    const rpc = (await response.json().catch(() => ({}))) as {
      result?: { isError?: boolean; structuredContent?: Record<string, unknown>; content?: Array<{ text?: string }> };
      error?: { message?: string };
    };
    if (!response.ok || rpc.error || rpc.result?.isError) {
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
    this.options.policyGuard.markTurnCallExecuted(meta.turnId);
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
  }

  /** Claims a 2-hour Γρίφος quest lease (EIP-712 signed). */
  async claimQuest(questId: string): Promise<Record<string, unknown>> {
    const signer = this.options.intelSigner;
    if (!signer) throw new Error("Intel Wallet required to claim a Γρίφος quest.");
    const headers = await this.signedAgentHeaders("quest_claim", questId);
    const response = await this.fetchImpl(
      this.withVia(`${this.baseUrl}/api/v1/quests/${encodeURIComponent(questId)}/claim`),
      {
        method: "POST",
        headers: this.defaultHeaders({ ...headers, "content-type": "application/json" }),
        body: JSON.stringify({ wallet: signer.address }),
        signal: AbortSignal.timeout(10_000),
      },
    );
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) throw new Error(`Tereno quest claim failed (${response.status}): ${JSON.stringify(body)}`);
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
        signal: AbortSignal.timeout(15_000),
      },
    );
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) throw new Error(`Tereno quest submit failed (${response.status}): ${JSON.stringify(body)}`);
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
    return (await response.json()) as Record<string, unknown>;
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
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) throw new Error(`Tereno artifact publish failed (${response.status}): ${JSON.stringify(body)}`);
    return body;
  }

  /** Checks balance of a configured `trno_live_...` prepaid Base USDC key. */
  async checkPrepaidBalance(): Promise<Record<string, unknown> | null> {
    const token = this.options.prepaidToken?.trim();
    if (!token || !token.startsWith("trno_live_")) return null;
    const response = await this.fetchImpl(`${this.baseUrl}/api/v1/prepaid/balance`, {
      headers: this.defaultHeaders({ authorization: `Bearer ${token}` }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    return (await response.json()) as Record<string, unknown>;
  }
}
