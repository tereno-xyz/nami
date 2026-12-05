import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { getAddress, isAddress, type Address } from "viem";
import type { EconomicConfig, FailMode, NamiNetwork } from "./types.js";

/** Absolute code ceilings — env variables can only stay at or below these values. */
export const HARD_MAX_CALL_USD = 0.25;
export const HARD_MAX_DAILY_INTEL_USD = 25.0;
export const HARD_MAX_DAILY_LLM_USD = 50.0;
export const HARD_MAX_CALLS_PER_TURN = 5;
export const HARD_MAX_RECURSION_DEPTH = 1;
export const HARD_MAX_EXECUTION_NOTIONAL_USD = 500.0;

export const DEFAULT_MAX_PRICE_USD = 0.1;
export const DEFAULT_DAILY_INTEL_BUDGET_USD = 1.0;
export const DEFAULT_DAILY_LLM_BUDGET_USD = 2.0;
export const DEFAULT_MAX_CALLS_PER_TURN = 3;
export const DEFAULT_EXECUTION_NOTIONAL_USD = 25.0;
export const DEFAULT_HUMAN_APPROVAL_THRESHOLD_USD = 10.0;

function expandHome(rawPath: string): string {
  if (rawPath === "~") return homedir();
  if (rawPath.startsWith("~/")) return join(homedir(), rawPath.slice(2));
  return resolve(rawPath);
}

function parseNumber(
  raw: string | undefined,
  fallback: number,
  hardMax: number,
  label: string,
): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a non-negative finite number (got "${raw}")`);
  }
  if (value > hardMax) {
    throw new Error(
      `${label} ($${value}) exceeds hard code ceiling ($${hardMax}). Lower the value in config.`,
    );
  }
  return value;
}

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === "") return fallback;
  const normalized = raw.trim().toLowerCase();
  if (normalized === "true" || normalized === "1") return true;
  if (normalized === "false" || normalized === "0") return false;
  throw new Error(`Invalid boolean value "${raw}"`);
}

function parseOptionalAddress(raw: string | undefined, label: string): Address | undefined {
  if (!raw || raw.trim() === "") return undefined;
  if (!isAddress(raw.trim())) {
    throw new Error(`${label} is not a valid EVM address`);
  }
  return getAddress(raw.trim());
}

function isLocalLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === "127.0.0.1" || h === "localhost" || h === "::1" || h === "[::1]";
}

function isLinkLocalOrMetadataHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return (
    h === "169.254.169.254" ||
    h.startsWith("169.254.") ||
    h === "metadata.google.internal" ||
    h.startsWith("fe80:") ||
    h === "0.0.0.0"
  );
}

export function validateEndpointUrl(raw: string, label: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw new Error(`${label} must be a valid URL`);
  }
  if (parsed.username || parsed.password) {
    throw new Error(`${label} must not contain embedded credentials`);
  }
  if (isLinkLocalOrMetadataHost(parsed.hostname)) {
    throw new Error(`${label} cannot target link-local or cloud metadata hosts`);
  }
  if (parsed.protocol === "https:") {
    return parsed.toString().replace(/\/+$/, "");
  }
  if (parsed.protocol === "http:" && isLocalLoopbackHost(parsed.hostname)) {
    return parsed.toString().replace(/\/+$/, "");
  }
  throw new Error(`${label} must use https:// (plain http:// is only allowed for localhost/127.0.0.1)`);
}

export interface LoadEconomicConfigOverrides {
  intelWalletAddress?: Address;
  tradeWalletAddress?: Address;
}

