import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Owner-managed keys for the local dashboard (Settings).
 *
 * Keys are validated against their own provider, written to `~/.nami/.env`
 * (0600, atomic) and applied to the running session. They are never returned
 * by any API (only the last 4 characters), never logged and never placed in
 * an LLM prompt.
 */

export type KeyKind = "anthropic" | "openai" | "gemini" | "gaib" | "tereno" | "ollama";

export interface KeySpec {
  kind: KeyKind;
  envName: string;
  label: string;
  /** LLM provider id this key enables, if any. */
  provider?: "anthropic" | "openai" | "gemini" | "gaib-kiosk" | "ollama";
  isUrl?: boolean;
  prefix?: string;
}

export const KEY_SPECS: Record<KeyKind, KeySpec> = {
  anthropic: { kind: "anthropic", envName: "ANTHROPIC_API_KEY", label: "Anthropic Claude", provider: "anthropic" },
  openai: { kind: "openai", envName: "OPENAI_API_KEY", label: "OpenAI", provider: "openai" },
  gemini: { kind: "gemini", envName: "GOOGLE_GENERATIVE_AI_API_KEY", label: "Google Gemini", provider: "gemini" },
  gaib: { kind: "gaib", envName: "GAIB_TOKEN_KIOSK_API_KEY", label: "GAIB Token Kiosk", provider: "gaib-kiosk" },
  tereno: { kind: "tereno", envName: "TERENO_PREPAID_TOKEN", label: "Tereno prepaid key", prefix: "trno_live_" },
  ollama: { kind: "ollama", envName: "OLLAMA_API_ENDPOINT", label: "Ollama endpoint", provider: "ollama", isUrl: true },
};

export function isKeyKind(v: unknown): v is KeyKind {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(KEY_SPECS, v);
}

/** Rejects anything that could break the .env file or smuggle extra variables. */
export function sanitizeKeyValue(spec: KeySpec, raw: unknown): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) throw new Error("Paste the key first.");
  if (value.length < 8 || value.length > 400) throw new Error("That key has an unexpected length.");
  if (/[\s"'`=#\\]/.test(value) && !spec.isUrl) throw new Error("The key has invalid characters (space, quotes or =).");
  if (/[\r\n]/.test(value)) throw new Error("The key cannot contain line breaks.");
  if (spec.isUrl) {
    let u: URL;
    try {
      u = new URL(value);
    } catch {
      throw new Error("Invalid address. Example: http://127.0.0.1:11434");
    }
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("Use an http or https address.");
    if (u.username || u.password) throw new Error("Do not put a username or password in the address.");
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (
      host === "169.254.169.254" ||
      host.startsWith("169.254.") ||
      host === "metadata.google.internal" ||
      host.startsWith("fe80:") ||
      host === "0.0.0.0"
    ) {
      throw new Error("Blocked link-local or cloud metadata address.");
    }
    // For local Ollama, restrict plain http:// strictly to loopback
    const isLoopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
    if (u.protocol === "http:" && !isLoopback) {
      throw new Error("Use https:// for remote endpoints (plain http:// is allowed only for localhost/127.0.0.1).");
    }
    return u.origin;
  }
  if (spec.prefix && !value.startsWith(spec.prefix)) throw new Error(`This key should start with ${spec.prefix}`);
  return value;
}

export function last4(value: string | undefined): string | null {
  const v = value?.trim();
  if (!v) return null;
  return v.length <= 4 ? "••••" : v.slice(-4);
}

export type KeyTest = { status: "ok"; detail?: string } | { status: "invalid"; detail: string } | { status: "unreachable"; detail: string };

/** Asks the provider itself whether the key works. Never sends the key anywhere else. */
export async function testKey(
  spec: KeySpec,
  value: string,
  fetchImpl: typeof fetch,
  helpers: { checkTerenoKey?: (token: string) => Promise<boolean | null> } = {},
): Promise<KeyTest> {
  const attempt = async (url: string, headers: Record<string, string>): Promise<KeyTest> => {
    try {
      const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(8_000) });
      if (res.ok) return { status: "ok" };
      if (res.status === 401 || res.status === 403) return { status: "invalid", detail: "The provider rejected this key." };
      return { status: "unreachable", detail: `The provider answered ${res.status}.` };
    } catch (err) {
      return { status: "unreachable", detail: err instanceof Error ? err.message : String(err) };
    }
  };
  switch (spec.kind) {
    case "anthropic":
      return attempt("https://api.anthropic.com/v1/models?limit=1", { "x-api-key": value, "anthropic-version": "2023-06-01" });
    case "openai":
      return attempt("https://api.openai.com/v1/models", { authorization: `Bearer ${value}` });
    case "gemini":
      return attempt("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { "x-goog-api-key": value });
    case "gaib":
      return attempt("https://api-token-kiosk.gaib.ai/v1/models", { authorization: `Bearer ${value}` });
    case "ollama":
      return attempt(`${value.replace(/\/+$/, "")}/api/tags`, {});
    case "tereno": {
      if (!helpers.checkTerenoKey) return { status: "unreachable", detail: "Could not reach Tereno." };
      try {
        const ok = await helpers.checkTerenoKey(value);
        if (ok === true) return { status: "ok" };
        if (ok === false) return { status: "invalid", detail: "Tereno did not recognize this key." };
        return { status: "unreachable", detail: "Tereno did not answer right now." };
      } catch (err) {
        return { status: "unreachable", detail: err instanceof Error ? err.message : String(err) };
      }
    }
  }
}

/** Sets (or removes, when value is null) one variable in `<homeDir>/.env`, atomically and with 0600 permissions. */
export function writeEnvVar(homeDir: string, name: string, value: string | null): string {
  if (!/^[A-Z0-9_]+$/.test(name)) throw new Error("Invalid variable name.");
  mkdirSync(homeDir, { recursive: true, mode: 0o700 });
  const file = join(homeDir, ".env");
  const lines = existsSync(file) ? readFileSync(file, "utf8").split(/\r?\n/) : [];
  const kept = lines.filter((line) => {
    const t = line.trim();
    if (!t || t.startsWith("#")) return true;
    const eq = t.indexOf("=");
    return eq <= 0 || t.slice(0, eq).trim() !== name;
  });
  while (kept.length && kept[kept.length - 1]!.trim() === "") kept.pop();
  if (value !== null) kept.push(`${name}=${value}`);
  const tmp = `${file}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  writeFileSync(tmp, kept.join("\n") + "\n", { mode: 0o600 });
  chmodSync(tmp, 0o600);
  renameSync(tmp, file);
  chmodSync(file, 0o600);
  return file;
}

export function keyStatus(env: Record<string, string | undefined>): Record<KeyKind, { configured: boolean; last4: string | null; label: string }> {
  const out = {} as Record<KeyKind, { configured: boolean; last4: string | null; label: string }>;
  for (const spec of Object.values(KEY_SPECS)) {
    const v = env[spec.envName]?.trim();
    let display: string | null = null;
    if (spec.isUrl && v) {
      try {
        display = new URL(v).origin;
      } catch {
        display = "[configured]";
      }
    } else {
      display = last4(v);
    }
    out[spec.kind] = {
      configured: Boolean(v),
      last4: display,
      label: spec.label,
    };
  }
  return out;
}
