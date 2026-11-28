import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { NamiChatSession } from "@tereno-xyz/nami-core";
import {
  HARD_MAX_CALL_USD,
  HARD_MAX_DAILY_INTEL_USD,
  HARD_MAX_DAILY_LLM_USD,
  type EconomicConfig,
  type EconomicLedger,
  type PolicyGuard,
} from "@tereno-xyz/nami-economics";
import type {
  BaseAdapter,
  KalshiAdapter,
  NamiWatchDaemon,
  PolymarketAdapter,
  QuestWorker,
} from "@tereno-xyz/nami-markets";
import { NAMI_CLIENT_VERSION, type TerenoBridge } from "@tereno-xyz/nami-tereno-bridge";
import {
  attachCompanionWebSocket,
  parseCosmeticCommand,
  type CompanionBridgeHandle,
  type CompanionEvent,
} from "./companion-bridge.js";
import { renderAgentDashboardHtml } from "./ui.js";

export interface DashboardOptions {
  config: EconomicConfig;
  ledger: EconomicLedger;
  policyGuard: PolicyGuard;
  watcher?: NamiWatchDaemon;
  chatSession?: NamiChatSession;
  bridge?: TerenoBridge;
  baseAdapter?: BaseAdapter;
  polymarketAdapter?: PolymarketAdapter;
  kalshiAdapter?: KalshiAdapter;
  questWorker?: QuestWorker;
  port?: number;
  avatarPath?: string;
  characterDir?: string;
}

export interface RunningDashboard {
  server: Server;
  url: string;
  port: number;
  companionWsUrl: string;
  companionTokenPath: string;
  broadcastCompanionEvent(event: CompanionEvent): void;
  close(): Promise<void>;
}

function defaultAvatarPath(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(here, "../assets/nami-avatar.png"),
    resolve(here, "../../assets/nami-avatar.png"),
    resolve(here, "../../../assets/nami-avatar.png"),
    resolve(process.cwd(), "assets/nami-avatar.png"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return candidates[0]!;
}

function defaultCharacterDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(here, "../assets/characters/nami-bust-v1"),
    resolve(here, "../../assets/characters/nami-bust-v1"),
    resolve(here, "../../../assets/characters/nami-bust-v1"),
    resolve(here, "../../../../assets/characters/nami-bust-v1"),
    resolve(process.cwd(), "assets/characters/nami-bust-v1"),
  ];
  for (const candidate of candidates) {
    if (existsSync(join(candidate, "rig.json"))) return candidate;
  }
  return candidates[0]!;
}

function setSecurityHeaders(res: ServerResponse): void {
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cache-Control", "no-store");
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolveBody, rejectBody) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > 8192) {
        rejectBody(new Error("Payload too large"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8").trim();
        resolveBody(text ? (JSON.parse(text) as Record<string, unknown>) : {});
      } catch (err) {
        rejectBody(err);
      }
    });
    req.on("error", rejectBody);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function buildRecommendations(options: DashboardOptions): Array<{ title: string; detail: string }> {
  const recs: Array<{ title: string; detail: string }> = [];
  if (options.policyGuard.isKillSwitchActive()) {
    recs.push({
      title: "Kill Switch is active",
      detail: "Release the Kill Switch in the top bar when ready to resume paid Tereno checks or watcher ticks.",
    });
    return recs;
  }
  if (!options.config.intelWalletAddress && !options.config.prepaidTokenConfigured) {
    recs.push({
      title: "Run your first Zero-USDC audit",
      detail: "Open Investigate -> Base or Kalshi Cross-Venue with 'Free Daily MCP Trial' ($0) to see a real bounded Tereno verdict and receipt.",
    });
    recs.push({
      title: "Unlock $0.07 Day-Zero quest credits",
      detail: "Run `nami init` to generate a local 0600 encrypted Base Intel Wallet, then solve 1 local byo_compute quest under Work.",
    });
  } else {
    recs.push({
      title: "Diff Kalshi CFTC vs Polymarket UMA rules",
      detail: "Use Investigate -> Kalshi & Cross-Venue before placing cross-venue bets to catch early-close or 50-50 resolution traps.",
    });
  }
  const openQuests = options.watcher?.getDiscoveries().openQuests.length ?? 0;
  if (openQuests > 0) {
    recs.push({
      title: `${openQuests} open Γρίφος quest(s) available`,
      detail: "Run a local byo_compute bytecode check under Work to earn non-transferable credits + 20% reuse dividends.",
    });
  }
  return recs;
}

