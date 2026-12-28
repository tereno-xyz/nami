import type { EconomicConfig } from "@tereno/nami-economics";
import type { InvokeMetadata, TerenoBridge, TerenoInvokeOutcome } from "@tereno/nami-tereno-bridge";
import { createPublicClient, getAddress, http, isAddress, keccak256, parseAbi, type Address, type Hex } from "viem";
import { base, baseSepolia } from "viem/chains";
import {
  combineVerdicts,
  type DiscoveredOpportunity,
  type EligibilityStatus,
  type MarketAdapter,
  type MarketAuditReport,
} from "./types.js";

const EIP1967_IMPL_SLOT =
  "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc" as Hex;
const EIP1967_BEACON_SLOT =
  "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50" as Hex;

const PAUSED_ABI = parseAbi(["function paused() view returns (bool)"]);

const RISK_SELECTORS = new Map<string, string>([
  ["40c10f19", "mint_selector"],
  ["f9f92be4", "blacklist_selector"],
  ["8456cb59", "pause_selector"],
  ["e47d6060", "is_blacklisted_selector"],
  ["3bbac579", "is_bot_selector"],
]);

/**
 * Lightweight EVM bytecode scanner that properly skips PUSH1..PUSH32 immediate
 * data (avoiding false positives in metadata/constants) while detecting:
 * - EIP-1167 minimal proxy clones
 * - DELEGATECALL (0xf4), CALLCODE (0xf2), SELFDESTRUCT (0xff)
 * - PUSH4 dispatch selectors matching RISK_SELECTORS
 */
function scanEvmBytecode(cleanHex: string): {
  detectedRiskSelectors: string[];
  hasDelegatecall: boolean;
  hasSelfdestruct: boolean;
  isEip1167Clone: boolean;
} {
  const hex = cleanHex.startsWith("0x") ? cleanHex.slice(2).toLowerCase() : cleanHex.toLowerCase();
  const isEip1167Clone = hex.startsWith("363d3d373d3d3d363d73") && hex.includes("5af43d82803e903d91602b57fd5bf3");

  const bytes = Buffer.from(hex, "hex");
  // Strip trailing Solidity CBOR metadata if well-formed
  let codeEnd = bytes.length;
  if (bytes.length >= 2) {
    const metaLen = (bytes[bytes.length - 2]! << 8) | bytes[bytes.length - 1]!;
    if (metaLen > 0 && metaLen + 2 < bytes.length && bytes[bytes.length - 2 - metaLen] === 0xa2) {
      codeEnd = bytes.length - 2 - metaLen;
    }
  }

  const flags = new Set<string>();
  let hasDelegatecall = isEip1167Clone;
  let hasSelfdestruct = false;

  for (let i = 0; i < codeEnd; ) {
    const op = bytes[i]!;
    if (op === 0xf4 || op === 0xf2) {
      hasDelegatecall = true;
      i += 1;
      continue;
    }
    if (op === 0xff) {
      hasSelfdestruct = true;
      i += 1;
      continue;
    }
    if (op >= 0x60 && op <= 0x7f) {
      const pushBytes = op - 0x5f;
      if (op === 0x63 && i + 4 < codeEnd) {
        const sel = bytes.subarray(i + 1, i + 5).toString("hex");
        const flag = RISK_SELECTORS.get(sel);
        if (flag) flags.add(flag);
      }
      i += 1 + pushBytes;
      continue;
    }
    i += 1;
  }

  if (isEip1167Clone) flags.add("eip1167_minimal_proxy");
  if (hasDelegatecall) flags.add("delegatecall_opcode");
  if (hasSelfdestruct) flags.add("selfdestruct_opcode");

  return {
    detectedRiskSelectors: [...flags],
    hasDelegatecall,
    hasSelfdestruct,
    isEip1167Clone,
  };
}

export interface BaseAuditInput {
  address: string;
  mode?: "launch" | "contract" | "holders" | "full";
  useFreeTrial?: boolean;
  useCredit?: boolean;
}

