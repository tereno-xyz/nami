import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type TelemetryMode = "off" | "local_only" | "headers_only";

/**
 * Fork-friendly distribution manifest.
 *
 * Developers who fork NAMI or embed `@tereno/nami-tereno-bridge` in a custom
 * headless agent can declare their own `distributionId` and optional onchain
 * Base ERC-8004 `agentId` without losing any Tereno capability, credit, or
 * Context Graph benefit.
 *
 * IMPORTANT: HTTP headers (`X-Tereno-Client`, `?via=`) are advisory attribution
 * signals only. Commercial analytics and reuse dividend attribution on Tereno
 * always anchor to cryptographic identity (EIP-3009 settled payer wallet and/or
 * Base ERC-8004 agentId), never trusting spoofable HTTP headers alone.
 */
export interface DistributionManifest {
  /** Slug identifying this distribution or fork (e.g. "nami" or "acme-alpha-bot"). */
  distributionId: string;
  /** Upstream distribution name when forked (e.g. "tereno-xyz/nami"). */
  upstream: string;
  /** Client version reported in advisory headers. */
  clientVersion: string;
  /** Optional Base ERC-8004 Agent ID (numeric string) for verifiable identity. */
  erc8004AgentId?: string;
  /**
   * Controls whether advisory attribution headers (`X-Tereno-Client`, `?via=`)
   * are emitted on outbound Tereno HTTP requests.
   * - `headers_only` (default): sends clean client slug/version + `?via=` tag; zero PII.
   * - `local_only`: keeps attribution in local metrics only; omits `?via=` & custom headers.
   * - `off`: disables both local activation writes and outbound attribution headers.
   */
  telemetryMode: TelemetryMode;
  /** True when `distributionId` differs from canonical `nami`. */
  isFork: boolean;
}

const DEFAULT_DISTRIBUTION_ID = "nami";
const DEFAULT_UPSTREAM = "tereno-xyz/nami";
const DEFAULT_VERSION = "0.2.1";

export function normalizeDistributionId(raw: string | undefined): string {
  const cleaned = (raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return cleaned.length > 0 ? cleaned : DEFAULT_DISTRIBUTION_ID;
}

function parseTelemetryMode(raw: string | undefined): TelemetryMode {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "off" || v === "none" || v === "false" || v === "0") return "off";
  if (v === "local_only" || v === "local") return "local_only";
  return "headers_only";
}

function parseErc8004AgentId(raw: string | undefined): string | undefined {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return undefined;
  return /^\d{1,18}$/.test(trimmed) ? trimmed : undefined;
}

export function distributionManifestPath(homeDir: string): string {
  return join(homeDir, "distribution.json");
}

/**
 * Loads distribution identity from optional `~/.nami/distribution.json` overridden
 * by environment variables (`NAMI_DISTRIBUTION_ID`, `NAMI_UPSTREAM`,
 * `NAMI_ERC8004_AGENT_ID`, `NAMI_TELEMETRY_MODE`).
 */
export function loadDistributionManifest(
  homeDir: string,
  env: Record<string, string | undefined> = process.env,
  fallbackVersion = DEFAULT_VERSION,
): DistributionManifest {
  let fileData: Partial<Record<string, unknown>> = {};
  const manifestFile = distributionManifestPath(homeDir);
  if (existsSync(manifestFile)) {
    try {
      const parsed = JSON.parse(readFileSync(manifestFile, "utf8")) as unknown;
      if (parsed && typeof parsed === "object") {
        fileData = parsed as Partial<Record<string, unknown>>;
      }
    } catch {
      fileData = {};
    }
  }

  const distributionId = normalizeDistributionId(
    env.NAMI_DISTRIBUTION_ID ?? (typeof fileData.distributionId === "string" ? fileData.distributionId : undefined),
  );
  const upstream =
    (env.NAMI_UPSTREAM ?? (typeof fileData.upstream === "string" ? fileData.upstream : undefined))?.trim() ||
    DEFAULT_UPSTREAM;
  const rawClientVersion =
    (env.NAMI_CLIENT_VERSION ?? (typeof fileData.clientVersion === "string" ? fileData.clientVersion : undefined))?.trim() ||
    fallbackVersion;
  const clientVersion = /^[a-zA-Z0-9._+-]{1,32}$/.test(rawClientVersion) ? rawClientVersion : fallbackVersion;
  const erc8004AgentId = parseErc8004AgentId(
    env.NAMI_ERC8004_AGENT_ID ?? (typeof fileData.erc8004AgentId === "string" ? fileData.erc8004AgentId : undefined),
  );
  const telemetryMode = parseTelemetryMode(
    env.NAMI_TELEMETRY_MODE ??
      (env.NAMI_TELEMETRY === "off" ||
      env.NAMI_TELEMETRY === "0" ||
      env.NAMI_TELEMETRY_OPT_OUT === "true" ||
      env.NAMI_TELEMETRY_OPT_OUT === "1"
        ? "off"
        : typeof fileData.telemetryMode === "string"
          ? fileData.telemetryMode
          : undefined),
  );

  return {
    distributionId,
    upstream,
    clientVersion,
    ...(erc8004AgentId ? { erc8004AgentId } : {}),
    telemetryMode,
    isFork: distributionId !== DEFAULT_DISTRIBUTION_ID,
  };
}

/** Formats `?via=` query parameter value, or null when outbound headers are disabled. */
export function formatViaTag(manifest: DistributionManifest): string | null {
  if (manifest.telemetryMode !== "headers_only") return null;
  return manifest.isFork ? `fork:${manifest.distributionId}` : "nami";
}

/** Formats advisory `X-Tereno-Client` header value, or null when disabled. */
export function formatClientHeader(manifest: DistributionManifest): string | null {
  if (manifest.telemetryMode !== "headers_only") return null;
  return `${manifest.distributionId}/${manifest.clientVersion}`;
}
