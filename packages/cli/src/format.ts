import type { BudgetSummary } from "@tereno-xyz/nami-economics";
import type { MarketAuditReport } from "@tereno-xyz/nami-markets";

const USE_COLOR = !process.env.NO_COLOR && process.stdout.isTTY;

function paint(code: string, text: string): string {
  return USE_COLOR ? `\x1b[${code}m${text}\x1b[0m` : text;
}

export const style = {
  bold: (s: string) => paint("1", s),
  dim: (s: string) => paint("2", s),
  vermilion: (s: string) => paint("38;5;196", s),
  green: (s: string) => paint("32", s),
  yellow: (s: string) => paint("33", s),
  red: (s: string) => paint("31", s),
};

export function formatVerdictBadge(verdict: MarketAuditReport["overallVerdict"]): string {
  if (verdict === "allow") return style.green("ALLOW");
  if (verdict === "review") return style.yellow("REVIEW");
  if (verdict === "block") return style.red("BLOCK");
  return style.dim("UNAVAILABLE");
}

export function formatAuditReport(report: MarketAuditReport): string {
  const lines = [
    `${style.vermilion("■")} ${style.bold("NAMI // PRE-ACTION AUDIT")} ${style.dim(`[${report.venue}]`)}`,
    `  Subject:  ${report.subject}`,
    `  Verdict:  ${formatVerdictBadge(report.overallVerdict)}`,
    `  Cost:     $${report.totalPaidUsd.toFixed(4)} USDC`,
  ];

  if (report.reasonCodes.length > 0) {
    lines.push(`  Reasons:  ${report.reasonCodes.join(", ")}`);
  }

  for (const check of report.checks) {
    const env = check.outcome.envelope;
    const tag = check.outcome.ok
      ? `${env?.verdict.toUpperCase() ?? "OK"} · ${env?.cacheStatus ?? "unknown"} · $${check.outcome.paidUsd.toFixed(4)} (${check.outcome.rail})`
      : `FAILED (${check.outcome.policyReasonCode ?? check.outcome.error ?? "error"})`;
    lines.push(`  Check:    ${check.capabilityId} -> ${tag}`);
    if (env?.summary) lines.push(`            ${env.summary}`);
  }

  if (report.receiptUrls.length > 0) {
    lines.push(`  Receipts: ${report.receiptUrls.join(" | ")}`);
  }

  if (report.eligibility) {
    lines.push(`  Venue:    ${report.eligibility.reason}`);
  }

  if (report.limitations.length > 0) {
    lines.push(`  Limits:   ${report.limitations.slice(0, 3).join(" ; ")}`);
  }

  return lines.join("\n");
}

export function formatBudgetSummary(summary: BudgetSummary): string {
  return [
    `${style.vermilion("■")} ${style.bold("NAMI // ECONOMIC LEDGER")} ${style.dim(`(${summary.dayUtc} UTC)`)}`,
    `  Kill Switch:       ${summary.killSwitchActive ? style.red("ACTIVE (HALTED)") : style.green("OFF")}`,
    `  Intel USDC Today:  $${summary.intelSpentTodayUsd.toFixed(4)} / $${summary.intelDailyCapUsd.toFixed(2)} (remaining $${summary.intelRemainingTodayUsd.toFixed(4)})`,
    `  LLM Cost Today:    $${summary.llmSpentTodayUsd.toFixed(4)} / $${summary.llmDailyCapUsd.toFixed(2)}`,
    `  Credits Earned:    $${summary.creditsEarnedTotalUsd.toFixed(4)} (redeemed $${summary.creditsRedeemedTotalUsd.toFixed(4)})`,
    `  Total Calls:       ${summary.totalCalls} (hits: ${summary.cacheHitsTotal}, partial: ${summary.partialHitsTotal}, miss: ${summary.coldMissesTotal})`,
  ].join("\n");
}
