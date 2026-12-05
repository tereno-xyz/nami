import { createHash } from "node:crypto";
import type { MarketAuditReport } from "@tereno/nami-markets";

export type SocialChannelId = "x" | "farcaster" | "discord" | "telegram";

export interface ShareableIntelligenceArtifact {
  contentHash: string;
  createdAt: string;
  venue: MarketAuditReport["venue"];
  subject: string;
  verdict: "allow" | "review" | "block";
  finding: string;
  context: string;
  reasonCodes: string[];
  evidenceRefs: string[];
  freshness: {
    observedAt: string;
    computedAtBlock?: number;
    validUntilBlock?: number;
  };
  limitations: string[];
  publicEvidenceUrl: string;
  installLink?: string;
  attribution: "Powered by Tereno";
}

export interface BuildArtifactOptions {
  includeInstallLink?: boolean;
  installUrl?: string;
}

const DEFAULT_INSTALL_URL = "https://github.com/tereno-xyz/nami";

/**
 * Transforms a real, verified Tereno MarketAuditReport into a bounded,
 * privacy-safe Shareable Intelligence Artifact.
 * Refuses synthetic/unavailable reports or reports lacking verifiable receipts/evidence.
 */
export function buildShareableArtifact(
  report: MarketAuditReport,
  options: BuildArtifactOptions = {},
): ShareableIntelligenceArtifact {
  if (report.overallVerdict === "unavailable") {
    throw new Error("Refused to create shareable artifact: audit verdict is unavailable.");
  }

  const primaryCheck = report.checks.find((c) => c.outcome.ok && c.outcome.envelope);
  if (!primaryCheck?.outcome.envelope) {
    throw new Error("Refused to create shareable artifact: no verified Tereno check envelope found.");
  }
  const env = primaryCheck.outcome.envelope;
  const publicEvidenceUrl =
    report.receiptUrls[0] ??
    (env.artifactId ? `https://www.tereno.xyz/evidence/${encodeURIComponent(env.artifactId)}` : "");

  if (!publicEvidenceUrl || !/^https:\/\//i.test(publicEvidenceUrl)) {
    throw new Error(
      "Refused to create shareable artifact: verifiable https:// public receiptUrl or artifactId is required.",
    );
  }

  const evidenceRefs: string[] = [];
  if (env.artifactId) evidenceRefs.push(env.artifactId);
  for (const r of report.receiptUrls) {
    if (!evidenceRefs.includes(r)) evidenceRefs.push(r);
  }

  const verdictLabel = report.overallVerdict.toUpperCase();
  const shortSubject =
    report.subject.startsWith("0x") && report.subject.length === 42
      ? `${report.subject.slice(0, 8)}…${report.subject.slice(-4)}`
      : report.subject.slice(0, 72);

  const finding =
    env.summary?.trim() ||
    `${report.venue} audit returned ${verdictLabel} (${report.reasonCodes.slice(0, 3).join(", ") || "bounded check"}).`;

  const context = `${report.venue.toUpperCase()} · ${shortSubject} (${primaryCheck.capabilityId})`;

  const limitations =
    report.limitations.length > 0
      ? report.limitations.slice(0, 2)
      : ["Bounded point-in-time Tereno verification; not a full audit or financial advice."];

  const freshness = {
    observedAt: env.observedAt ?? new Date().toISOString(),
    ...(env.computedAtBlock !== undefined ? { computedAtBlock: env.computedAtBlock } : {}),
    ...(env.validUntilBlock !== undefined ? { validUntilBlock: env.validUntilBlock } : {}),
  };

  const contentHash = createHash("sha256")
    .update(
      JSON.stringify({
        venue: report.venue,
        subject: report.subject.toLowerCase(),
        verdict: report.overallVerdict,
        reasonCodes: [...report.reasonCodes].sort(),
        publicEvidenceUrl,
      }),
    )
    .digest("hex");

  return {
    contentHash,
    createdAt: new Date().toISOString(),
    venue: report.venue,
    subject: report.subject,
    verdict: report.overallVerdict,
    finding: finding.slice(0, 220),
    context,
    reasonCodes: report.reasonCodes.slice(0, 5),
    evidenceRefs,
    freshness,
    limitations,
    publicEvidenceUrl,
    ...(options.includeInstallLink !== false
      ? { installLink: options.installUrl ?? DEFAULT_INSTALL_URL }
      : {}),
    attribution: "Powered by Tereno",
  };
}

