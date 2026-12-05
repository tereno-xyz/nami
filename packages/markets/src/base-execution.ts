import type {
  ChannelOrigin,
  EconomicConfig,
  NamiNetwork,
  PolicyDecision,
  PolicyGuard,
  SignerHandle,
} from "@tereno/nami-economics";
import {
  encodeFunctionData,
  getAddress,
  isAddress,
  parseAbi,
  type Address,
  type Hex,
} from "viem";
import type { MarketAuditReport } from "./types.js";

/** Live Base mainnet ERC-7579 TerenoGuardHook deployment (block 59617757). */
export const TERENO_GUARD_HOOK_BASE_MAINNET =
  "0xb1868D565520Be845Ce930F877494A8a94351D1B" as const satisfies Address;

/** Canonical Base mainnet Uniswap V3 SwapRouter02 & USDC addresses. */
export const BASE_UNISWAP_V3_ROUTER =
  "0x2626664c2603336E57B271c5C0b26F421741e481" as const satisfies Address;
export const BASE_USDC_ADDRESS =
  "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const satisfies Address;

export const BASE_SEPOLIA_UNISWAP_V3_ROUTER =
  "0x94cC0AaC535CCDB3C01d6787D6413C739ae12bc4" as const satisfies Address;
export const BASE_SEPOLIA_USDC_ADDRESS =
  "0x036CbD53842c5426634e7929541eC2318f3dCF7e" as const satisfies Address;

const VALID_UNISWAP_V3_FEES = new Set([100, 500, 3000, 10000]);
const DEFAULT_SWAP_DEADLINE_SECONDS = 120;
const MAX_SWAP_DEADLINE_SECONDS = 600;
const MAX_REPORT_AGE_MS = 10 * 60 * 1000;

function addressesForNetwork(network: NamiNetwork): { usdc: Address; router: Address } {
  if (network === "eip155:84532") {
    return { usdc: BASE_SEPOLIA_USDC_ADDRESS, router: BASE_SEPOLIA_UNISWAP_V3_ROUTER };
  }
  return { usdc: BASE_USDC_ADDRESS, router: BASE_UNISWAP_V3_ROUTER };
}

const ERC20_APPROVE_ABI = parseAbi([
  "function approve(address spender, uint256 amount) external returns (bool)",
]);

const SWAP_ROUTER_ABI = parseAbi([
  "function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params) external payable returns (uint256 amountOut)",
  "function multicall(uint256 deadline, bytes[] data) external payable returns (bytes[] results)",
]);

const TERENO_GUARD_HOOK_ABI = parseAbi([
  "function submitVerdictProof((string invocationId, string capabilityId, string subject, string verdict, uint256 validUntilBlock, uint256 computedAtBlock, string inputHash, uint256 timestamp) proof, bytes signature) external",
]);

export interface TerenoVerdictProofPayload {
  invocationId: string;
  capabilityId: string;
  subject: string;
  verdict: string;
  validUntilBlock: bigint;
  computedAtBlock: bigint;
  inputHash: string;
  timestamp: bigint;
}

export interface GuardedSwapRequest {
  tokenOut: Address;
  amountInUsdc: number;
  minAmountOutUnits: bigint;
  poolFee?: number;
  deadlineSeconds?: number;
  auditReport: MarketAuditReport;
  humanApproved: boolean;
  turnId: string;
  origin?: ChannelOrigin;
  recursionDepth?: number;
  geoEligible?: boolean;
}

export interface GuardedSwapPlan {
  allowed: boolean;
  dryRun: boolean;
  policyDecision: PolicyDecision;
  tradeWallet?: Address;
  approveTx?: { to: Address; data: Hex };
  swapTx?: { to: Address; data: Hex };
  erc7579ProofTx?: { to: Address; data: Hex };
  note: string;
}

/**
 * Encodes exact-amount ERC-20 approval calldata (never unlimited maxUint256).
 */