export interface LocalContractInspection {
  address: Address;
  computedAtBlock: number;
  isContract: boolean;
  bytecodeBytes: number;
  bytecodeHash: Hex | null;
  eip1967Implementation: Address | null;
  paused: boolean | null;
  detectedRiskSelectors: string[];
  verdict: "allow" | "review" | "block";
}

/**
 * Operator-local `byo_compute` Base contract inspector (Option B + D).
 * Pins all RPC reads to the same blockNumber, disassembles bytecode properly,
 * and fails closed on storage read errors.
 */
export async function inspectContractBytecodeLocally(params: {
  address: string;
  rpcUrl: string;
  network?: "eip155:8453" | "eip155:84532";
}): Promise<LocalContractInspection> {
  if (!isAddress(params.address)) {
    throw new Error(`Invalid Base address: ${params.address}`);
  }
  const address = getAddress(params.address);
  const chain = params.network === "eip155:84532" ? baseSepolia : base;
  const client = createPublicClient({ chain, transport: http(params.rpcUrl, { timeout: 12_000 }) });

  // Pin all reads to a consistent block snapshot
  const blockNumber = await client.getBlockNumber();
  const [bytecode, implRes, beaconRes] = await Promise.all([
    client.getCode({ address, blockNumber }),
    client
      .getStorageAt({ address, slot: EIP1967_IMPL_SLOT, blockNumber })
      .then((v) => ({ ok: true as const, value: v }))
      .catch(() => ({ ok: false as const, value: undefined })),
    client
      .getStorageAt({ address, slot: EIP1967_BEACON_SLOT, blockNumber })
      .then((v) => ({ ok: true as const, value: v }))
      .catch(() => ({ ok: false as const, value: undefined })),
  ]);

  const cleanCode = bytecode && bytecode !== "0x" ? bytecode : null;
  const bytecodeBytes = cleanCode ? (cleanCode.length - 2) / 2 : 0;
  const bytecodeHash = cleanCode ? keccak256(cleanCode) : null;

  let eip1967Implementation: Address | null = null;
  if (implRes.ok && implRes.value && /^0x[0-9a-fA-F]{64}$/.test(implRes.value)) {
    const candidate = `0x${implRes.value.slice(-40)}`;
    if (candidate !== "0x0000000000000000000000000000000000000000" && isAddress(candidate)) {
      eip1967Implementation = getAddress(candidate);
    }
  }
  const hasBeacon =
    beaconRes.ok &&
    beaconRes.value &&
    /^0x[0-9a-fA-F]{64}$/.test(beaconRes.value) &&
    `0x${beaconRes.value.slice(-40)}` !== "0x0000000000000000000000000000000000000000";

  let paused: boolean | null = null;
  if (cleanCode) {
    try {
      paused = await client.readContract({ address, abi: PAUSED_ABI, functionName: "paused", blockNumber });
    } catch {
      paused = null;
    }
  }

  const scan = cleanCode
    ? scanEvmBytecode(cleanCode)
    : { detectedRiskSelectors: [], hasDelegatecall: false, hasSelfdestruct: false, isEip1167Clone: false };
  const detectedRiskSelectors = [...scan.detectedRiskSelectors];
  if (hasBeacon) detectedRiskSelectors.push("eip1967_beacon_proxy");
  if (!implRes.ok || !beaconRes.ok) detectedRiskSelectors.push("storage_read_failed");

  // Static local inspection never asserts full safety ("allow") without dynamic exit simulation:
  // block if EOA/paused/selfdestruct; otherwise "review" (fail-closed)
  const verdict: "allow" | "review" | "block" =
    !cleanCode || paused === true || scan.hasSelfdestruct ? "block" : "review";

  return {
    address,
    computedAtBlock: Number(blockNumber),
    isContract: Boolean(cleanCode),
    bytecodeBytes,
    bytecodeHash,
    eip1967Implementation,
    paused,
    detectedRiskSelectors,
    verdict,
  };
}

export class BaseAdapter implements MarketAdapter<BaseAuditInput> {
  readonly id = "base" as const;
  readonly name = "Base Mainnet (DeFi & Launches)";

