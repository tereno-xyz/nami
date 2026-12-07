import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import type { IncomingMessage, Server } from "node:http";
import { join } from "node:path";
import { WebSocket, WebSocketServer } from "ws";
import type { DashboardOptions } from "./server.js";
import { isHostedOrigin, isHostedProxyRequest, type HostedMode } from "./hosted.js";

export type CompanionBehaviorState =
  | "idle"
  | "greeting"
  | "listening"
  | "thinking"
  | "investigating"
  | "speaking"
  | "victory"
  | "quest_completed"
  | "credit_earned"
  | "level_up"
  | "risk_detected"
  | "confused"
  | "sleeping"
  | "offline"
  | "needs_approval";

export interface CompanionEvent {
  type: "hello" | "state" | "chat_reply" | "cosmetic" | "notification" | "budget_update" | "error";
  at: string;
  state?: CompanionBehaviorState;
  expression?: string;
  gesture?: string;
  outfitAction?: "cycle" | "set";
  outfitId?: string;
  cosmetic?: boolean;
  text?: string;
  costUsd?: number;
  provider?: string;
  killSwitchActive?: boolean;
  details?: Record<string, unknown>;
}

export interface CosmeticIntent {
  state: CompanionBehaviorState;
  expression?: string;
  gesture?: string;
  outfitAction?: "cycle" | "set";
  outfitId?: string;
  reply: string;
}

/**
 * Deterministic $0-LLM cosmetic intent parser.
 * Strictly separated from economic/financial actions: cosmetic commands NEVER
 * invoke Tereno paid capabilities, NEVER sign wallet transactions, and NEVER
 * fabricate completed quests, earnings, or risk discoveries.
 */
export function parseCosmeticCommand(rawMessage: string): CosmeticIntent | null {
  const msg = rawMessage.trim().toLowerCase();
  if (!msg) return null;
  // Require explicit cosmetic phrasing (with optional "nami," prefix)
  const stripped = msg.replace(/^(?:hey\s+|oi\s+)?nami[\s,!:.-]+/i, "").trim();
  const target = stripped || msg;

  if (/^(smile|sorria|sorri|sorriso|happy|fica feliz)[.!?]*$/.test(target)) {
    return { state: "greeting", expression: "smile", reply: "Always ready to inspect Base tokens and contracts with you." };
  }
  if (/^(wave|acene|acena|d[aá]\s+tchau|oi|ol[aá]|hello|hi)[.!?]*$/.test(target)) {
    return { state: "greeting", expression: "smile", gesture: "wave", reply: "Hey! NAMI online — zero paid calls until you ask." };
  }
  if (/^(celebrate|comemore|comemora|festa|vitoria|vit[oó]ria|cheer)[.!?]*$/.test(target)) {
    return { state: "victory", expression: "happy", gesture: "celebrate", reply: "Cosmetic cheer mode! (No simulated earnings — real credits only come from verified Tereno work.)" };
  }
  if (/^(go to sleep|sleep|dorma|dorme|vai dormir|descansa|boa noite)[.!?]*$/.test(target)) {
    return { state: "sleeping", expression: "sleep", reply: "Entering low-FPS sleep mode. Wake me anytime." };
  }
  if (/^(wake up|acorda|acorde|levantar)[.!?]*$/.test(target)) {
    return { state: "idle", expression: "neutral", reply: "Awake and watching." };
  }
  if (/^(change your outfit|change outfit|next outfit|mude sua roupa|muda de roupa|troca de roupa|trocar roupa)[.!?]*$/.test(target)) {
    return { state: "greeting", expression: "confident", outfitAction: "cycle", reply: "Switched wardrobe preset locally." };
  }
  const setOutfit = target.match(/^(?:wear|equip|vestir|usar roupa)\s+([a-z0-9_-]{2,24})$/);
  if (setOutfit) {
    return {
      state: "greeting",
      expression: "confident",
      outfitAction: "set",
      outfitId: setOutfit[1],
      reply: `Equipped local wardrobe preset "${setOutfit[1]}".`,
    };
  }
  return null;
}

const MAX_COMPANION_WS_CLIENTS = 10;
const MAX_WS_MSGS_PER_10S = 30;

