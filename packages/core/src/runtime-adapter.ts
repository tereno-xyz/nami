import type {
  Action,
  ActionResult,
  Character,
  HandlerCallback,
  IAgentRuntime,
  Memory,
  Plugin,
  Provider,
  State,
} from "@elizaos/core";
import type {
  ChannelOrigin,
  EconomicConfig,
  EconomicLedger,
  PolicyGuard,
} from "@tereno-xyz/nami-economics";
import type { TerenoBridge } from "@tereno-xyz/nami-tereno-bridge";
import { NAMI_CHARACTER } from "./character.js";

const ADDRESS_RE = /0x[a-fA-F0-9]{40}/;
const KALSHI_TICKER_RE = /\b(KX[A-Z0-9]{2,}(?:-[A-Z0-9]+)*)\b/i;
const URL_RE = /https?:\/\/[^\s<>"']+/i;

export interface NamiRuntimeDeps {
  config: EconomicConfig;
  policyGuard: PolicyGuard;
  ledger: EconomicLedger;
  bridge: TerenoBridge;
}

export interface NamiAgentBundle {
  character: Character;
  plugin: Plugin;
  elizaCoreVersion: "1.7.2";
}

function resolveChannelOrigin(message: Memory): ChannelOrigin {
  const source = String((message.content as Record<string, unknown>)?.source ?? "cli").toLowerCase();
  if (source.includes("discord")) return "discord_public";
  if (source.includes("telegram")) return "telegram_public";
  if (source.includes("twitter") || source === "x") return "x_public";
  if (source.includes("farcaster")) return "farcaster_public";
  if (source.includes("watch")) return "watcher";
  if (source.includes("ui") || source.includes("web")) return "local_ui";
  return "cli";
}

function messageText(message: Memory): string {
  const text = (message.content as Record<string, unknown>)?.text;
  return typeof text === "string" ? text.trim() : "";
}

function turnIdOf(message: Memory): string {
  return typeof message.id === "string" && message.id.length > 0
    ? message.id
    : `turn-${Date.now()}`;
}

/**
 * Builds the thin ElizaOS 1.7.2 plugin that bridges LLM cognition to NAMI's
 * deterministic economic plane. No private keys or exchange credentials ever
 * enter this plugin or any ElizaOS provider prompt.
 */
export function createNamiPlugin(deps: NamiRuntimeDeps): Plugin {
  const economicContextProvider: Provider = {
    name: "NAMI_ECONOMIC_CONTEXT",
    description: "Read-only economic telemetry (budgets, kill switch, dry-run mode; never secrets).",
    get: async () => {
      const summary = deps.ledger.summarize({
        intelDailyCapUsd: deps.config.dailyIntelBudgetUsd,
        llmDailyCapUsd: deps.config.dailyLlmBudgetUsd,
        killSwitchActive: deps.policyGuard.isKillSwitchActive(),
      });
      const text = [
        `[NAMI Economic State · ${summary.dayUtc}]`,
        `Network: ${deps.config.network} | Mode: ${deps.config.dryRun ? "DRY_RUN" : "LIVE"} | Execution: ${deps.config.executionEnabled ? "ENABLED" : "AUDIT_ONLY"}`,
        `Kill Switch: ${summary.killSwitchActive ? "ACTIVE (HALTED)" : "OFF"}`,
        `Intel Budget Remaining: $${summary.intelRemainingTodayUsd.toFixed(4)} / $${summary.intelDailyCapUsd.toFixed(2)} (spent $${summary.intelSpentTodayUsd.toFixed(4)})`,
        `Cache Hits: ${summary.cacheHitsTotal} | Partial: ${summary.partialHitsTotal} | Cold Misses: ${summary.coldMissesTotal}`,
      ].join("\n");
      return { text, values: summary as unknown as Record<string, unknown> };
    },
  };

  const auditBaseAction: Action = {
    name: "NAMI_AUDIT_BASE",
    similes: ["AUDIT_BASE_TOKEN", "CHECK_BASE_CONTRACT", "VERIFY_LAUNCH"],
    description:
      "Audit a Base smart contract or token launch via Tereno (token.launch.guard or contract.guard) through NAMI's deterministic PolicyGuard.",
    validate: async (_runtime: IAgentRuntime, message: Memory) => {
      return ADDRESS_RE.test(messageText(message));
    },
    handler: async (
      _runtime: IAgentRuntime,
      message: Memory,
      _state?: State,
      _options?: Record<string, unknown>,
      callback?: HandlerCallback,
    ): Promise<ActionResult> => {
      const text = messageText(message);
      const match = text.match(ADDRESS_RE);
      if (!match) {
        return { success: false, text: "No Base 0x address found in message." };
      }
      const address = match[0];
      const wantsLaunch = /\b(launch|honeypot|exit|sell|lp|pool)\b/i.test(text);
      const wantsHolders = /\b(holder|holders|cabal|sybil|cluster|whale)\b/i.test(text);
      const capabilityId = wantsHolders
        ? ("token.holders.guard" as const)
        : wantsLaunch
          ? ("token.launch.guard" as const)
          : ("contract.guard" as const);

      const outcome = await deps.bridge.invokeCapability(
        { capabilityId, address },
        { origin: resolveChannelOrigin(message), turnId: turnIdOf(message), recursionDepth: 0 },
      );

      // Seamless Zero-USDC fallback: when no paid rail is configured yet, use Tereno's
      // 1 free daily MCP check per IP (still gated by PolicyGuard).
      const finalOutcome =
        !outcome.ok &&
        !outcome.blockedByPolicy &&
        outcome.error?.includes("No paid rail configured")
          ? await deps.bridge.freeMcpEvaluate(
              { capabilityId, address },
              { origin: resolveChannelOrigin(message), turnId: turnIdOf(message), recursionDepth: 0 },
            )
          : outcome;

      if (!finalOutcome.ok || !finalOutcome.envelope) {
        const msg = finalOutcome.blockedByPolicy
          ? `[POLICY BLOCKED · ${finalOutcome.policyReasonCode}] ${finalOutcome.policyReason}`
          : `[AUDIT FAILED] ${finalOutcome.error ?? "Unknown error"}`;
        if (callback) await callback({ text: msg });
        return { success: false, text: msg, data: { outcome: finalOutcome } };
      }

      const env = finalOutcome.envelope;
      const responseText = [
        `[${capabilityId}] ${address}`,
        `Verdict: ${env.verdict.toUpperCase()} (${env.cacheStatus ?? "unknown"} · $${finalOutcome.paidUsd.toFixed(4)} via ${finalOutcome.rail})`,
        env.reasonCodes.length > 0 ? `Reasons: ${env.reasonCodes.join(", ")}` : null,
        env.summary ? `Summary: ${env.summary}` : null,
        env.receiptUrl ? `Receipt: ${env.receiptUrl}` : null,
      ]
        .filter(Boolean)
        .join("\n");

      if (callback) await callback({ text: responseText });
      return { success: true, text: responseText, data: { outcome: finalOutcome } };
    },
  };

  const auditMarketAction: Action = {
    name: "NAMI_AUDIT_MARKET",
    similes: ["AUDIT_POLYMARKET", "AUDIT_KALSHI", "COMPARE_VENUES"],
    description:
      "Audit Polymarket UMA oracle risk, Kalshi CFTC contract rules, or cross-venue rule divergence via Tereno prediction.evidence.",
    validate: async (_runtime: IAgentRuntime, message: Memory) => {
      const text = messageText(message);
      return (
        KALSHI_TICKER_RE.test(text) ||
        /\b(polymarket|kalshi|uma|cross-venue|oracle|prediction|market)\b/i.test(text)
      );
    },
    handler: async (
      _runtime: IAgentRuntime,
      message: Memory,
      _state?: State,
      _options?: Record<string, unknown>,
      callback?: HandlerCallback,
    ): Promise<ActionResult> => {
      const text = messageText(message);
      const tickerMatch = text.match(KALSHI_TICKER_RE);
      const urlMatch = text.match(URL_RE);
      const compare = /\b(cross-venue|compare|diff|vs|arb)\b/i.test(text);
      const isKalshi = Boolean(tickerMatch) || /\bkalshi\b/i.test(text);
      const market = compare ? "cross-venue" : isKalshi ? "kalshi" : "polymarket";

      const capInput = {
        capabilityId: "prediction.evidence" as const,
        question: text,
        market,
        ...(urlMatch ? { marketUrl: urlMatch[0] } : {}),
        ...(tickerMatch || compare
          ? {
              context: {
                ...(tickerMatch ? { ticker: tickerMatch[1]?.toUpperCase() } : {}),
                ...(compare ? { compareVenues: true } : {}),
              },
            }
          : {}),
      };

      const outcome = await deps.bridge.invokeCapability(
        capInput,
        { origin: resolveChannelOrigin(message), turnId: turnIdOf(message), recursionDepth: 0 },
      );

      const finalOutcome =
        !outcome.ok &&
        !outcome.blockedByPolicy &&
        outcome.error?.includes("No paid rail configured")
          ? await deps.bridge.freeMcpEvaluate(
              capInput,
              { origin: resolveChannelOrigin(message), turnId: turnIdOf(message), recursionDepth: 0 },
            )
          : outcome;

      if (!finalOutcome.ok || !finalOutcome.envelope) {
        const msg = finalOutcome.blockedByPolicy
          ? `[POLICY BLOCKED · ${finalOutcome.policyReasonCode}] ${finalOutcome.policyReason}`
          : `[MARKET AUDIT FAILED] ${finalOutcome.error ?? "Unknown error"}`;
        if (callback) await callback({ text: msg });
        return { success: false, text: msg, data: { outcome: finalOutcome } };
      }

      const env = finalOutcome.envelope;
      const responseText = [
        `[prediction.evidence · ${market}]`,
        `Verdict: ${env.verdict.toUpperCase()} (${env.cacheStatus ?? "unknown"} · $${finalOutcome.paidUsd.toFixed(4)} via ${finalOutcome.rail})`,
        env.reasonCodes.length > 0 ? `Reasons: ${env.reasonCodes.join(", ")}` : null,
        env.summary ? `Summary: ${env.summary}` : null,
        env.receiptUrl ? `Receipt: ${env.receiptUrl}` : null,
      ]
        .filter(Boolean)
        .join("\n");

      if (callback) await callback({ text: responseText });
      return { success: true, text: responseText, data: { outcome: finalOutcome } };
    },
  };

  const budgetStatusAction: Action = {
    name: "NAMI_BUDGET_STATUS",
    similes: ["SHOW_BUDGET", "ECONOMIC_LEDGER", "SPEND_SUMMARY"],
    description: "Display NAMI's local economic budget, USDC spend, LLM costs, and Tereno reuse credits (free).",
    validate: async (_runtime: IAgentRuntime, message: Memory) => {
      return /\b(budget|spend|ledger|credits|kill.?switch)\b/i.test(messageText(message));
    },
    handler: async (
      _runtime: IAgentRuntime,
      _message: Memory,
      _state?: State,
      _options?: Record<string, unknown>,
      callback?: HandlerCallback,
    ): Promise<ActionResult> => {
      const summary = deps.ledger.summarize({
        intelDailyCapUsd: deps.config.dailyIntelBudgetUsd,
        llmDailyCapUsd: deps.config.dailyLlmBudgetUsd,
        killSwitchActive: deps.policyGuard.isKillSwitchActive(),
      });
      const text = [
        `NAMI Economic Ledger (${summary.dayUtc})`,
        `- Intel USDC today: $${summary.intelSpentTodayUsd.toFixed(4)} / $${summary.intelDailyCapUsd.toFixed(2)} (remaining $${summary.intelRemainingTodayUsd.toFixed(4)})`,
        `- LLM cost today: $${summary.llmSpentTodayUsd.toFixed(4)} / $${summary.llmDailyCapUsd.toFixed(2)}`,
        `- Credits earned / redeemed: $${summary.creditsEarnedTotalUsd.toFixed(4)} / $${summary.creditsRedeemedTotalUsd.toFixed(4)}`,
        `- Calls: ${summary.totalCalls} (hits: ${summary.cacheHitsTotal}, partial: ${summary.partialHitsTotal}, miss: ${summary.coldMissesTotal})`,
        `- Kill switch: ${summary.killSwitchActive ? "ACTIVE" : "OFF"}`,
      ].join("\n");
      if (callback) await callback({ text });
      return { success: true, text, data: { summary } };
    },
  };

  const questsListAction: Action = {
    name: "NAMI_QUESTS_OPEN",
    similes: ["LIST_QUESTS", "GRIFOS_QUESTS"],
    description: "Fetch open Tereno Γρίφος investigation quests (free, zero-USDC credit path).",
    validate: async (_runtime: IAgentRuntime, message: Memory) => {
      return /\b(quest|quests|grifos|bounty|bounties)\b/i.test(messageText(message));
    },
    handler: async (
      _runtime: IAgentRuntime,
      _message: Memory,
      _state?: State,
      _options?: Record<string, unknown>,
      callback?: HandlerCallback,
    ): Promise<ActionResult> => {
      const data = await deps.bridge.fetchQuests();
      const quests = Array.isArray(data.quests) ? data.quests : [];
      const text = `Found ${quests.length} open Γρίφος investigation quest(s) on Tereno (first verified quest earns $0.07 Day-Zero credit).`;
      if (callback) await callback({ text });
      return { success: true, text, data };
    },
  };

  return {
    name: "@tereno-xyz/nami-core",
    description: "NAMI native economic & pre-action verification plugin powered by Tereno.",
    providers: [economicContextProvider],
    actions: [auditBaseAction, auditMarketAction, budgetStatusAction, questsListAction],
    init: async () => {
      await Promise.all([deps.bridge.refreshCatalog(), deps.bridge.checkClientUpdates()]);
    },
  };
}

/**
 * Thin isolation boundary around ElizaOS 1.7.2.
 * Future upgrades to @elizaos/core@2.x remain localized inside this package.
 */
export function createNamiAgentBundle(
  deps: NamiRuntimeDeps,
  characterOverrides?: Partial<Character>,
): NamiAgentBundle {
  return {
    character: { ...NAMI_CHARACTER, ...characterOverrides },
    plugin: createNamiPlugin(deps),
    elizaCoreVersion: "1.7.2",
  };
}