export function encodeExactApproveCalldata(spender: Address, amountUnits: bigint): Hex {
  if (amountUnits <= 0n) throw new Error("Approval amount must be positive");
  return encodeFunctionData({
    abi: ERC20_APPROVE_ABI,
    functionName: "approve",
    args: [getAddress(spender), amountUnits],
  });
}

/**
 * Encodes deadline-protected Uniswap V3 SwapRouter02 multicall(deadline, [exactInputSingle]) calldata.
 */
export function encodeBaseSwapCalldata(params: {
  tokenIn: Address;
  tokenOut: Address;
  fee: number;
  recipient: Address;
  amountInUnits: bigint;
  amountOutMinimumUnits: bigint;
  deadlineUnixSec?: bigint;
}): Hex {
  if (params.amountInUnits <= 0n) {
    throw new Error("Swap amountInUnits must be positive");
  }
  if (params.amountOutMinimumUnits <= 0n) {
    throw new Error("Swap amountOutMinimumUnits must be > 0 to protect against MEV sandwich attacks");
  }
  if (!VALID_UNISWAP_V3_FEES.has(params.fee)) {
    throw new Error(`Invalid Uniswap V3 pool fee tier: ${params.fee}`);
  }
  const inner = encodeFunctionData({
    abi: SWAP_ROUTER_ABI,
    functionName: "exactInputSingle",
    args: [
      {
        tokenIn: getAddress(params.tokenIn),
        tokenOut: getAddress(params.tokenOut),
        fee: params.fee,
        recipient: getAddress(params.recipient),
        amountIn: params.amountInUnits,
        amountOutMinimum: params.amountOutMinimumUnits,
        sqrtPriceLimitX96: 0n,
      },
    ],
  });
  const deadline =
    params.deadlineUnixSec ?? BigInt(Math.floor(Date.now() / 1000) + DEFAULT_SWAP_DEADLINE_SECONDS);
  return encodeFunctionData({
    abi: SWAP_ROUTER_ABI,
    functionName: "multicall",
    args: [deadline, [inner]],
  });
}

/**
 * Encodes a `submitVerdictProof(proof, signature)` batch call for Base mainnet's
 * live ERC-7579 `TerenoGuardHook` (`0xb1868D565520Be845Ce930F877494A8a94351D1B`).
 */
export function encodeErc7579VerdictProofCalldata(
  proof: TerenoVerdictProofPayload,
  signature: Hex,
): { to: Address; data: Hex } {
  return {
    to: TERENO_GUARD_HOOK_BASE_MAINNET,
    data: encodeFunctionData({
      abi: TERENO_GUARD_HOOK_ABI,
      functionName: "submitVerdictProof",
      args: [proof, signature],
    }),
  };
}

function extractProofFromReport(
  report: MarketAuditReport,
  expectedSubject: Address,
): { to: Address; data: Hex } | undefined {
  for (const check of report.checks) {
    const rawProof = check.outcome.envelope?.proof;
    if (!rawProof || typeof rawProof !== "object") continue;
    const p = rawProof as Record<string, unknown>;
    const sig = typeof p.signature === "string" && p.signature.startsWith("0x") ? (p.signature as Hex) : null;
    const msg = (p.message && typeof p.message === "object" ? p.message : p) as Record<string, unknown>;
    if (
      sig &&
      typeof msg.invocationId === "string" &&
      typeof msg.capabilityId === "string" &&
      typeof msg.subject === "string" &&
      msg.subject.toLowerCase() === expectedSubject.toLowerCase() &&
      msg.verdict === "allow" &&
      typeof msg.inputHash === "string" &&
      msg.validUntilBlock !== undefined &&
      msg.computedAtBlock !== undefined &&
      msg.timestamp !== undefined
    ) {
      try {
        return encodeErc7579VerdictProofCalldata(
          {
            invocationId: msg.invocationId,
            capabilityId: msg.capabilityId,
            subject: msg.subject,
            verdict: msg.verdict,
            validUntilBlock: BigInt(String(msg.validUntilBlock)),
            computedAtBlock: BigInt(String(msg.computedAtBlock)),
            inputHash: msg.inputHash,
            timestamp: BigInt(String(msg.timestamp)),
          },
          sig,
        );
      } catch {
        continue;
      }
    }
  }
  return undefined;
}

