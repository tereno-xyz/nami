import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { dirname } from "node:path";
import { createPublicClient, http, parseAbi, type Address } from "viem";
import { base, baseSepolia } from "viem/chains";

/**
 * NAMI's Trust: a public score she cannot give herself and nobody can buy.
 *
 * Source: the ERC-8004 Reputation Registry on Base. Every week Tereno, the
 * validator, writes one feedback for NAMI's agentId under tag1 "tereno.quests"
 * / tag2 "weekly.passrate", valued at the share of her quest work it verified
 * that week (0..100). getSummary filtered by Tereno's attester address returns
 * the average weekly pass rate and the number of weeks.
 *
 * Trust 0..1000 = average pass rate x 10, scaled by how long the record is:
 * full weight after TRUST_FULL_WEEKS weeks. So a perfect first week is 125,
 * and a high score always means many weeks of verified work.
 *
 * Nothing here writes on chain, spends, or changes a verdict. XP and wardrobe
 * never feed Trust; the rule is "you can buy looks, never Trust".
 */

export const TRUST_TAG1 = "tereno.quests";
export const TRUST_TAG2 = "weekly.passrate";
export const TRUST_FULL_WEEKS = 8;
export const TRUST_MAX = 1000;

/** ERC-8004 Reputation Registry (singleton deployments). */
export const REPUTATION_REGISTRY: Record<"eip155:8453" | "eip155:84532", Address> = {
  "eip155:8453": "0x8004BAa17C55a88189AE136b182e5fdA19dE9b63",
  "eip155:84532": "0x8004B663056A597Dffe9eCcC1965A193B7388713",
};

/** ERC-8004 Identity Registry (ERC-721: one token per agent). */
export const IDENTITY_REGISTRY: Record<"eip155:8453" | "eip155:84532", Address> = {
  "eip155:8453": "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
  "eip155:84532": "0x8004A818BFB912233c491871b3d84c89A494BD9e",
};

const EXPLORER: Record<"eip155:8453" | "eip155:84532", string> = {
  "eip155:8453": "https://basescan.org",
  "eip155:84532": "https://sepolia.basescan.org",
};

const REPUTATION_ABI = parseAbi([
  "function getSummary(uint256 agentId, address[] clientAddresses, string tag1, string tag2) view returns (uint64 count, int128 summaryValue, uint8 summaryValueDecimals)",
]);

/** How long a chain read is reused before reading again. Attestations land weekly. */
const CACHE_MS = 6 * 60 * 60 * 1000;

export type TrustTier = "new" | "building" | "trusted" | "proven";

export interface TrustSummary {
  weeks: number;
  avgPassRatePct: number;
  readAt: string;
}

export type TrustStatus =
  | "no_identity"   // NAMI has no ERC-8004 agentId yet
  | "no_validator"  // the Tereno attester address is not configured
  | "unreadable"    // chain read failed; last good value (if any) is shown
  | "unrated"       // identity exists, no weekly feedback yet
  | "rated";

export interface TrustView {
  status: TrustStatus;
  score: number;
  max: number;
  tier: TrustTier;
  tierName: string;
  weeks: number;
  fullWeeks: number;
  avgPassRatePct: number | null;
  agentId: string | null;
  agentIdSource: "config" | "tereno" | null;
  network: "eip155:8453" | "eip155:84532";
  attester: string | null;
  registry: Address;
  registryUrl: string;
  identityUrl: string | null;
  readAt: string | null;
  checkedIdentityAt: string | null;
  wallet: string | null;
  /** Plain text for the Profile card. */
  note: string;
}

const TIER_NAMES: Record<TrustTier, string> = { new: "New", building: "Building", trusted: "Trusted", proven: "Proven" };

export function trustScore(avgPassRatePct: number, weeks: number): number {
  if (!(weeks > 0) || !Number.isFinite(avgPassRatePct)) return 0;
  const rate = Math.max(0, Math.min(100, avgPassRatePct));
  return Math.round(rate * 10 * Math.min(1, weeks / TRUST_FULL_WEEKS));
}

export function trustTier(score: number): TrustTier {
  if (score >= 750) return "proven";
  if (score >= 500) return "trusted";
  if (score >= 250) return "building";
  return "new";
}

export function parseAgentId(raw: unknown): string | null {
  const s = typeof raw === "string" ? raw.trim() : typeof raw === "number" ? String(raw) : "";
  return /^\d{1,30}$/.test(s) ? String(BigInt(s)) : null;
}

export function parseAddress(raw: unknown): Address | null {
  const s = typeof raw === "string" ? raw.trim() : "";
  return /^0x[0-9a-fA-F]{40}$/.test(s) ? (s.toLowerCase() as Address) : null;
}