function safeTokenEquals(provided: string, expected: string): boolean {
  const a = createHash("sha256").update(provided, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

function isAllowedOrigin(
  origin: string | undefined,
  req: IncomingMessage,
  localPort: number,
  hosted: HostedMode | null | undefined,
): boolean {
  const host = String(req.headers.host ?? "").toLowerCase();
  const allowedHosts = new Set([`127.0.0.1:${localPort}`, `localhost:${localPort}`, `[::1]:${localPort}`]);
  // In hosted mode only the gateway may open the socket, with a matching public browser Origin.
  if (hosted) {
    return isHostedProxyRequest(req, hosted) && Boolean(origin) && isHostedOrigin(origin, hosted);
  }
  if (!allowedHosts.has(host)) return false;
  // Native desktop clients (Godot WebSocketPeer) send no Origin header.
  if (!origin) return true;
  const cleanedOrigin = origin.trim().replace(/^https?:\/\//i, "").toLowerCase();
  return allowedHosts.has(cleanedOrigin);
}

export interface CompanionBridgeHandle {
  wsUrl: string;
  tokenPath: string;
  token: string;
  broadcast(event: CompanionEvent): void;
  close(): Promise<void>;
}

/**
 * Attaches an authenticated localhost-only WebSocket endpoint (`/ws/companion`)
 * to NAMI's local HTTP server. Godot connects exclusively here as a presentation
 * and interaction layer — zero keys, zero Tereno SDK, zero PolicyGuard bypasses.
 */
export function attachCompanionWebSocket(
  httpServer: Server,
  port: number,
  options: DashboardOptions,
  /** Extra details for the hello frame, such as what NAMI is wearing. */
  helloExtras?: () => Record<string, unknown>,
): CompanionBridgeHandle {
  const token = randomBytes(32).toString("hex");
  mkdirSync(options.config.homeDir, { recursive: true, mode: 0o700 });
  const tokenPath = join(options.config.homeDir, "companion.token");
  writeFileSync(tokenPath, token + "\n", { mode: 0o600 });
  chmodSync(tokenPath, 0o600);

  const wsUrl = `ws://127.0.0.1:${port}/ws/companion`;
  const discoveryPath = join(options.config.homeDir, "companion.ws.json");
  writeFileSync(
    discoveryPath,
    JSON.stringify({ wsUrl, tokenPath, port, pid: process.pid, updatedAt: new Date().toISOString() }, null, 2) + "\n",
    { mode: 0o600 },
  );
  chmodSync(discoveryPath, 0o600);

  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  const authedClients = new Set<WebSocket>();

  function send(ws: WebSocket, event: CompanionEvent): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
    }
  }

  function broadcast(event: CompanionEvent): void {
    const serialized = JSON.stringify(event);
    for (const client of authedClients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  }

  function sendHello(ws: WebSocket): void {
    const budget = options.ledger.summarize({
      intelDailyCapUsd: options.config.dailyIntelBudgetUsd,
      llmDailyCapUsd: options.config.dailyLlmBudgetUsd,
      killSwitchActive: options.policyGuard.isKillSwitchActive(),
    });
    send(ws, {
      type: "hello",
      at: new Date().toISOString(),
      state: budget.killSwitchActive ? "offline" : "idle",
      killSwitchActive: budget.killSwitchActive,
      details: {
        network: options.config.network,
        intelSpentTodayUsd: budget.intelSpentTodayUsd,
        intelDailyCapUsd: budget.intelDailyCapUsd,
        creditsEarnedTotalUsd: budget.creditsEarnedTotalUsd,
        dryRun: options.config.dryRun,
        chatProvider: options.chatSession?.getActiveProvider().provider ?? "none",
        ...(helloExtras?.() ?? {}),
      },
    });
  }

  async function handleClientCommand(ws: WebSocket, rawText: string): Promise<void> {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      send(ws, { type: "error", at: new Date().toISOString(), text: "Invalid JSON frame." });
      return;
    }

    const type = String(msg.type ?? "");
    if (type === "ping") {
      send(ws, { type: "state", at: new Date().toISOString(), state: options.policyGuard.isKillSwitchActive() ? "offline" : "idle" });
      return;
    }

    if (type === "listening") {
      broadcast({ type: "state", at: new Date().toISOString(), state: "listening", cosmetic: true });
      return;
    }

    if (type === "chat") {
      const text = typeof msg.message === "string" ? msg.message.trim() : "";
      if (!text || text.length > 2000) {
        send(ws, { type: "error", at: new Date().toISOString(), text: "Message must be 1–2000 characters." });
        return;
      }

      // 1. Deterministic $0-LLM cosmetic commands first (strictly non-economic)
      const cosmetic = parseCosmeticCommand(text);
      if (cosmetic) {
        broadcast({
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
        return;
      }

      // 2. Real agent chat & PolicyGuard-gated Tereno intelligence
      if (!options.chatSession) {
        send(ws, {
          type: "chat_reply",
          at: new Date().toISOString(),
          state: "confused",
          text: "Chat session is not attached to this local NAMI runtime.",
          costUsd: 0,
        });
        return;
      }

      const pmOn = options.predictionMarkets ?? (options.runtimeEnv ?? process.env).NAMI_ENABLE_PREDICTION_MARKETS?.trim().toLowerCase() === "true";
      const looksLikeAudit = (pmOn ? /0x[a-fA-F0-9]{40}|\bKX[A-Z0-9]{2,}|polymarket\.com|kalshi\.com/i : /0x[a-fA-F0-9]{40}/).test(text);
      broadcast({
        type: "state",
        at: new Date().toISOString(),
        state: looksLikeAudit ? "investigating" : "thinking",
      });

      try {
        const res = await options.chatSession.send(text, "local_ui");
        const replyUpper = res.reply.toUpperCase();
        const derivedState: CompanionBehaviorState =
          replyUpper.includes("[BLOCK]") || replyUpper.includes("KILL_SWITCH_ACTIVE")
            ? "risk_detected"
            : res.mode === "policy_blocked"
              ? "confused"
              : "speaking";

        broadcast({
          type: "chat_reply",
          at: new Date().toISOString(),
          state: derivedState,
          text: res.reply,
          costUsd: res.estimatedLlmCostUsd ?? 0,
          provider: res.provider,
          details: { mode: res.mode, actionName: res.actionName ?? null },
        });
      } catch (err) {
        broadcast({
          type: "error",
          at: new Date().toISOString(),
          state: "confused",
          text: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    if (type === "kill_switch") {
      const active = msg.active === true;
      if (active) {
        options.policyGuard.engageKillSwitch("companion_kill_switch");
      } else {
        options.policyGuard.releaseKillSwitch();
      }
      const isNowActive = options.policyGuard.isKillSwitchActive();
      broadcast({
        type: "notification",
        at: new Date().toISOString(),
        state: isNowActive ? "offline" : "idle",
        killSwitchActive: isNowActive,
        text: isNowActive ? "Kill Switch engaged from NAMI Companion." : "Kill Switch released.",
      });
    }
  }

  httpServer.on("upgrade", (req: IncomingMessage, socket, head) => {
    socket.on("error", () => {
      try {
        socket.destroy();
      } catch {
        // ignore
      }
    });
    let reqUrl: URL;
    try {
      reqUrl = new URL(req.url ?? "/", "http://127.0.0.1");
    } catch {
      socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
      socket.destroy();
      return;
    }
    if (reqUrl.pathname !== "/ws/companion") {
      socket.destroy();
      return;
    }

    if (wss.clients.size >= MAX_COMPANION_WS_CLIENTS) {
      socket.write("HTTP/1.1 503 Service Unavailable\r\n\r\n");
      socket.destroy();
      return;
    }

    // Anti-CSWSH: block foreign browser origins & validate Host
    if (!isAllowedOrigin(req.headers.origin, req, port, options.hosted)) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }

    const authHeader = req.headers.authorization ?? "";
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    const headerAuthed = bearerMatch ? safeTokenEquals(bearerMatch[1]!.trim(), token) : false;

    if (authHeader && !headerAuthed) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      let msgWindowStart = Date.now();
      let msgWindowCount = 0;

      if (headerAuthed) {
        authedClients.add(ws);
        sendHello(ws);
      }

      const authTimer = headerAuthed
        ? null
        : setTimeout(() => {
            if (!authedClients.has(ws)) {
              ws.close(4401, "Authentication timeout");
            }
          }, 3_000);

      ws.on("message", (data) => {
        const now = Date.now();
        if (now - msgWindowStart > 10_000) {
          msgWindowStart = now;
          msgWindowCount = 0;
        }
        msgWindowCount += 1;
        if (msgWindowCount > MAX_WS_MSGS_PER_10S) {
          ws.close(4429, "Rate limit exceeded");
          return;
        }

        const text = data.toString("utf8");
        if (!authedClients.has(ws)) {
          try {
            const parsed = JSON.parse(text) as { type?: string; token?: string };
            if (parsed.type === "auth" && typeof parsed.token === "string" && safeTokenEquals(parsed.token.trim(), token)) {
              if (authTimer) clearTimeout(authTimer);
              authedClients.add(ws);
              sendHello(ws);
              return;
            }
          } catch {
            // fall through to unauthorized close
          }
          ws.close(4401, "Unauthorized");
          return;
        }
        void handleClientCommand(ws, text);
      });

      ws.on("close", () => {
        if (authTimer) clearTimeout(authTimer);
        authedClients.delete(ws);
      });
    });
  });

  return {
    wsUrl,
    tokenPath,
    token,
    broadcast,
    close: () =>
      new Promise<void>((resolveClose) => {
        for (const client of authedClients) {
          try {
            client.close(1001, "Server shutting down");
          } catch {
            // ignore
          }
        }
        authedClients.clear();
        wss.close(() => resolveClose());
      }),
  };
}