export function formatArtifactForChannel(
  artifact: ShareableIntelligenceArtifact,
  channel: SocialChannelId,
): string {
  const freshnessTag = artifact.freshness.computedAtBlock
    ? `Block ${artifact.freshness.computedAtBlock}`
    : artifact.freshness.observedAt.slice(0, 16) + "Z";

  const limitNote = artifact.limitations[0]?.slice(0, 80) ?? "Bounded check; not financial advice.";

  if (channel === "x") {
    const base = [
      `[${artifact.verdict.toUpperCase()}] ${artifact.context}`,
      artifact.finding.slice(0, 110),
      `Receipt: ${artifact.publicEvidenceUrl}`,
      `${freshnessTag} · ${artifact.attribution}`,
    ].join("\n");
    return base.slice(0, 280);
  }

  if (channel === "farcaster") {
    const lines = [
      `[${artifact.verdict.toUpperCase()}] ${artifact.context}`,
      artifact.finding.slice(0, 120),
      `Limits: ${limitNote}`,
      `Receipt: ${artifact.publicEvidenceUrl}`,
      artifact.installLink ? `Run locally: ${artifact.installLink}` : null,
      `${freshnessTag} · ${artifact.attribution}`,
    ].filter(Boolean);
    return lines.join("\n").slice(0, 320);
  }

  const isBaseAddr = /^0x[a-fA-F0-9]{40}$/.test(artifact.subject);
  const reproduceCmd = isBaseAddr
    ? `npx @tereno/nami audit base ${artifact.subject} --free-trial`
    : null;

  if (channel === "telegram") {
    return [
      `[${artifact.verdict.toUpperCase()}] ${artifact.context}`,
      artifact.finding,
      artifact.reasonCodes.length > 0 ? `Signals: ${artifact.reasonCodes.join(", ")}` : null,
      `Block/Freshness: ${freshnessTag}`,
      `Evidence: ${artifact.publicEvidenceUrl}`,
      reproduceCmd ? `Reproduce free: ${reproduceCmd}` : null,
      artifact.installLink ? `Agent: ${artifact.installLink}` : null,
      `Automated check — not financial advice · ${artifact.attribution}`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  const sanitizeDiscord = (s: string): string =>
    s
      .replace(/@(everyone|here)/gi, "[mention]")
      .replace(/<@[!&]?\d+>/g, "[mention]")
      .replace(/\[([^\]]*)\]\(([^)]*)\)/g, "$1");

  // Discord (full structured markdown, sanitized against mentions/link-spoofing)
  return [
    `**[${artifact.verdict.toUpperCase()}] ${sanitizeDiscord(artifact.context)}**`,
    sanitizeDiscord(artifact.finding),
    artifact.reasonCodes.length > 0 ? `• Reasons: \`${artifact.reasonCodes.map((r) => r.replace(/`/g, "")).join("`, `")}\`` : null,
    `• Freshness: ${freshnessTag}${artifact.freshness.validUntilBlock ? ` (valid until block ${artifact.freshness.validUntilBlock})` : ""}`,
    `• Limitations: ${sanitizeDiscord(artifact.limitations.join(" ; "))}`,
    `• Evidence: <${artifact.publicEvidenceUrl}>`,
    reproduceCmd ? `• Reproduce free: \`${reproduceCmd}\`` : null,
    artifact.installLink ? `• Run NAMI locally: <${artifact.installLink}>` : null,
    `_${artifact.attribution}_`,
  ]
    .filter(Boolean)
    .join("\n");
}