export type SummaryReader = (input: {
  network: "eip155:8453" | "eip155:84532";
  rpcUrl: string;
  agentId: string;
  attester: Address;
}) => Promise<{ weeks: number; avgPassRatePct: number }>;

export const readSummaryOnChain: SummaryReader = async ({ network, rpcUrl, agentId, attester }) => {
  const client = createPublicClient({
    chain: network === "eip155:8453" ? base : baseSepolia,
    transport: http(rpcUrl, { timeout: 12_000 }),
  });
  const [count, summaryValue, decimals] = await client.readContract({
    address: REPUTATION_REGISTRY[network],
    abi: REPUTATION_ABI,
    functionName: "getSummary",
    args: [BigInt(agentId), [attester], TRUST_TAG1, TRUST_TAG2],
  });
  const weeks = Number(count);
  // summaryValue is the average of the values written (Tereno reads it the same way).
  const avg = weeks > 0 ? Number(summaryValue) / 10 ** Number(decimals) : 0;
  return { weeks, avgPassRatePct: Math.max(0, Math.min(100, avg)) };
};

export type IdentityLookup = (input: { terenoApiUrl: string; wallet: Address }) => Promise<
  { status: "registered"; agentId: string } | { status: "pending" | "not_registered" }
>;

/** Free lookup on Tereno: never pays, never mints. Tereno grants the identity by itself after verified work. */
export function terenoIdentityLookup(fetchImpl: typeof fetch = fetch): IdentityLookup {
  return async ({ terenoApiUrl, wallet }) => {
    const url = `${terenoApiUrl.replace(/\/+$/, "")}/api/v1/agents/register?wallet=${wallet}`;
    const res = await fetchImpl(url, { method: "GET", headers: { accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Tereno answered ${res.status}`);
    const body = (await res.json()) as { status?: string; agentId?: unknown };
    const agentId = parseAgentId(body.agentId);
    if (body.status === "registered" && agentId) return { status: "registered", agentId };
    return { status: body.status === "pending" ? "pending" : "not_registered" };
  };
}

interface TrustRecord {
  version: 1;
  /** agentId found through Tereno's free lookup (config NAMI_ERC8004_AGENT_ID wins). */
  agentId: string | null;
  checkedIdentityAt: string | null;
  identityState: "registered" | "pending" | "not_registered" | null;
  /** Last good chain read, keyed by agentId+attester so a config change never shows stale numbers. */
  summary: (TrustSummary & { key: string }) | null;
}

function emptyRecord(): TrustRecord {
  return { version: 1, agentId: null, checkedIdentityAt: null, identityState: null, summary: null };
}

export interface TrustContext {
  network: "eip155:8453" | "eip155:84532";
  rpcUrl: string;
  terenoApiUrl: string;
  wallet: Address | null;
  configAgentId: string | null;
  attester: Address | null;
}

export class TrustStore {
  private record: TrustRecord;
  private inflight: Promise<void> | null = null;
  private lastError: string | null = null;

  constructor(
    private readonly path: string,
    private readonly reader: SummaryReader = readSummaryOnChain,
    private readonly lookup: IdentityLookup = terenoIdentityLookup(),
  ) {
    this.record = this.load();
  }

  private agentFor(ctx: TrustContext): { agentId: string | null; source: TrustView["agentIdSource"] } {
    if (ctx.configAgentId) return { agentId: ctx.configAgentId, source: "config" };
    if (this.record.agentId) return { agentId: this.record.agentId, source: "tereno" };
    return { agentId: null, source: null };
  }

  /** Reads the chain when the cached value is missing or old. Never throws. */
  async refresh(ctx: TrustContext, opts: { force?: boolean; now?: Date } = {}): Promise<void> {
    const { agentId } = this.agentFor(ctx);
    if (!agentId || !ctx.attester) return;
    const key = `${ctx.network}:${agentId}:${ctx.attester}`;
    const now = opts.now ?? new Date();
    const fresh = this.record.summary?.key === key && now.getTime() - Date.parse(this.record.summary.readAt) < CACHE_MS;
    if (fresh && !opts.force) return;
    if (this.inflight) return this.inflight;
    this.inflight = (async () => {
      try {
        const s = await this.reader({ network: ctx.network, rpcUrl: ctx.rpcUrl, agentId, attester: ctx.attester! });
        this.record.summary = { key, weeks: s.weeks, avgPassRatePct: s.avgPassRatePct, readAt: now.toISOString() };
        this.lastError = null;
        this.save();
      } catch (error) {
        this.lastError = error instanceof Error ? error.message.slice(0, 160) : "read failed";
      } finally {
        this.inflight = null;
      }
    })();
    return this.inflight;
  }

  /** Asks Tereno (free) whether it has granted NAMI's wallet an identity yet. */
  async checkIdentity(ctx: TrustContext, now = new Date()): Promise<{ ok: true; state: TrustRecord["identityState"] } | { ok: false; error: string }> {
    if (!ctx.wallet) return { ok: false, error: "Set up NAMI's work wallet first (Settings → Wallets)." };
    try {
      const res = await this.lookup({ terenoApiUrl: ctx.terenoApiUrl, wallet: ctx.wallet });
      this.record.checkedIdentityAt = now.toISOString();
      this.record.identityState = res.status;
      if (res.status === "registered") this.record.agentId = res.agentId;
      this.save();
      if (res.status === "registered") await this.refresh(ctx, { force: true, now });
      return { ok: true, state: res.status };
    } catch (error) {
      return { ok: false, error: `Could not reach Tereno: ${error instanceof Error ? error.message.slice(0, 120) : "unknown error"}` };
    }
  }

  view(ctx: TrustContext): TrustView {
    const { agentId, source } = this.agentFor(ctx);
    const explorer = EXPLORER[ctx.network];
    const registry = REPUTATION_REGISTRY[ctx.network];
    const key = agentId && ctx.attester ? `${ctx.network}:${agentId}:${ctx.attester}` : null;
    const summary = key && this.record.summary?.key === key ? this.record.summary : null;
    const weeks = summary?.weeks ?? 0;
    const avg = summary && weeks > 0 ? summary.avgPassRatePct : null;
    const score = avg === null ? 0 : trustScore(avg, weeks);
    const tier = trustTier(score);

    let status: TrustStatus;
    let note: string;
    if (!agentId) {
      status = "no_identity";
      note = this.record.identityState === "pending"
        ? "Tereno is finishing NAMI's onchain identity. Check again in a few minutes."
        : "NAMI has no onchain identity yet. Tereno grants one for free after 5 quests it has verified. No fee, nothing to sign.";
    } else if (!ctx.attester) {
      status = "no_validator";
      note = "Set NAMI_TRUST_ATTESTER to Tereno's attester address so NAMI only counts what Tereno signed.";
    } else if (!summary) {
      status = this.lastError ? "unreadable" : "unrated";
      note = this.lastError ? "Could not read Base right now. Trying again soon." : "Reading Base…";
    } else if (weeks === 0) {
      status = "unrated";
      note = "Identity is live. Tereno writes the first weekly score after a week with at least 3 quests.";
    } else {
      status = this.lastError ? "unreadable" : "rated";
      note = weeks < TRUST_FULL_WEEKS
        ? `${weeks} of ${TRUST_FULL_WEEKS} weeks on record. Trust reaches full weight at ${TRUST_FULL_WEEKS} weeks.`
        : `${weeks} weeks on record. Written by Tereno, readable by anyone on Base.`;
    }

    return {
      status,
      score,
      max: TRUST_MAX,
      tier,
      tierName: TIER_NAMES[tier],
      weeks,
      fullWeeks: TRUST_FULL_WEEKS,
      avgPassRatePct: avg === null ? null : Math.round(avg * 10) / 10,
      agentId,
      agentIdSource: source,
      network: ctx.network,
      attester: ctx.attester,
      registry,
      registryUrl: `${explorer}/address/${registry}#readContract`,
      identityUrl: agentId ? `${explorer}/nft/${IDENTITY_REGISTRY[ctx.network]}/${agentId}` : null,
      readAt: summary?.readAt ?? null,
      checkedIdentityAt: this.record.checkedIdentityAt,
      wallet: ctx.wallet,
      note,
    };
  }

  private load(): TrustRecord {
    if (!existsSync(this.path)) return emptyRecord();
    try {
      const raw = JSON.parse(readFileSync(this.path, "utf8")) as Partial<TrustRecord>;
      const rec = emptyRecord();
      rec.agentId = parseAgentId(raw.agentId);
      if (typeof raw.checkedIdentityAt === "string" && Number.isFinite(Date.parse(raw.checkedIdentityAt))) rec.checkedIdentityAt = raw.checkedIdentityAt;
      if (raw.identityState === "registered" || raw.identityState === "pending" || raw.identityState === "not_registered") rec.identityState = raw.identityState;
      const s = raw.summary;
      if (s && typeof s.key === "string" && Number.isInteger(s.weeks) && s.weeks >= 0 && Number.isFinite(s.avgPassRatePct)
        && typeof s.readAt === "string" && Number.isFinite(Date.parse(s.readAt))) {
        rec.summary = { key: s.key, weeks: s.weeks, avgPassRatePct: Math.max(0, Math.min(100, s.avgPassRatePct)), readAt: s.readAt };
      }
      return rec;
    } catch {
      return emptyRecord();
    }
  }

  private save(): void {
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 });
    const tmp = `${this.path}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.record, null, 2) + "\n", { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, this.path);
  }
}