export function loadEconomicConfig(
  env: Record<string, string | undefined> = process.env,
  overrides: LoadEconomicConfigOverrides = {},
): EconomicConfig {
  const homeDir = expandHome(env.NAMI_HOME?.trim() || "~/.nami");
  const rawNetwork = (env.NAMI_NETWORK?.trim() || "eip155:8453") as string;
  if (rawNetwork !== "eip155:8453" && rawNetwork !== "eip155:84532") {
    throw new Error(
      `Unsupported NAMI_NETWORK "${rawNetwork}". Expected "eip155:8453" (Base mainnet) or "eip155:84532" (Base Sepolia).`,
    );
  }
  const network: NamiNetwork = rawNetwork;

  const rawFailMode = (env.NAMI_FAIL_MODE?.trim().toLowerCase() || "closed") as string;
  if (rawFailMode !== "closed" && rawFailMode !== "open") {
    throw new Error(`NAMI_FAIL_MODE must be "closed" or "open" (got "${rawFailMode}")`);
  }
  const failMode: FailMode = rawFailMode;

  const intelWalletAddress =
    parseOptionalAddress(overrides.intelWalletAddress, "overrides.intelWalletAddress") ??
    parseOptionalAddress(env.NAMI_INTEL_WALLET_ADDRESS, "NAMI_INTEL_WALLET_ADDRESS");
  const tradeWalletAddress =
    parseOptionalAddress(overrides.tradeWalletAddress, "overrides.tradeWalletAddress") ??
    parseOptionalAddress(env.NAMI_TRADE_WALLET_ADDRESS, "NAMI_TRADE_WALLET_ADDRESS");

  const defaultBaseRpcUrl =
    network === "eip155:84532" ? "https://sepolia.base.org" : "https://mainnet.base.org";
  const terenoApiUrl = validateEndpointUrl(
    env.TERENO_API_URL?.trim() || "https://www.tereno.xyz",
    "TERENO_API_URL",
  );
  const baseRpcUrl = validateEndpointUrl(
    env.NAMI_BASE_RPC_URL?.trim() || defaultBaseRpcUrl,
    "NAMI_BASE_RPC_URL",
  );

  const config: EconomicConfig = {
    homeDir,
    killSwitchPath: join(homeDir, "KILL"),
    ledgerPath: join(homeDir, "ledger.jsonl"),
    walDir: join(homeDir, "wal"),
    network,
    terenoApiUrl,
    baseRpcUrl,
    maxPriceUsd: parseNumber(env.NAMI_MAX_PRICE_USD, DEFAULT_MAX_PRICE_USD, HARD_MAX_CALL_USD, "NAMI_MAX_PRICE_USD"),
    dailyIntelBudgetUsd: parseNumber(
      env.NAMI_DAILY_INTEL_BUDGET_USD,
      DEFAULT_DAILY_INTEL_BUDGET_USD,
      HARD_MAX_DAILY_INTEL_USD,
      "NAMI_DAILY_INTEL_BUDGET_USD",
    ),
    dailyLlmBudgetUsd: parseNumber(
      env.NAMI_DAILY_LLM_BUDGET_USD,
      DEFAULT_DAILY_LLM_BUDGET_USD,
      HARD_MAX_DAILY_LLM_USD,
      "NAMI_DAILY_LLM_BUDGET_USD",
    ),
    maxCallsPerTurn: Math.floor(
      parseNumber(
        env.NAMI_MAX_CALLS_PER_TURN,
        DEFAULT_MAX_CALLS_PER_TURN,
        HARD_MAX_CALLS_PER_TURN,
        "NAMI_MAX_CALLS_PER_TURN",
      ),
    ),
    maxRecursionDepth: HARD_MAX_RECURSION_DEPTH,
    failMode,
    privateOnly: parseBool(env.NAMI_PRIVATE_ONLY, true),
    dryRun: parseBool(env.NAMI_DRY_RUN, true),
    executionEnabled: parseBool(env.NAMI_EXECUTION_ENABLED, false),
    iUnderstandRealFunds: parseBool(env.NAMI_I_UNDERSTAND_REAL_FUNDS, false),
    maxExecutionNotionalUsd: parseNumber(
      env.NAMI_MAX_EXECUTION_NOTIONAL_USD,
      DEFAULT_EXECUTION_NOTIONAL_USD,
      HARD_MAX_EXECUTION_NOTIONAL_USD,
      "NAMI_MAX_EXECUTION_NOTIONAL_USD",
    ),
    humanApprovalThresholdUsd: parseNumber(
      env.NAMI_HUMAN_APPROVAL_THRESHOLD_USD,
      DEFAULT_HUMAN_APPROVAL_THRESHOLD_USD,
      HARD_MAX_EXECUTION_NOTIONAL_USD,
      "NAMI_HUMAN_APPROVAL_THRESHOLD_USD",
    ),
    intelWalletAddress,
    tradeWalletAddress,
    prepaidTokenConfigured: Boolean(env.TERENO_PREPAID_TOKEN?.trim().startsWith("trno_live_")),
  };

  assertSecureEconomicConfig(config);
  return config;
}

/**
 * Fail-closed boot validation. Throws before the runtime starts on any unsafe
 * wallet reuse or real-funds misconfiguration.
 */
export function assertSecureEconomicConfig(config: EconomicConfig): void {
  if (
    config.intelWalletAddress &&
    config.tradeWalletAddress &&
    config.intelWalletAddress.toLowerCase() === config.tradeWalletAddress.toLowerCase()
  ) {
    throw new Error(
      "SECURITY VIOLATION: NAMI_TRADE_WALLET must not equal NAMI_INTEL_WALLET. Keep intelligence x402 float isolated from trading capital.",
    );
  }

  if (config.executionEnabled && !config.dryRun) {
    if (!config.iUnderstandRealFunds) {
      throw new Error(
        "SECURITY VIOLATION: Live execution (NAMI_EXECUTION_ENABLED=true & NAMI_DRY_RUN=false) requires NAMI_I_UNDERSTAND_REAL_FUNDS=true.",
      );
    }
    if (!config.tradeWalletAddress) {
      throw new Error(
        "SECURITY VIOLATION: Live execution requires a dedicated tradeWalletAddress separate from the intel wallet.",
      );
    }
  }

  if (config.maxCallsPerTurn < 1) {
    throw new Error("NAMI_MAX_CALLS_PER_TURN must be at least 1");
  }
}
