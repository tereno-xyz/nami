import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";

/**
 * Hosted mode: the dashboard still binds to 127.0.0.1, but a trusted gateway
 * on the same host (NAMI Cloud) proxies authenticated browser traffic to it.
 *
 * The gateway proves itself with a per-instance shared secret header, and the
 * browser's Origin is then allowed to be the gateway's public origin instead
 * of 127.0.0.1. Without both values configured, NAMI stays strictly local.
 */
export interface HostedMode {
  /** Shared secret the gateway sends in `x-nami-proxy-secret` (>= 32 chars). */
  proxySecret: string;
  /** Public origin the browser sees, e.g. https://cloud.example.com (no path). */
  publicOrigin: string;
  /** Optional label shown in the console footer (e.g. the tenant's agent name). */
  label?: string;
  /** The gateway's id for this agent; builds the public overlay URL (/_cloud/overlay/<id>/<token>). */
  agentId?: string;
}

export const HOSTED_PROXY_HEADER = "x-nami-proxy-secret";
const MIN_SECRET_LENGTH = 32;

function isLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return h === "127.0.0.1" || h === "localhost" || h === "::1";
}

function normalizeOrigin(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" && !(u.protocol === "http:" && isLoopbackHost(u.hostname))) return null;
    if (u.pathname !== "/" || u.search || u.hash || u.username || u.password) return null;
    return `${u.protocol}//${u.host}`.toLowerCase();
  } catch {
    return null;
  }
}

/** Reads hosted mode from env; returns null (local-only) unless both values are valid. */
export function hostedModeFromEnv(env: Record<string, string | undefined>): HostedMode | null {
  const proxySecret = env.NAMI_HOSTED_PROXY_SECRET?.trim() ?? "";
  const originRaw = env.NAMI_PUBLIC_ORIGIN?.trim() ?? "";
  if (!proxySecret && !originRaw) return null;
  if (proxySecret.length < MIN_SECRET_LENGTH) {
    throw new Error(`NAMI_HOSTED_PROXY_SECRET must be at least ${MIN_SECRET_LENGTH} characters.`);
  }
  const publicOrigin = normalizeOrigin(originRaw);
  if (!publicOrigin) {
    throw new Error("NAMI_PUBLIC_ORIGIN must be an absolute http(s) origin with no path, e.g. https://cloud.example.com");
  }
  const label = env.NAMI_HOSTED_LABEL?.trim().slice(0, 64) || undefined;
  const id = env.NAMI_HOSTED_AGENT_ID?.trim().toLowerCase() ?? "";
  const agentId = /^[0-9a-f-]{36}$/.test(id) ? id : undefined;
  return { proxySecret, publicOrigin, label, ...(agentId ? { agentId } : {}) };
}

function safeEquals(a: string, b: string): boolean {
  // Hash both values to fixed 32-byte digests so comparison never leaks secret length
  const x = createHash("sha256").update(a, "utf8").digest();
  const y = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(x, y);
}

/** True when the request carries the gateway's shared secret. */
export function isHostedProxyRequest(req: IncomingMessage, hosted: HostedMode | null | undefined): boolean {
  if (!hosted) return false;
  const raw = req.headers[HOSTED_PROXY_HEADER];
  // Reject duplicate/array headers to prevent header smuggling
  if (typeof raw !== "string" || !raw) return false;
  return safeEquals(raw, hosted.proxySecret);
}

/** True when `origin` is exactly the configured public origin. */
export function isHostedOrigin(origin: string | undefined, hosted: HostedMode | null | undefined): boolean {
  if (!hosted || !origin) return false;
  return normalizeOrigin(origin) === hosted.publicOrigin;
}