  constructor(
    private readonly config: EconomicConfig,
    private readonly bridge: TerenoBridge,
  ) {}

  async checkEligibility(): Promise<EligibilityStatus> {
    const executionAllowed =
      this.config.executionEnabled && !this.config.dryRun && Boolean(this.config.tradeWalletAddress);
    return {
      venue: "base",
      readAllowed: true,
      executionAllowed,
      reason: executionAllowed
        ? "Base read/audit and dedicated trade wallet execution enabled."
        : "Base read/audit active; execution disabled (dry-run or NAMI_EXECUTION_ENABLED=false).",
    };
  }

  async discover(_query?: string, limit = 10): Promise<DiscoveredOpportunity[]> {
    const feed = await this.bridge.fetchLaunches();
    const rawItems = Array.isArray(feed.launches)
      ? feed.launches
      : Array.isArray(feed.items)
        ? feed.items
        : [];

    return rawItems.slice(0, limit).map((item, idx) => {
      const rec = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      const address = String(rec.address ?? rec.tokenAddress ?? "");
      // The live feed nests the result under `check`; older feeds kept it at the top level.
      const check = (rec.check && typeof rec.check === "object" ? rec.check : rec) as Record<string, unknown>;
      const symbol = typeof check.symbol === "string" ? check.symbol : address.slice(0, 10);
      const verdict =
        check.verdict === "allow" || check.verdict === "review" || check.verdict === "block"
          ? check.verdict
          : undefined;
      return {
        venue: "base",
        id: String(rec.id ?? address ?? `launch-${idx}`),
        title: `${symbol} (${address.slice(0, 8)}…${address.slice(-4)})`,
        subject: address,
        verdict,
        metrics: rec,
      };
    });
  }

  async audit(input: BaseAuditInput, meta: InvokeMetadata): Promise<MarketAuditReport> {
    if (!isAddress(input.address)) {
      throw new Error(`Invalid Base contract/token address: ${input.address}`);
    }
    const address = getAddress(input.address);
    const mode = input.mode ?? "launch";
    const capIds =
      mode === "full"
        ? (["token.launch.guard", "token.holders.guard", "contract.guard"] as const)
        : mode === "holders"
          ? (["token.holders.guard"] as const)
          : mode === "contract"
            ? (["contract.guard"] as const)
            : (["token.launch.guard"] as const);

    const checks: Array<{ capabilityId: string; outcome: TerenoInvokeOutcome }> = [];
    const verdicts: Array<"allow" | "review" | "block" | "unavailable"> = [];
    const reasonCodes = new Set<string>();
    const receiptUrls: string[] = [];
    const limitations = new Set<string>();
    let totalPaidUsd = 0;

    for (const capabilityId of capIds) {
      const outcome = input.useFreeTrial
        ? await this.bridge.freeMcpEvaluate({ capabilityId, address }, meta)
        : input.useCredit
          ? await this.bridge.invokeWithCredit({ capabilityId, address }, meta)
          : await this.bridge.invokeCapability({ capabilityId, address }, meta);

      checks.push({ capabilityId, outcome });
      totalPaidUsd += outcome.paidUsd;
      if (outcome.ok && outcome.envelope) {
        verdicts.push(outcome.envelope.verdict);
        for (const code of outcome.envelope.reasonCodes) reasonCodes.add(code);
        if (outcome.envelope.receiptUrl) receiptUrls.push(outcome.envelope.receiptUrl);
        for (const lim of outcome.envelope.limitations ?? []) limitations.add(lim);
      } else {
        verdicts.push(this.config.failMode === "closed" ? "block" : "unavailable");
        if (outcome.policyReasonCode) reasonCodes.add(outcome.policyReasonCode);
        if (outcome.error) limitations.add(outcome.error);
      }
    }

    return {
      venue: "base",
      subject: address,
      overallVerdict: combineVerdicts(verdicts),
      reasonCodes: [...reasonCodes],
      totalPaidUsd: Number(totalPaidUsd.toFixed(6)),
      checks,
      receiptUrls,
      limitations: [...limitations],
      eligibility: await this.checkEligibility(),
    };
  }
}