/**
 * Starts NAMI's local-only 7-view Agent-Centric Console bound strictly to 127.0.0.1.
 * Never exposes private keys, keystores, or prepaid tokens over HTTP.
 */
export async function startLocalDashboard(options: DashboardOptions): Promise<RunningDashboard> {
  const avatarFile = options.avatarPath ?? defaultAvatarPath();
  const characterRoot = resolve(options.characterDir ?? defaultCharacterDir());
  let companion: CompanionBridgeHandle | null = null;
  const emitCompanion = (ev: CompanionEvent) => companion?.broadcast(ev);

  // Connect chat engine to live read-only local activity & safe $0 quest dry-run hook
  options.chatSession?.attachRuntimeHooks({
    getLiveActivity: () => {
      const stats = options.watcher?.getStats();
      const disc = options.watcher?.getDiscoveries();
      const evs = options.watcher?.getRecentEvents(8) ?? [];
      return {
        watcherRunning: Boolean(stats?.running),
        watcherPaused: Boolean(stats?.paused),
        seenLaunches: stats?.seenLaunches ?? 0,
        openQuestsCount: disc?.openQuests.length ?? 0,
        recentEvents: evs.map((e) => ({ at: e.at, kind: e.kind, summary: e.summary })),
        recentLaunches: (disc?.launches ?? []).slice(0, 6).map((l) => ({
          title: l.title,
          subject: l.subject,
          verdict: l.verdict,
        })),
      };
    },
    runSafeQuestDryRun: async (questId?: string) => {
      if (!options.questWorker) {
        return "Quest worker is not attached. Open the Work tab or run `nami quest solve --dry-run`.";
      }
      const r = await options.questWorker.solveContractQuest({ questId, dryRun: true });
      emitCompanion({
        type: "notification",
        at: new Date().toISOString(),
        state: "quest_completed",
        text: `Dry-run verified ${r.questId} (${r.localInspection.verdict.toUpperCase()})`,
      });
      return [
        `[Γρίφος Dry-Run · $0 byo_compute] ${r.questId}`,
        `- Target: ${r.target}`,
        `- Block: ${r.localInspection.computedAtBlock} · ${r.localInspection.bytecodeBytes} bytes · Verdict: ${r.localInspection.verdict.toUpperCase()}`,
        `- Note: ${r.note}`,
        `To submit for real credit ($0.07 Day-Zero / $0.005 + 20% reuse), click "Claim & Submit Next Quest" in Work or run \`nami quest solve\`.`,
      ].join("\n");
    },
  });

  const server = createServer(async (req, res) => {
    setSecurityHeaders(res);
    const url = new URL(req.url ?? "/", "http://127.0.0.1");

    if (req.method === "GET" && url.pathname === "/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(renderAgentDashboardHtml());
      return;
    }

    if (req.method === "GET" && url.pathname === "/assets/nami-avatar.png") {
      if (existsSync(avatarFile)) {
        res.writeHead(200, { "content-type": "image/png" });
        res.end(readFileSync(avatarFile));
      } else {
        res.writeHead(404);
        res.end("Avatar not found");
      }
      return;
    }

    // Serve declarative Open Character Format (.nami) assets safely (read-only, zero path traversal)
    if (req.method === "GET" && url.pathname.startsWith("/character/")) {
      const rel = decodeURIComponent(url.pathname.slice("/character/".length));
      if (!rel || rel.includes("..") || rel.includes("\\") || rel.startsWith("/")) {
        sendJson(res, 400, { error: "Invalid character asset path." });
        return;
      }
      const allowedExt = /\.(json|png|webp|txt|md)$/i;
      if (!allowedExt.test(rel)) {
        sendJson(res, 403, { error: "Only declarative character assets (.json/.png/.webp) are allowed." });
        return;
      }
      const target = resolve(characterRoot, rel);
      if (!target.startsWith(characterRoot + "/") || !existsSync(target)) {
        res.writeHead(404);
        res.end("Character asset not found");
        return;
      }
      const mime = rel.endsWith(".png")
        ? "image/png"
        : rel.endsWith(".webp")
          ? "image/webp"
          : rel.endsWith(".json")
            ? "application/json; charset=utf-8"
            : "text/plain; charset=utf-8";
      res.writeHead(200, { "content-type": mime });
      res.end(readFileSync(target));
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/companion-session") {
      // Strictly localhost same-origin bootstrap for the embedded companion rig in the dashboard
      if (req.headers.origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(req.headers.origin)) {
        sendJson(res, 403, { error: "Forbidden origin" });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        wsUrl: companion?.wsUrl ?? null,
        token: companion?.token ?? null,
        characterBaseUrl: "/character",
      });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/state") {
      const budget = options.ledger.summarize({
        intelDailyCapUsd: options.config.dailyIntelBudgetUsd,
        llmDailyCapUsd: options.config.dailyLlmBudgetUsd,
        killSwitchActive: options.policyGuard.isKillSwitchActive(),
      });
      const tokenTier =
        options.bridge && options.config.intelWalletAddress
          ? await options.bridge.checkTokenDelegation(options.config.intelWalletAddress).catch(() => null)
          : null;

      sendJson(res, 200, {
        version: NAMI_CLIENT_VERSION,
        network: options.config.network,
        baseRpcUrl: options.config.baseRpcUrl,
        killSwitchPath: options.config.killSwitchPath,
        intelWalletAddress: options.config.intelWalletAddress ?? null,
        prepaidKeyConfigured: options.config.prepaidTokenConfigured,
        caps: {
          maxPriceUsd: options.config.maxPriceUsd,
          dailyIntelBudgetUsd: options.config.dailyIntelBudgetUsd,
          dailyLlmBudgetUsd: options.config.dailyLlmBudgetUsd,
        },
        safety: {
          dryRun: options.config.dryRun,
          executionEnabled: options.config.executionEnabled,
          privateOnly: options.config.privateOnly,
          failMode: options.config.failMode,
        },
        budget,
        tokenTier,
        chat: options.chatSession
          ? { enabled: true, ...options.chatSession.getActiveProvider() }
          : { enabled: false, provider: "none", model: "none" },
        watcher: options.watcher?.getStats() ?? null,
        discoveries: options.watcher?.getDiscoveries() ?? { launches: [], openQuests: [], lastTickAt: null },
        watchEvents: options.watcher?.getRecentEvents(30) ?? [],
        recentLedger: [...options.ledger.allEntries()].reverse().slice(0, 30),
        recommendations: buildRecommendations(options),
      });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/chat") {
      if (!options.chatSession) {
        sendJson(res, 503, { ok: false, error: "Chat session is not attached to this dashboard." });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const message = typeof body.message === "string" ? body.message.trim() : "";
        if (!message || message.length > 2000) {
          sendJson(res, 400, { ok: false, error: "Message must be 1–2000 characters." });
          return;
        }
        const cosmetic = parseCosmeticCommand(message);
        if (cosmetic) {
          emitCompanion({
            type: "cosmetic",
            at: new Date().toISOString(),
            state: cosmetic.state,
            expression: cosmetic.expression,
            gesture: cosmetic.gesture,
            outfitAction: cosmetic.outfitAction,
            outfitId: cosmetic.outfitId,
            cosmetic: true,
            text: cosmetic.reply,
            costUsd: 0,
          });
          sendJson(res, 200, {
            ok: true,
            result: {
              reply: cosmetic.reply,
              mode: "cosmetic",
              actionName: "NAMI_COSMETIC",
              provider: "none",
              estimatedLlmCostUsd: 0,
              cosmetic,
            },
          });
          return;
        }
        emitCompanion({
          type: "state",
          at: new Date().toISOString(),
          state: /0x[a-fA-F0-9]{40}|\bKX[A-Z0-9]{2,}|polymarket\.com|kalshi\.com/i.test(message)
            ? "investigating"
            : "thinking",
        });
        const result = await options.chatSession.send(message, "local_ui");
        emitCompanion({
          type: "chat_reply",
          at: new Date().toISOString(),
          state: result.reply.toUpperCase().includes("[BLOCK]") ? "risk_detected" : "speaking",
          text: result.reply,
          costUsd: result.estimatedLlmCostUsd ?? 0,
          provider: result.provider,
        });
        sendJson(res, 200, { ok: true, result });
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/investigate") {
      try {
        const body = await readJsonBody(req);
        const market = String(body.market ?? "base");
        const rail = String(body.rail ?? "auto");
        const hasPaidRail = Boolean(options.config.intelWalletAddress || options.config.prepaidTokenConfigured);
        const useFreeTrial = rail === "free_trial" || (rail === "auto" && !hasPaidRail);
        const useCredit = rail === "credit";
        const meta = { origin: "local_ui" as const, turnId: `ui-inv-${Date.now()}` };
        emitCompanion({
          type: "state",
          at: new Date().toISOString(),
          state: "investigating",
          text: `Investigating ${market}…`,
        });

        if (market === "base") {
          if (!options.baseAdapter) {
            sendJson(res, 503, { ok: false, error: "BaseAdapter not attached." });
            return;
          }
          const report = await options.baseAdapter.audit(
            {
              address: String(body.address ?? ""),
              mode: (body.baseMode as "launch" | "contract" | "holders" | "full") ?? "contract",
              useFreeTrial,
              useCredit,
            },
            meta,
          );
          emitCompanion({
            type: "notification",
            at: new Date().toISOString(),
            state: report.overallVerdict === "block" || report.overallVerdict === "review" ? "risk_detected" : "speaking",
            text: `Base audit [${report.overallVerdict.toUpperCase()}]: ${report.reasonCodes.slice(0, 2).join(", ") || "complete"}`,
            costUsd: report.totalPaidUsd,
          });
          sendJson(res, 200, { ok: true, report });
          return;
        }

        if (market === "polymarket") {
          if (!options.polymarketAdapter) {
            sendJson(res, 503, { ok: false, error: "PolymarketAdapter not attached." });
            return;
          }
          const report = await options.polymarketAdapter.audit(
            {
              question: String(body.question ?? ""),
              marketUrl: typeof body.marketUrl === "string" && body.marketUrl ? body.marketUrl : undefined,
              useFreeTrial,
              useCredit,
            },
            meta,
          );
          emitCompanion({
            type: "notification",
            at: new Date().toISOString(),
            state: report.overallVerdict === "block" || report.overallVerdict === "review" ? "risk_detected" : "speaking",
            text: `Polymarket audit [${report.overallVerdict.toUpperCase()}]: ${report.reasonCodes.slice(0, 2).join(", ") || "complete"}`,
            costUsd: report.totalPaidUsd,
          });
          sendJson(res, 200, { ok: true, report });
          return;
        }

        if (!options.kalshiAdapter) {
          sendJson(res, 503, { ok: false, error: "KalshiAdapter not attached." });
          return;
        }
        const report = await options.kalshiAdapter.audit(
          {
            question: String(body.question ?? ""),
            ticker: typeof body.ticker === "string" && body.ticker ? body.ticker : undefined,
            marketUrl: typeof body.marketUrl === "string" && body.marketUrl ? body.marketUrl : undefined,
            compareVenues: body.compareVenues === true,
            useFreeTrial,
            useCredit,
          },
          meta,
        );
        emitCompanion({
          type: "notification",
          at: new Date().toISOString(),
          state: report.overallVerdict === "block" || report.overallVerdict === "review" ? "risk_detected" : "speaking",
          text: `Kalshi audit [${report.overallVerdict.toUpperCase()}]: ${report.reasonCodes.slice(0, 2).join(", ") || "complete"}`,
          costUsd: report.totalPaidUsd,
        });
        sendJson(res, 200, { ok: true, report });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/quests") {
      if (!options.questWorker) {
        sendJson(res, 503, { ok: false, error: "QuestWorker not attached." });
        return;
      }
      try {
        const quests = await options.questWorker.listOpenQuests();
        sendJson(res, 200, { ok: true, quests });
      } catch (err) {
        sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/network") {
      try {
        const [leaderboard, bountiesRaw, quests] = await Promise.all([
          options.bridge?.fetchLeaderboard().catch(() => null) ?? Promise.resolve(null),
          options.bridge?.fetchBounties().catch(() => null) ?? Promise.resolve(null),
          options.questWorker?.listOpenQuests().catch(() => []) ?? Promise.resolve([]),
        ]);

        const bounties = Array.isArray((bountiesRaw as { bounties?: unknown[] } | null)?.bounties)
          ? ((bountiesRaw as { bounties: Array<Record<string, unknown>> }).bounties).slice(0, 12)
          : [];

        const contractQuest = quests.find((q) => q.type === "contract_investigation");
        const firstQuest = contractQuest ?? quests[0] ?? null;
        const firstBounty = bounties[0] ?? null;
        const suggestedJob = firstQuest
          ? {
              kind: "quest",
              id: firstQuest.questId,
              title: firstQuest.title,
              target: firstQuest.target,
              type: firstQuest.type,
              rewardCopy: "$0.07 Day-Zero credit (first wallet solve) or $0.005 + 20% reuse dividends",
              reason:
                firstQuest.type === "contract_investigation"
                  ? "Can be verified locally on your Base RPC (byo_compute) with $0 USDC and seeds Tereno's shared Context Graph."
                  : "Open cooperative investigation on Tereno.",
            }
          : firstBounty
            ? {
                kind: "bounty",
                id: String(firstBounty.id ?? firstBounty.target ?? "bounty"),
                title: String(firstBounty.capabilityId ?? "contract.guard") + " open demand",
                target: String(firstBounty.target ?? firstBounty.address ?? ""),
                type: String(firstBounty.capabilityId ?? "contract.guard"),
                rewardCopy: "Unmet network demand — seed it to earn 20% cross-wallet reuse dividends",
                reason: "Other agents asked for this target and nobody has seeded the shared cache yet.",
              }
            : null;

        sendJson(res, 200, {
          ok: true,
          leaderboard,
          bounties,
          quests,
          suggestedJob,
        });
      } catch (err) {
        sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/context-graph") {
      if (!options.bridge) {
        sendJson(res, 503, { ok: false, error: "TerenoBridge not attached." });
        return;
      }
      const target = (url.searchParams.get("target") ?? "").trim();
      if (!target) {
        sendJson(res, 400, { ok: false, error: "Query parameter ?target= is required." });
        return;
      }
      try {
        const graph = await options.bridge.readContextGraph(target);
        sendJson(res, 200, { ok: true, target, status: graph.status, found: graph.ok, data: graph.data });
      } catch (err) {
        sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/quests/solve") {
      if (!options.questWorker) {
        sendJson(res, 503, { ok: false, error: "QuestWorker not attached." });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const result = await options.questWorker.solveContractQuest({
          questId: typeof body.questId === "string" && body.questId ? body.questId : undefined,
          dryRun: body.dryRun !== false,
        });
        if (!result.dryRun) {
          emitCompanion({
            type: "notification",
            at: new Date().toISOString(),
            state: result.creditEarnedUsd > 0 ? "credit_earned" : "quest_completed",
            text: `Quest ${result.questId} verified (${result.creditEarnedUsd > 0 ? `+$${result.creditEarnedUsd.toFixed(4)} credit` : "XP earned"}).`,
          });
        }
        sendJson(res, 200, { ok: true, result });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/watch/config") {
      if (!options.watcher) {
        sendJson(res, 503, { ok: false, error: "Watch daemon not attached." });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const stats = options.watcher.updateConfig({
          intervalMs: typeof body.intervalMs === "number" ? body.intervalMs : undefined,
          autoSolveQuests: typeof body.autoSolveQuests === "boolean" ? body.autoSolveQuests : undefined,
          paused: typeof body.paused === "boolean" ? body.paused : undefined,
        });
        sendJson(res, 200, { ok: true, stats });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/watch/tick") {
      if (!options.watcher) {
        sendJson(res, 503, { ok: false, error: "Watch daemon not attached." });
        return;
      }
      try {
        const events = await options.watcher.runTick();
        sendJson(res, 200, { ok: true, events });
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/settings") {
      try {
        const body = await readJsonBody(req);
        const maxPriceUsd = Number(body.maxPriceUsd);
        const dailyIntelBudgetUsd = Number(body.dailyIntelBudgetUsd);
        const dailyLlmBudgetUsd = Number(body.dailyLlmBudgetUsd);
        const baseRpcUrl = typeof body.baseRpcUrl === "string" ? body.baseRpcUrl.trim() : options.config.baseRpcUrl;
        const llmProvider = String(body.llmProvider ?? "none");

        if (!["none", "ollama", "gaib-kiosk", "openai", "anthropic", "gemini"].includes(llmProvider)) {
          sendJson(res, 400, { ok: false, error: "Unsupported llmProvider." });
          return;
        }
        if (!Number.isFinite(maxPriceUsd) || maxPriceUsd <= 0 || maxPriceUsd > HARD_MAX_CALL_USD) {
          sendJson(res, 400, { ok: false, error: `maxPriceUsd must be between 0.01 and $${HARD_MAX_CALL_USD}.` });
          return;
        }
        if (!Number.isFinite(dailyIntelBudgetUsd) || dailyIntelBudgetUsd <= 0 || dailyIntelBudgetUsd > HARD_MAX_DAILY_INTEL_USD) {
          sendJson(res, 400, { ok: false, error: `dailyIntelBudgetUsd must be <= $${HARD_MAX_DAILY_INTEL_USD}.` });
          return;
        }
        if (!Number.isFinite(dailyLlmBudgetUsd) || dailyLlmBudgetUsd < 0 || dailyLlmBudgetUsd > HARD_MAX_DAILY_LLM_USD) {
          sendJson(res, 400, { ok: false, error: `dailyLlmBudgetUsd must be <= $${HARD_MAX_DAILY_LLM_USD}.` });
          return;
        }

        const cfgPath = join(options.config.homeDir, "config.json");
        const existing = existsSync(cfgPath)
          ? (JSON.parse(readFileSync(cfgPath, "utf8")) as Record<string, unknown>)
          : { version: 1, createdAt: new Date().toISOString() };

        const nextConfig = {
          ...existing,
          llmProvider,
          terenoApiUrl: options.config.terenoApiUrl,
          network: options.config.network,
          baseRpcUrl,
          maxPriceUsd,
          dailyIntelBudgetUsd,
          dailyLlmBudgetUsd,
        };
        mkdirSync(options.config.homeDir, { recursive: true, mode: 0o700 });
        writeFileSync(cfgPath, JSON.stringify(nextConfig, null, 2) + "\n", { mode: 0o600 });

        // Update live in-memory caps immediately (still strictly within hard ceilings)
        options.config.maxPriceUsd = maxPriceUsd;
        options.config.dailyIntelBudgetUsd = dailyIntelBudgetUsd;
        options.config.dailyLlmBudgetUsd = dailyLlmBudgetUsd;
        options.config.baseRpcUrl = baseRpcUrl;

        sendJson(res, 200, { ok: true, path: cfgPath });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/kill-switch") {
      try {
        const body = await readJsonBody(req);
        const active = body.active === true;
        if (active) {
          options.policyGuard.engageKillSwitch(
            typeof body.reason === "string" ? body.reason : "dashboard_kill",
          );
        } else {
          options.policyGuard.releaseKillSwitch();
        }
        const isActive = options.policyGuard.isKillSwitchActive();
        emitCompanion({
          type: "notification",
          at: new Date().toISOString(),
          state: isActive ? "offline" : "idle",
          killSwitchActive: isActive,
          text: isActive ? "Kill Switch engaged." : "Kill Switch released.",
        });
        sendJson(res, 200, { ok: true, killSwitchActive: isActive });
      } catch {
        sendJson(res, 400, { ok: false, error: "Invalid JSON" });
      }
      return;
    }

    sendJson(res, 404, { error: "Not found" });
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(options.port ?? 4242, "127.0.0.1", () => resolveListen());
  });

  const addr = server.address() as AddressInfo;
  companion = attachCompanionWebSocket(server, addr.port, options);
  return {
    server,
    port: addr.port,
    url: `http://127.0.0.1:${addr.port}`,
    companionWsUrl: companion.wsUrl,
    companionTokenPath: companion.tokenPath,
    broadcastCompanionEvent: (ev) => companion?.broadcast(ev),
    close: async () => {
      await companion?.close();
      await new Promise<void>((res, rej) => server.close((err) => (err ? rej(err) : res())));
    },
  };
}
