#!/usr/bin/env node
/**
 * Public NAMI Base Risk-Alert Worker ($0 USDC, $0 LLM)
 *
 * Polls Tereno's free public Base launches feed (`GET /api/v1/launches`),
 * filters ONLY high-signal technical risk findings (`block`, cannotSell,
 * high sell tax >= 5%, deployer cabal clusters, or optional `review`),
 * and publishes privacy-scrubbed, deduplicated alerts via `@tereno/nami-social`
 * to Telegram, Discord, and/or X.
 *
 * Defaults to DRY_RUN=true (prints previews without sending anything).
 *
 * Usage:
 *   node examples/public-nami-instance/run-base-alerts.mjs --once
 *   node examples/public-nami-instance/run-base-alerts.mjs --once --include-review
 *   NAMI_SOCIAL_ENABLED=true NAMI_SOCIAL_DRY_RUN=false \
 *     NAMI_SOCIAL_CHANNELS=telegram,discord \
 *     NAMI_TELEGRAM_BOT_TOKEN=... NAMI_TELEGRAM_CHAT_ID=@your_channel \
 *     node examples/public-nami-instance/run-base-alerts.mjs --interval 300
 */

import { EconomicLedger, loadEconomicConfig, PolicyGuard } from "../../packages/economics/dist/index.js";
import {
  buildShareableArtifact,
  DiscordSocialConnector,
  loadSocialPolicyConfig,
  SocialPublisher,
  TelegramSocialConnector,
  XSocialConnector,
} from "../../packages/social/dist/index.js";

const args = new Set(process.argv.slice(2));
const once = args.has("--once");
const includeReview = args.has("--include-review") || process.env.NAMI_ALERT_INCLUDE_REVIEW === "true";
const intervalIdx = process.argv.indexOf("--interval");
const intervalSec = Math.max(60, Number(intervalIdx >= 0 ? process.argv[intervalIdx + 1] : 300) || 300);

const econConfig = loadEconomicConfig({
  ...process.env,
  NAMI_DRY_RUN: "true",
  NAMI_EXECUTION_ENABLED: "false",
  NAMI_PRIVATE_ONLY: "true",
  NAMI_ENABLE_PREDICTION_MARKETS: "false",
});
const ledger = new EconomicLedger(econConfig.ledgerPath);
const policyGuard = new PolicyGuard(econConfig, ledger);
const socialPolicy = loadSocialPolicyConfig(econConfig, process.env);

const rawChannels = (process.env.NAMI_SOCIAL_CHANNELS || "telegram,discord")
  .split(",")
  .map((c) => c.trim().toLowerCase())
  .filter((c) => ["telegram", "discord", "x"].includes(c));
const channels = rawChannels.length > 0 ? rawChannels : ["telegram"];

const publisher = new SocialPublisher(socialPolicy, policyGuard, [
  new TelegramSocialConnector(process.env),
  new DiscordSocialConnector(process.env),
  new XSocialConnector(process.env),
]);

const terenoBase = econConfig.terenoApiUrl.replace(/\/+$/, "");

function isHighSignalRisk(launch) {
  const c = launch?.check;
  if (!c || !/^0x[a-fA-F0-9]{40}$/.test(String(launch.address ?? ""))) return false;
  if (c.verdict === "block") return true;
  if (c.canSell === false) return true;
  if (typeof c.sellTaxBps === "number" && c.sellTaxBps >= 500) return true;
  if (typeof c.cabalClusterCount === "number" && c.cabalClusterCount > 0) return true;
  if (c.deployerLinked === true) return true;
  if (includeReview && c.verdict === "review" && Array.isArray(c.reasonCodes) && c.reasonCodes.length > 0) {
    return true;
  }
  return false;
}

