import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * Privacy-preserving local activation milestones.
 * Stores an opaque random installationId (never a wallet, key, prompt, or PII)
 * to measure install -> init -> first useful investigation latency locally.
 * Respects NAMI_TELEMETRY=off (zero outbound pings by default).
 */
export interface ActivationRecord {
  version: 1;
  installationId: string;
  distributionId: string;
  installedAt: string;
  initCompletedAt?: string;
  firstInvestigationAt?: string;
  firstInvestigationKind?: string;
  timeToFirstInvestigationMs?: number;
  providerMode?: string;
  preferredMarkets?: string[];
  telemetryOptOut: boolean;
}

export function activationFilePath(homeDir: string): string {
  return join(homeDir, "activation.json");
}

export function readActivationRecord(homeDir: string): ActivationRecord | null {
  const path = activationFilePath(homeDir);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as ActivationRecord;
  } catch {
    return null;
  }
}

export function recordActivationMilestone(
  homeDir: string,
  patch: Partial<Omit<ActivationRecord, "version" | "installationId" | "installedAt">> & {
    markFirstInvestigation?: { kind: string; at?: string };
  },
  env: Record<string, string | undefined> = process.env,
): ActivationRecord {
  const path = activationFilePath(homeDir);
  const existing = readActivationRecord(homeDir);
  const nowIso = new Date().toISOString();
  const telemetryOptOut =
    (env.NAMI_TELEMETRY ?? env.TERENO_TELEMETRY ?? "").trim().toLowerCase() === "off";

  const base: ActivationRecord = existing ?? {
    version: 1,
    installationId: `nami_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
    distributionId: "tereno-xyz/nami",
    installedAt: nowIso,
    telemetryOptOut,
  };

  const next: ActivationRecord = {
    ...base,
    ...(patch.distributionId ? { distributionId: patch.distributionId } : {}),
    ...(patch.initCompletedAt ? { initCompletedAt: patch.initCompletedAt } : {}),
    ...(patch.providerMode ? { providerMode: patch.providerMode } : {}),
    ...(patch.preferredMarkets ? { preferredMarkets: patch.preferredMarkets } : {}),
    telemetryOptOut: patch.telemetryOptOut ?? telemetryOptOut,
  };

  if (patch.markFirstInvestigation && !next.firstInvestigationAt) {
    const firstAt = patch.markFirstInvestigation.at ?? nowIso;
    next.firstInvestigationAt = firstAt;
    next.firstInvestigationKind = patch.markFirstInvestigation.kind;
    const anchorMs = Date.parse(next.initCompletedAt ?? next.installedAt);
    const firstMs = Date.parse(firstAt);
    if (Number.isFinite(anchorMs) && Number.isFinite(firstMs)) {
      next.timeToFirstInvestigationMs = Math.max(0, firstMs - anchorMs);
    }
  }

  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, JSON.stringify(next, null, 2) + "\n", { mode: 0o600 });
  chmodSync(path, 0o600);
  return next;
}