function isAuditReportValidForToken(report: MarketAuditReport, tokenOut: Address): { ok: boolean; reason?: string } {
  if (report.venue !== "base") {
    return { ok: false, reason: `Audit report venue "${report.venue}" does not match "base".` };
  }
  if (!report.subject || report.subject.toLowerCase() !== tokenOut.toLowerCase()) {
    return { ok: false, reason: "Audit report subject does not match requested tokenOut address." };
  }
  // Check observedAt freshness if present on any check envelope
  const nowMs = Date.now();
  for (const check of report.checks) {
    const observedAt = check.outcome.envelope?.observedAt;
    if (observedAt) {
      const ts = Date.parse(observedAt);
      if (!Number.isFinite(ts) || nowMs - ts > MAX_REPORT_AGE_MS) {
        return { ok: false, reason: "Audit report is stale; re-run verification before swap." };
      }
    }
  }
  return { ok: true };
}

/**
 * Deterministic Base swap guard.
 * - Requires dedicated `tradeSigner` (role="trade") separate from `intelSigner`
 * - Requires fresh Base Tereno `verdict === "allow"` bound to `tokenOut` (fail-closed)
 * - Enforces non-zero slippage protection (`minAmountOutUnits > 0n`) and SwapRouter02 deadline
 * - Defaults to `DRY_RUN=true` (builds exact calldata without broadcasting)
 */
export class BaseGuardedExecutor {
  constructor(
    private readonly config: EconomicConfig,
    private readonly policyGuard: PolicyGuard,
    private readonly tradeSigner?: SignerHandle,
  ) {
    if (tradeSigner) {
      if (
        config.intelWalletAddress &&
        tradeSigner.address.toLowerCase() === config.intelWalletAddress.toLowerCase()
      ) {
        throw new Error("SECURITY VIOLATION: BaseGuardedExecutor tradeSigner cannot match intelWalletAddress");
      }
      if (tradeSigner.role !== "trade") {
        throw new Error(
          `SECURITY VIOLATION: BaseGuardedExecutor requires a "trade" role signer (got "${tradeSigner.role}")`,
        );
      }
    }
  }

