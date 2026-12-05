import { randomBytes } from "node:crypto";
import type { PolicyGuard } from "./policy.js";
import type { SignerHandle } from "./types.js";

/**
 * Operator-direct GAIB Token Kiosk client (https://api-token-kiosk.gaib.ai/v1).
 *
 * Architectural boundary: NAMI connects the operator's OWN Base wallet directly
 * to GAIB Token Kiosk via SIWE / Base USDC x402. Tereno never resells or proxies
 * GAIB inference and never exposes its own GAIB credentials to clients.
 */
export const GAIB_TOKEN_KIOSK_BASE_URL = "https://api-token-kiosk.gaib.ai/v1";
export const GAIB_DEFAULT_FAST_MODEL = "llama-3.1-8b-instruct";
const ALLOWED_GAIB_HOSTS = new Set(["api-token-kiosk.gaib.ai"]);
const SIWE_EXPIRATION_MS = 5 * 60 * 1000;

export interface GaibModelRate {
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
}

/** Indicative rates aligned with Tereno's live /artifacts/token-kiosk benchmarks. */
export const GAIB_MODEL_RATES: Record<string, GaibModelRate> = {
  "llama-3.1-8b-instruct": { inputPerMillionUsd: 0.02, outputPerMillionUsd: 0.04 },
  "gpt-4o-mini": { inputPerMillionUsd: 0.15, outputPerMillionUsd: 0.6 },
  "gemini-2.5-flash-lite": { inputPerMillionUsd: 0.1, outputPerMillionUsd: 0.4 },
  "auto-cheap": { inputPerMillionUsd: 0.25, outputPerMillionUsd: 1.0 },
};

export function estimateGaibInferenceCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const rate = GAIB_MODEL_RATES[model] ?? { inputPerMillionUsd: 0.25, outputPerMillionUsd: 1.0 };
  const cost =
    (Math.max(0, inputTokens) / 1_000_000) * rate.inputPerMillionUsd +
    (Math.max(0, outputTokens) / 1_000_000) * rate.outputPerMillionUsd;
  return Number(cost.toFixed(6));
}

export function buildGaibSiweMessage(params: {
  address: string;
  chainId?: number;
  nonce?: string;
  issuedAt?: string;
  expirationTime?: string;
  domain?: string;
  uri?: string;
}): { message: string; nonce: string; issuedAt: string; expirationTime: string } {
  const uri = params.uri ?? `${GAIB_TOKEN_KIOSK_BASE_URL}/auth/keys`;
  let derivedDomain = "api-token-kiosk.gaib.ai";
  try {
    derivedDomain = new URL(uri).host;
  } catch {
    // keep default
  }
  const domain = params.domain ?? derivedDomain;
  const chainId = params.chainId ?? 8453;
  const nonce = params.nonce ?? randomBytes(12).toString("hex");
  const issuedAt = params.issuedAt ?? new Date().toISOString();
  const expirationTime =
    params.expirationTime ?? new Date(Date.parse(issuedAt) + SIWE_EXPIRATION_MS).toISOString();

  const message = [
    `${domain} wants you to sign in with your Ethereum account:`,
    params.address,
    "",
    "Authenticate NAMI operator wallet with GAIB Token Kiosk.",
    "",
    `URI: ${uri}`,
    "Version: 1",
    `Chain ID: ${chainId}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
    `Expiration Time: ${expirationTime}`,
  ].join("\n");

  return { message, nonce, issuedAt, expirationTime };
}

/**
 * Signs a SIWE authentication payload using the operator's Intel SignerHandle
 * to request an OpenAI-compatible API key directly from GAIB Token Kiosk.
 */
export async function mintGaibApiKeyDirect(params: {
  signer: SignerHandle;
  chainId?: number;
  baseUrl?: string;
  allowCustomHost?: boolean;
  policyGuard?: PolicyGuard;
  fetchImpl?: typeof fetch;
}): Promise<{ apiKey: string; baseUrl: string }> {
  if (params.policyGuard?.isKillSwitchActive()) {
    throw new Error("Refusing GAIB Token Kiosk SIWE signing while Kill Switch is active");
  }
  const rawBaseUrl = (params.baseUrl ?? GAIB_TOKEN_KIOSK_BASE_URL).replace(/\/+$/, "");
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawBaseUrl);
  } catch {
    throw new Error("Invalid GAIB Token Kiosk baseUrl");
  }
  if (parsedUrl.protocol !== "https:") {
    throw new Error("GAIB Token Kiosk baseUrl must use https://");
  }
  if (!params.allowCustomHost && !ALLOWED_GAIB_HOSTS.has(parsedUrl.hostname.toLowerCase())) {
    throw new Error(`GAIB Token Kiosk host "${parsedUrl.hostname}" is not in the allowed host list`);
  }
  const baseUrl = parsedUrl.toString().replace(/\/+$/, "");
  const { message } = buildGaibSiweMessage({
    address: params.signer.address,
    chainId: params.chainId ?? 8453,
    domain: parsedUrl.host,
    uri: `${baseUrl}/auth/keys`,
  });
  const signature = await params.signer.signMessage(message);
  const fetcher = params.fetchImpl ?? fetch;

  const response = await fetcher(`${baseUrl}/auth/keys`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message, signature }),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => "");
    throw new Error(`GAIB Token Kiosk SIWE auth failed (${response.status}): ${bodyText.slice(0, 240)}`);
  }

  const data = (await response.json()) as { api_key?: string; key?: string; apiKey?: string };
  const apiKey = data.api_key ?? data.apiKey ?? data.key;
  if (!apiKey || typeof apiKey !== "string") {
    throw new Error("GAIB Token Kiosk response did not contain an API key");
  }
  return { apiKey, baseUrl };
}