function sanitizeAlertText(raw, maxLen = 40) {
  return String(raw ?? "")
    .replace(/[\r\n\t\x00-\x1f\x7f]/g, " ")
    .replace(/https?:\/\/\S+/gi, "[link]")
    .replace(/@(everyone|here)/gi, "[mention]")
    .replace(/[<@>[\]()*_`~]/g, "")
    .trim()
    .slice(0, maxLen);
}

function buildFindingSummary(launch) {
  const c = launch.check;
  const rawSym = typeof c.symbol === "string" ? c.symbol.trim() : "";
  const safeSym = /^[A-Za-z0-9._-]{1,16}$/.test(rawSym) ? `$${rawSym}` : launch.address.slice(0, 10);
  const parts = [];
  if (c.canSell === false) parts.push("sell exit simulation failed (potential honeypot)");
  if (typeof c.sellTaxBps === "number" && c.sellTaxBps >= 500) {
    parts.push(`high sell tax ${(c.sellTaxBps / 100).toFixed(1)}%`);
  }
  if (typeof c.cabalClusterCount === "number" && c.cabalClusterCount > 0) {
    parts.push(`${c.cabalClusterCount} deployer-funded cluster(s)`);
  }
  if (c.deployerLinked) parts.push("deployer-linked top holders");
  if (typeof c.top10ConcentrationPct === "number" && c.top10ConcentrationPct >= 50) {
    parts.push(`top-10 concentration ${c.top10ConcentrationPct.toFixed(1)}%`);
  }
  if (parts.length === 0) {
    const safeCodes = (Array.isArray(c.reasonCodes) ? c.reasonCodes : [])
      .slice(0, 3)
      .map((code) => sanitizeAlertText(code, 32))
      .filter(Boolean);
    parts.push(`flagged ${safeCodes.join(", ") || "risk signals"}`);
  }
  const safeSignal = sanitizeAlertText(launch.signal || "new pool", 32) || "new pool";
  return `Base launch ${safeSym} (${safeSignal}): ${parts.join("; ")}.`;
}

function launchToAuditReport(launch) {
  const c = launch.check;
  const verdict = c.verdict === "block" || c.canSell === false ? "block" : "review";
  const summary = buildFindingSummary(launch);
  const evidenceUrl = `${terenoBase}/api/v1/context-graph/${encodeURIComponent(launch.address)}`;
  return {
    venue: "base",
    subject: launch.address,
    overallVerdict: verdict,
    reasonCodes: Array.isArray(c.reasonCodes) ? c.reasonCodes : [],
    totalPaidUsd: 0,
    receiptUrls: [evidenceUrl],
    limitations: ["Automated point-in-time Base launch check; can be wrong or out of date. Not financial advice."],
    checks: [
      {
        capabilityId: "token.launch.guard",
        outcome: {
          ok: true,
          rail: "free_trial",
          paidUsd: 0,
          envelope: {
            verdict,
            reasonCodes: Array.isArray(c.reasonCodes) ? c.reasonCodes : [],
            summary,
            receiptUrl: evidenceUrl,
            observedAt: launch.observedAt || new Date().toISOString(),
            computedAtBlock: typeof c.computedAtBlock === "number" ? c.computedAtBlock : undefined,
            cacheStatus: "hit",
            raw: launch,
          },
        },
      },
    ],
  };
}

let tickInFlight = false;
async function runTick() {
  if (tickInFlight) return;
  if (policyGuard.isKillSwitchActive()) {
    console.log(`[${new Date().toISOString()}] Kill Switch active — skipping alert tick.`);
    return;
  }
  tickInFlight = true;
  try {
    const res = await fetch(`${terenoBase}/api/v1/launches?limit=50&via=nami`, {
      headers: { accept: "application/json", "x-tereno-client": "nami-public-alerts/0.2.1" },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) throw new Error(`Tereno /api/v1/launches returned HTTP ${res.status}`);
    const data = await res.json();
    const launches = Array.isArray(data.launches) ? data.launches : [];
    const flagged = launches.filter(isHighSignalRisk);

    console.log(
      `[${new Date().toISOString()}] Scanned ${launches.length} checked Base launches (${data.verdicts?.block ?? 0} block, ${data.verdicts?.review ?? 0} review, ${data.highSellTax ?? 0} highSellTax) -> ${flagged.length} alert candidate(s).`,
    );

    const forceDryRun = socialPolicy.dryRun || !socialPolicy.enabled;
    for (const launch of flagged.slice(0, socialPolicy.maxPostsPerDay)) {
      if (policyGuard.isKillSwitchActive()) break;
      const artifact = buildShareableArtifact(launchToAuditReport(launch), {
        includeInstallLink: process.env.NAMI_SOCIAL_INCLUDE_INSTALL_LINK !== "false",
        installUrl: process.env.NAMI_SOCIAL_INSTALL_URL || "https://github.com/tereno-xyz/nami",
      });
      const out = await publisher.publish(artifact, channels, { forceDryRun });
      if (!out.allowed) {
        console.log(`  [SKIPPED] ${launch.address}: ${out.reason}`);
        continue;
      }
      for (const r of out.receipts) {
        if (r.dryRun) {
          console.log(`\n--- [DRY-RUN PREVIEW · ${r.channel.toUpperCase()}] ---\n${r.payloadPreview}\n----------------------------------------`);
        } else if (r.ok) {
          console.log(`  [PUBLISHED · ${r.channel}] ${launch.address} ${r.url || r.externalId || ""}`);
        } else {
          console.log(`  [SKIP/ERR · ${r.channel}] ${launch.address}: ${r.error}`);
        }
      }
    }
  } finally {
    tickInFlight = false;
  }
}

await runTick();
if (!once) {
  console.log(`Watching Base launches every ${intervalSec}s (dryRun=${socialPolicy.dryRun || !socialPolicy.enabled}, channels=${channels.join(",")})...`);
  setInterval(() => {
    runTick().catch((err) => console.error(`[tick error] ${err instanceof Error ? err.message : String(err)}`));
  }, intervalSec * 1000);
}
