import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createSignerHandleFromKey,
  EconomicLedger,
  loadDistributionManifest,
  loadEconomicConfig,
  PolicyGuard,
  readKeystoreAddress,
  unlockEncryptedKeystore,
  type DistributionManifest,
  type EconomicConfig,
  type SignerHandle,
} from "@tereno/nami-economics";
import { BaseAdapter, KalshiAdapter, PaxAdapter, PolymarketAdapter, QuestWorker } from "@tereno/nami-markets";
import { NAMI_CLIENT_VERSION, TerenoBridge } from "@tereno/nami-tereno-bridge";

export interface NamiSavedConfig {
  version: 1;
  createdAt: string;
  llmProvider: "none" | "openai" | "anthropic" | "gemini" | "ollama" | "gaib-kiosk";
  preferredMarkets?: Array<"predictasiax" | "base" | "polymarket" | "kalshi">;
  terenoApiUrl: string;
  network: "eip155:8453" | "eip155:84532";
  baseRpcUrl: string;
  maxPriceUsd: number;
  dailyIntelBudgetUsd: number;
  dailyLlmBudgetUsd: number;
  intelKeystorePath?: string;
  intelWalletAddress?: `0x${string}`;
}

export interface NamiCliContext {
  config: EconomicConfig;
  distribution: DistributionManifest;
  mergedEnv: Record<string, string | undefined>;
  savedConfig: NamiSavedConfig | null;
  ledger: EconomicLedger;
  policyGuard: PolicyGuard;
  intelSigner?: SignerHandle;
  prepaidToken?: string;
  bridge: TerenoBridge;
  pax: PaxAdapter;
  base: BaseAdapter;
  polymarket: PolymarketAdapter;
  kalshi: KalshiAdapter;
  questWorker: QuestWorker;
}

export function savedConfigPath(homeDir: string): string {
  return join(homeDir, "config.json");
}

export function intelKeystorePath(homeDir: string): string {
  return join(homeDir, "intel.keystore.json");
}

export function readSavedConfig(homeDir: string): NamiSavedConfig | null {
  const path = savedConfigPath(homeDir);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf8")) as NamiSavedConfig;
}

/**
 * Lightweight zero-dependency .env parser. Reads `~/.nami/.env` and `./.env`
 * without ever overriding explicit environment variables already set by the shell.
 */
export function loadDotEnvFiles(paths: string[]): Record<string, string> {
  const loaded: Record<string, string> = {};
  for (const filePath of paths) {
    if (!existsSync(filePath)) continue;
    const raw = readFileSync(filePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (/^[A-Z0-9_]+$/i.test(key) && val.length > 0) {
        loaded[key] = val;
      }
    }
  }
  return loaded;
}

export function writeSavedConfig(homeDir: string, saved: NamiSavedConfig): string {
  mkdirSync(homeDir, { recursive: true, mode: 0o700 });
  const path = savedConfigPath(homeDir);
  const tmp = `${path}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  writeFileSync(tmp, JSON.stringify(saved, null, 2) + "\n", { mode: 0o600 });
  chmodSync(tmp, 0o600);
  renameSync(tmp, path);
  return path;
}

export function loadCliContext(
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): NamiCliContext {
  // First pass to resolve NAMI_HOME — ONLY load trusted ~/.nami/.env (never untrusted cwd/.env)
  const initialConfig = loadEconomicConfig(env);
  const dotEnv = loadDotEnvFiles([join(initialConfig.homeDir, ".env")]);
  const savedConfig = readSavedConfig(initialConfig.homeDir);

  const mergedEnv: Record<string, string | undefined> = {
    ...dotEnv,
    ...(savedConfig?.terenoApiUrl ? { TERENO_API_URL: savedConfig.terenoApiUrl } : {}),
    ...(savedConfig?.network ? { NAMI_NETWORK: savedConfig.network } : {}),
    ...(savedConfig?.baseRpcUrl ? { NAMI_BASE_RPC_URL: savedConfig.baseRpcUrl } : {}),
    ...(savedConfig ? { NAMI_MAX_PRICE_USD: String(savedConfig.maxPriceUsd) } : {}),
    ...(savedConfig ? { NAMI_DAILY_INTEL_BUDGET_USD: String(savedConfig.dailyIntelBudgetUsd) } : {}),
    ...(savedConfig ? { NAMI_DAILY_LLM_BUDGET_USD: String(savedConfig.dailyLlmBudgetUsd) } : {}),
    ...env,
  };

  let intelSigner: SignerHandle | undefined;
  let intelWalletAddress = savedConfig?.intelWalletAddress;

  const rawDevKey = mergedEnv.NAMI_INTEL_PRIVATE_KEY?.trim();
  const ksPath = savedConfig?.intelKeystorePath ?? intelKeystorePath(initialConfig.homeDir);
  const ksPassphrase = mergedEnv.NAMI_KEYSTORE_PASSPHRASE?.trim();

  if (rawDevKey) {
    intelSigner = createSignerHandleFromKey(rawDevKey, "intel");
    intelWalletAddress = intelSigner.address;
  } else if (existsSync(ksPath) && ksPassphrase) {
    intelSigner = unlockEncryptedKeystore({
      filePath: ksPath,
      passphrase: ksPassphrase,
      expectedRole: "intel",
    });
    intelWalletAddress = intelSigner.address;
  } else if (existsSync(ksPath) && !intelWalletAddress) {
    intelWalletAddress = readKeystoreAddress(ksPath) ?? undefined;
  }

  const config = loadEconomicConfig(mergedEnv, { intelWalletAddress });
  const distribution = loadDistributionManifest(config.homeDir, mergedEnv, NAMI_CLIENT_VERSION);
  const ledger = new EconomicLedger(config.ledgerPath);
  const policyGuard = new PolicyGuard(config, ledger);
  const prepaidToken = mergedEnv.TERENO_PREPAID_TOKEN?.trim() || undefined;

  const bridge = new TerenoBridge({
    config,
    policyGuard,
    ledger,
    intelSigner,
    prepaidToken,
    distribution,
    fetchImpl,
  });

  return {
    config,
    distribution,
    mergedEnv,
    savedConfig,
    ledger,
    policyGuard,
    intelSigner,
    prepaidToken,
    bridge,
    pax: new PaxAdapter(config, bridge, fetchImpl, mergedEnv),
    base: new BaseAdapter(config, bridge),
    polymarket: new PolymarketAdapter(config, bridge, fetchImpl),
    kalshi: new KalshiAdapter(config, bridge, fetchImpl, mergedEnv),
    questWorker: new QuestWorker(config, bridge, ledger),
  };
}
