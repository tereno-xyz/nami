import type {
  EconomicConfig,
  PolicyDecision,
  PolicyGuard,
  SignerHandle,
} from "@tereno-xyz/nami-economics";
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

const ERC20_APPROVE_ABI = parseAbi([
  "function approve(address spender, uint256 amount) external returns (bool)",
]);

const SWAP_ROUTER_ABI = parseAbi([
  "function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params) external payable returns (uint256 amountOut)",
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
  auditReport: MarketAuditReport;
  humanApproved: boolean;
  turnId: string;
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
 * Encodes Uniswap V3 SwapRouter02 exactInputSingle calldata on Base.
 */
export function encodeBaseSwapCalldata(params: {
  tokenIn: Address;
  tokenOut: Address;
  fee: number;
  recipient: Address;
  amountInUnits: bigint;
  amountOutMinimumUnits: bigint;
}): Hex {
  return encodeFunctionData({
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

function extractProofFromReport(report: MarketAuditReport): { to: Address; data: Hex } | undefined {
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
      typeof msg.verdict === "string" &&
      typeof msg.inputHash === "string" &&
      msg.validUntilBlock !== undefined &&
      msg.computedAtBlock !== undefined &&
      msg.timestamp !== undefined
    ) {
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
    }
  }
  return undefined;
}

/**
 * Deterministic Base swap guard.
 * - Requires dedicated `tradeSigner` separate from `intelSigner`
 * - Requires fresh Tereno `verdict === "allow"` (fail-closed)
 * - Defaults to `DRY_RUN=true` (builds exact calldata without broadcasting)
 */
export class BaseGuardedExecutor {
  constructor(
    private readonly config: EconomicConfig,
    private readonly policyGuard: PolicyGuard,
    private readonly tradeSigner?: SignerHandle,
  ) {
    if (
      tradeSigner &&
      config.intelWalletAddress &&
      tradeSigner.address.toLowerCase() === config.intelWalletAddress.toLowerCase()
    ) {
      throw new Error("SECURITY VIOLATION: BaseGuardedExecutor tradeSigner cannot match intelWalletAddress");
    }
  }

  prepareGuardedSwap(request: GuardedSwapRequest): GuardedSwapPlan {
    if (!isAddress(request.tokenOut)) {
      throw new Error(`Invalid tokenOut address: ${request.tokenOut}`);
    }
    const tokenOut = getAddress(request.tokenOut);
    const decision = this.policyGuard.evaluate({
      kind: "financial_execution",
      venue: "base",
      action: "uniswap_v3_swap",
      subject: tokenOut,
      notionalUsd: request.amountInUsdc,
      terenoVerdict: request.auditReport.overallVerdict,
      terenoReceiptId: request.auditReport.receiptUrls[0],
      geoEligible: true,
      humanApproved: request.humanApproved,
      origin: "cli",
      turnId: request.turnId,
      recursionDepth: 0,
    });

    const amountInUnits = BigInt(Math.max(1, Math.round(request.amountInUsdc * 1_000_000)));
    const recipient = this.tradeSigner?.address ?? this.config.tradeWalletAddress;
    const erc7579ProofTx = extractProofFromReport(request.auditReport);

    // Even in DRY_RUN_ONLY, return deterministic calldata preview when Tereno verdict is allow
    if (
      !decision.allowed &&
      decision.reasonCode === "DRY_RUN_ONLY" &&
      request.auditReport.overallVerdict === "allow" &&
      recipient
    ) {
      return {
        allowed: false,
        dryRun: true,
        policyDecision: decision,
        tradeWallet: recipient,
        approveTx: {
          to: BASE_USDC_ADDRESS,
          data: encodeExactApproveCalldata(BASE_UNISWAP_V3_ROUTER, amountInUnits),
        },
        swapTx: {
          to: BASE_UNISWAP_V3_ROUTER,
          data: encodeBaseSwapCalldata({
            tokenIn: BASE_USDC_ADDRESS,
            tokenOut,
            fee: request.poolFee ?? 3000,
            recipient,
            amountInUnits,
            amountOutMinimumUnits: request.minAmountOutUnits,
          }),
        },
        erc7579ProofTx,
        note: "DRY_RUN preview generated with exact-amount approve + Uniswap V3 calldata. No transaction signed or broadcast.",
      };
    }

    if (!decision.allowed) {
      return {
        allowed: false,
        dryRun: this.config.dryRun,
        policyDecision: decision,
        note: `Blocked fail-closed (${decision.reasonCode}): ${decision.reason}`,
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

    return {
      allowed: true,
      dryRun: false,
      policyDecision: decision,
      tradeWallet: this.tradeSigner.address,
      approveTx: {
        to: BASE_USDC_ADDRESS,
        data: encodeExactApproveCalldata(BASE_UNISWAP_V3_ROUTER, amountInUnits),
      },
      swapTx: {
        to: BASE_UNISWAP_V3_ROUTER,
        data: encodeBaseSwapCalldata({
          tokenIn: BASE_USDC_ADDRESS,
          tokenOut,
          fee: request.poolFee ?? 3000,
          recipient: this.tradeSigner.address,
          amountInUnits,
          amountOutMinimumUnits: request.minAmountOutUnits,
        }),
      },
      erc7579ProofTx,
      note: "Guarded swap calldata approved by PolicyGuard with fresh Tereno ALLOW verdict.",
    };
  }
}