  prepareGuardedSwap(request: GuardedSwapRequest): GuardedSwapPlan {
    if (!isAddress(request.tokenOut)) {
      throw new Error(`Invalid tokenOut address: ${request.tokenOut}`);
    }
    const tokenOut = getAddress(request.tokenOut);
    const poolFee = request.poolFee ?? 3000;
    if (!VALID_UNISWAP_V3_FEES.has(poolFee)) {
      throw new Error(`Invalid Uniswap V3 pool fee tier: ${poolFee}`);
    }
    if (request.minAmountOutUnits <= 0n) {
      throw new Error("minAmountOutUnits must be > 0n to prevent MEV sandwich loss");
    }

    const reportBinding = isAuditReportValidForToken(request.auditReport, tokenOut);
    const effectiveVerdict = reportBinding.ok ? request.auditReport.overallVerdict : "block";

    const decision = this.policyGuard.evaluate({
      kind: "financial_execution",
      venue: "base",
      action: "uniswap_v3_swap",
      subject: tokenOut,
      notionalUsd: request.amountInUsdc,
      terenoVerdict: effectiveVerdict,
      terenoReceiptId: request.auditReport.receiptUrls[0],
      geoEligible: request.geoEligible ?? true,
      humanApproved: request.humanApproved,
      origin: request.origin ?? "cli",
      turnId: request.turnId,
      recursionDepth: request.recursionDepth ?? 0,
    });

    const netAddrs = addressesForNetwork(this.config.network);
    const deadlineSec = Math.min(
      MAX_SWAP_DEADLINE_SECONDS,
      Math.max(30, Math.floor(request.deadlineSeconds ?? DEFAULT_SWAP_DEADLINE_SECONDS)),
    );
    const deadlineUnixSec = BigInt(Math.floor(Date.now() / 1000) + deadlineSec);
    const recipient = this.tradeSigner?.address ?? this.config.tradeWalletAddress;
    const erc7579ProofTx =
      this.config.network === "eip155:8453" ? extractProofFromReport(request.auditReport, tokenOut) : undefined;

    // Even in DRY_RUN_ONLY, return deterministic calldata preview when Tereno verdict is allow & bound
    if (
      !decision.allowed &&
      decision.reasonCode === "DRY_RUN_ONLY" &&
      reportBinding.ok &&
      request.auditReport.overallVerdict === "allow" &&
      Number.isFinite(request.amountInUsdc) &&
      request.amountInUsdc > 0 &&
      recipient
    ) {
      const amountInUnits = BigInt(Math.max(1, Math.round(request.amountInUsdc * 1_000_000)));
      return {
        allowed: false,
        dryRun: true,
        policyDecision: decision,
        tradeWallet: recipient,
        approveTx: {
          to: netAddrs.usdc,
          data: encodeExactApproveCalldata(netAddrs.router, amountInUnits),
        },
        swapTx: {
          to: netAddrs.router,
          data: encodeBaseSwapCalldata({
            tokenIn: netAddrs.usdc,
            tokenOut,
            fee: poolFee,
            recipient,
            amountInUnits,
            amountOutMinimumUnits: request.minAmountOutUnits,
            deadlineUnixSec,
          }),
        },
        erc7579ProofTx,
        note: "DRY_RUN preview generated with exact-amount approve + deadline-protected Uniswap V3 calldata. No transaction signed or broadcast.",
      };
    }

    if (!decision.allowed) {
      return {
        allowed: false,
        dryRun: this.config.dryRun,
        policyDecision: decision,
        note: `Blocked fail-closed (${decision.reasonCode}): ${reportBinding.ok ? decision.reason : reportBinding.reason}`,
      };
    }

    if (!this.tradeSigner) {
      return {
        allowed: false,
        dryRun: false,
        policyDecision: {
          allowed: false,
          reasonCode: "EXECUTION_DISABLED",
          reason: "No dedicated tradeSigner unlocked.",
        },
        note: "Blocked: dedicated trade wallet signer is not unlocked.",
      };
    }

    if (
      this.config.intelWalletAddress &&
      this.tradeSigner.address.toLowerCase() === this.config.intelWalletAddress.toLowerCase()
    ) {
      throw new Error("SECURITY VIOLATION: tradeSigner matches intelWalletAddress");
    }

    const amountInUnits = BigInt(Math.max(1, Math.round(request.amountInUsdc * 1_000_000)));
    this.policyGuard.markTurnCallExecuted(request.turnId);

    return {
      allowed: true,
      dryRun: false,
      policyDecision: decision,
      tradeWallet: this.tradeSigner.address,
      approveTx: {
        to: netAddrs.usdc,
        data: encodeExactApproveCalldata(netAddrs.router, amountInUnits),
      },
      swapTx: {
        to: netAddrs.router,
        data: encodeBaseSwapCalldata({
          tokenIn: netAddrs.usdc,
          tokenOut,
          fee: poolFee,
          recipient: this.tradeSigner.address,
          amountInUnits,
          amountOutMinimumUnits: request.minAmountOutUnits,
          deadlineUnixSec,
        }),
      },
      erc7579ProofTx,
      note: "Guarded swap calldata approved by PolicyGuard with fresh Tereno ALLOW verdict.",
    };
  }
}
