import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  statSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { NamiChatSession } from "@tereno/nami-core";
import {
  createEncryptedKeystore,
  readKeystoreAddress,
  unlockEncryptedKeystore,
  validateEndpointUrl,
  HARD_MAX_CALL_USD,
  HARD_MAX_DAILY_INTEL_USD,
  HARD_MAX_DAILY_LLM_USD,
  NAMI_NOTICE_ACKS,
  NAMI_NOTICE_VERSION,
  readConsentStatus,
  writeConsentRecord,
  type EconomicConfig,
  type EconomicLedger,
  type PolicyGuard,
} from "@tereno/nami-economics";
export { NAMI_NOTICE_ACKS, NAMI_NOTICE_VERSION };
import {
  MarketDataClient,
  PaperBook,
  PaxAdapter,
  WatchlistStore,
  type BaseAdapter,
  type ChartRange,
  type KalshiAdapter,
  type MarketAuditReport,
  type NamiWatchDaemon,
  type PaperSide,
  type PolymarketAdapter,
  type QuestWorker,
  type TerminalVenue,
} from "@tereno/nami-markets";
import { NAMI_CLIENT_VERSION, type TerenoBridge, type TerenoShopView } from "@tereno/nami-tereno-bridge";
import {
  attachCompanionWebSocket,
  parseCosmeticCommand,
  type CompanionBridgeHandle,
  type CompanionEvent,
} from "./companion-bridge.js";
import { ApprovalQueue, type ApprovalRecord } from "./approvals.js";
import { isKeyKind, KEY_SPECS, keyStatus, sanitizeKeyValue, testKey, writeEnvVar } from "./secrets.js";
import { renderAgentDashboardHtml } from "./ui.js";
import { createMissionApi } from "./mission-api.js";
import { limitsFor } from "./mission.js";
import { renderMissionHtml } from "./mission-ui.js";
import type { ChainReader, RealTradeDeps } from "./real-trade.js";
import { computeGoalProgress, dailyRealizedPnl, GoalStore } from "./goals.js";
import { withPaxSnapshot } from "./pax-snapshot.js";
import { isHostedOrigin, isHostedProxyRequest, type HostedMode } from "./hosted.js";
import { buildWeeklyReport } from "./report.js";
import { buildProgress, ProgressStore, stopRespectedDays, XP_RULES, type DisciplineInput, type ProgressView } from "./progress.js";
import { calibrationView, forecastYes, oracleStartFromEnv, tiltPause } from "./oracle-run.js";
import { pickReplay, ReplayStore } from "./replay.js";
import { WebSocket as NodeWebSocket } from "ws";
import {
  buildOverlayState,
  CrowdTally,
  isLiveScene,
  KickChat,
  kickSlug,
  LiveStore,
  parseFocus,
  parseVote,
  renderOverlayHtml,
  type KickChatLike,
  type WsLike,
} from "./live.js";
import { ZeroLink, type ZeroReader } from "./zero.js";
import { isShopItem, WARDROBE_CATALOG, WardrobeStore, type WardrobeSlot } from "./wardrobe.js";
import { TrustStore, parseAddress, parseAgentId, terenoIdentityLookup, type SummaryReader, type TrustContext } from "./trust.js";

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
  paxAdapter?: PaxAdapter;
  watchlist?: WatchlistStore;
  questWorker?: QuestWorker;
  port?: number;
  avatarPath?: string;
  characterDir?: string;
  brandDir?: string;
  /** Godot web export of apps/companion (Full motion). Optional: the console falls back to its canvas rig. */
  companionWebDir?: string;
  marketData?: MarketDataClient;
  paperBook?: PaperBook;
  approvals?: ApprovalQueue;
  /** The merged env the CLI built from the shell + ~/.nami/.env; keys saved in the UI are applied here. */
  runtimeEnv?: Record<string, string | undefined>;
  /** Test seam for the NamiCards read. */
  zeroReader?: ZeroReader;
  /** Used only to test keys against their own provider. */
  fetchImpl?: typeof fetch;
  /**
   * Prediction markets (Polymarket, Kalshi) are OFF by default: they are
   * restricted or prohibited in many jurisdictions. Enable only with
   * NAMI_ENABLE_PREDICTION_MARKETS=true where they are legal for the owner.
   */
  predictionMarkets?: boolean;
  /** Independent PredictAsiaX feature flag (`NAMI_PAX_ENABLED=true`). */
  paxEnabled?: boolean;
  /**
   * Hosted mode (NAMI Cloud): accept requests proxied by a trusted gateway
   * that sends the shared secret, from the gateway's public origin. The
   * server still binds to 127.0.0.1. Null/undefined = strictly local.
   */
  hosted?: HostedMode | null;
  /** F5: replaces the Kick chat reader (tests). Default: a guest, read-only reader of kick.com chat. */
  createKickChat?: (onMessage: (user: string, content: string) => void) => KickChatLike;
  /** Test seam: replaces the Base read of the Reputation Registry. */
  trustReader?: SummaryReader;
  /** Test seam: replaces Base reads for real-money trades. */
  chainReader?: ChainReader;
  tradeRouter?: RealTradeDeps["router"];
}

export const HARD_MAX_AUTO_APPROVE_CHECK_USD = 0.05;

export interface SessionAutonomy {
  /** Allow NAMI to claim & submit $0 Base byo_compute quests without per-quest clicks. */
  autoSolveQuests: boolean;
  /** Allow NAMI to auto-run paid Tereno checks whose ceiling is <= this USD amount (0 = always ask). */
  autoApproveChecksUpToUsd: number;
  updatedAt: string | null;
}

export function predictionMarketsEnabled(env: Record<string, string | undefined>): boolean {
  return env.NAMI_ENABLE_PREDICTION_MARKETS?.trim().toLowerCase() === "true";
}

export function paxEnabledFromEnv(env: Record<string, string | undefined>): boolean {
  const raw = env.NAMI_PAX_ENABLED?.trim().toLowerCase();
  if (raw === "false" || raw === "0") return false;
  if (raw === "true" || raw === "1") return true;
  // When prediction markets are enabled and PAX was not explicitly disabled,
  // PredictAsiaX is enabled as NAMI's primary prediction-market venue.
  return predictionMarketsEnabled(env);
}

const PM_DISABLED_ERROR = "Prediction markets are turned off in this build of NAMI.";
function isPredictionQuest(q: { type?: unknown }): boolean {
  return String(q.type ?? "").startsWith("prediction");
}

export interface RunningDashboard {
  server: Server;
  url: string;
  port: number;
  localToken: string;
  localTokenPath: string;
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

function defaultBrandDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(here, "../assets/brand"),
    resolve(here, "../../assets/brand"),
    resolve(process.cwd(), "assets/brand"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return candidates[0]!;
}

const BRAND_FILES = new Set(["tereno-lockup-light.png", "tereno-lockup-ink.png"]);
/** Self-hosted type for the console (SIL Open Font License, see assets/fonts/OFL-*.txt). */
const FONT_FILES = new Set(["BarlowCondensed-ExtraBoldItalic.ttf", "Barlow-Medium.ttf", "Barlow-SemiBold.ttf", "ChakraPetch-SemiBold.ttf"]);

function defaultCompanionWebDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(here, "../assets/companion-web"),
    resolve(here, "../../assets/companion-web"),
    resolve(process.cwd(), "packages/dashboard/assets/companion-web"),
  ];
  for (const candidate of candidates) {
    if (existsSync(join(candidate, "index.html"))) return candidate;
  }
  return candidates[0]!;
}

/** Exact files a Godot web export writes; nothing else under /companion-web/ is served. */
const COMPANION_WEB_FILES: Record<string, string> = {
  "index.html": "text/html; charset=utf-8",
  "index.js": "text/javascript; charset=utf-8",
  "index.wasm": "application/wasm",
  "index.pck": "application/octet-stream",
  "index.audio.worklet.js": "text/javascript; charset=utf-8",
  "index.png": "image/png",
};
const COMPANION_WEB_MAX_BYTES = 64 * 1024 * 1024;
/** The Godot page needs WebAssembly compilation; it may only be framed by the console itself. */
const COMPANION_WEB_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";

/**
 * Blocks cross-site requests and DNS-rebinding against the local API: browsers
 * always send Origin / Sec-Fetch-Site on cross-origin writes, and a rebinding
 * page arrives with a foreign Host header.
 */
function isTrustedLocalRequest(req: IncomingMessage, hosted?: HostedMode | null): boolean {
  const port = req.socket.localPort;
  const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`]);
  const host = String(req.headers.host ?? "");
  if (!allowedHosts.has(host)) return false;
  const origin = req.headers.origin;
  const viaGateway = isHostedProxyRequest(req, hosted);
  if (hosted && !viaGateway) return false;
  if (origin && !allowedHosts.has(origin.replace(/^https?:\/\//, "")) && !(viaGateway && isHostedOrigin(origin, hosted))) return false;
  const site = req.headers["sec-fetch-site"];
  if (site && site !== "same-origin" && site !== "none") return false;
  return true;
}

const LOCAL_SESSION_COOKIE = "nami_local_sid";

function safeTokenEq(a: string, b: string): boolean {
  const x = createHash("sha256").update(a, "utf8").digest();
  const y = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(x, y);
}

function readCookieValue(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

function hasValidLocalSession(req: IncomingMessage, expectedToken: string): boolean {
  const cookieVal = readCookieValue(req.headers.cookie, LOCAL_SESSION_COOKIE);
  if (cookieVal && safeTokenEq(cookieVal, expectedToken)) return true;
  const auth = req.headers.authorization;
  if (typeof auth === "string") {
    const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (m && safeTokenEq(m[1]!.trim(), expectedToken)) return true;
  }
  return false;
}

function redactRpcUrl(raw: string): string {
  try {
    const u = new URL(raw);
    const hasExtra = (u.pathname && u.pathname !== "/") || Boolean(u.search);
    return `${u.protocol}//${u.host}${hasExtra ? "/…" : ""}`;
  } catch {
    return "[redacted]";
  }
}

function atomicWritePrivateJson(target: string, data: unknown): void {
  mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
  const tmp = `${target}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  chmodSync(tmp, 0o600);
  renameSync(tmp, target);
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
    let settled = false;
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      rejectBody(err);
    };
    const onData = (chunk: Buffer) => {
      if (settled) return;
      size += chunk.length;
      if (size > 8192) {
        req.removeListener("data", onData);
        req.removeListener("end", onEnd);
        req.pause();
        req.destroy();
        fail(new Error("Payload too large"));
        return;
      }
      chunks.push(chunk);
    };
    const onEnd = () => {
      if (settled) return;
      settled = true;
      try {
        const text = Buffer.concat(chunks).toString("utf8").trim();
        if (!text) {
          resolveBody({});
          return;
        }
        const ct = String(req.headers["content-type"] ?? "").toLowerCase();
        if (!ct.includes("application/json")) {
          rejectBody(new Error("Content-Type must be application/json"));
          return;
        }
        const parsed = JSON.parse(text) as unknown;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          rejectBody(new Error("JSON body must be an object"));
          return;
        }
        resolveBody(parsed as Record<string, unknown>);
      } catch (err) {
        rejectBody(err instanceof Error ? err : new Error(String(err)));
      }
    };
    req.on("data", onData);
    req.on("end", onEnd);
    req.on("error", (err) => fail(err instanceof Error ? err : new Error(String(err))));
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function buildRecommendations(options: DashboardOptions, pmEnabled: boolean): Array<{ title: string; detail: string }> {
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
      title: "Run your first Zero-USDC check",
      detail: pmEnabled
        ? "Open Investigate -> Base or Kalshi Cross-Venue with 'Free Daily MCP Trial' ($0) to see a real bounded Tereno verdict and receipt."
        : "Open Investigate -> Base with 'Free Daily MCP Trial' ($0) to see a real bounded Tereno verdict and receipt.",
    });
    recs.push({
      title: "Unlock $0.07 Day-Zero quest credits",
      detail: "Run `nami init` to generate a local 0600 encrypted Base Intel Wallet, then solve 1 local byo_compute quest under Work.",
    });
  } else if (pmEnabled) {
    recs.push({
      title: "Diff Kalshi CFTC vs Polymarket UMA rules",
      detail: "Use Investigate -> Kalshi & Cross-Venue to inspect early-close or 50-50 resolution rule risk flags.",
    });
  } else {
    recs.push({
      title: "Check Base tokens before interacting",
      detail: "Use Investigate -> Base to inspect exit simulations, holder clusters and bytecode trap signals before you act.",
    });
  }
  const openQuests = (options.watcher?.getDiscoveries().openQuests ?? []).filter((q) => pmEnabled || !isPredictionQuest(q)).length;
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

  const homeDir = options.config.homeDir;
  const localToken = randomBytes(32).toString("hex");
  mkdirSync(homeDir, { recursive: true, mode: 0o700 });
  const localTokenPath = join(homeDir, "dashboard.token");
  writeFileSync(localTokenPath, localToken + "\n", { mode: 0o600 });
  chmodSync(localTokenPath, 0o600);
  const unlockFailures: number[] = [];
  const brandRoot = resolve(options.brandDir ?? defaultBrandDir());
  const companionWebRoot = resolve(options.companionWebDir ?? defaultCompanionWebDir());
  const progressStore = new ProgressStore(join(homeDir, "progress.json"));
  const paxSnapshotPath = join(homeDir, "pax-snapshot.json");
  const replayStore = new ReplayStore(join(homeDir, "replays.json"));
  // F5 · Live (Kick). The tally is only a scoreboard: nothing here reaches orders or approvals (R-C3).
  const liveStore = new LiveStore(join(homeDir, "live.json"));
  const crowd = new CrowdTally();
  crowd.setRound(liveStore.get().focus?.marketId ?? null);
  const onKickMessage = (user: string, content: string) => {
    const side = parseVote(content);
    if (side) crowd.vote(user, side);
  };
  const kickChat: KickChatLike = options.createKickChat
    ? options.createKickChat(onKickMessage)
    : new KickChat(onKickMessage, {
        fetch: (...a) => fetch(...a),
        openSocket: (u) => new NodeWebSocket(u, { headers: { origin: "https://kick.com" } }) as unknown as WsLike,
        setTimer: (fn, ms) => setTimeout(fn, ms),
        clearTimer: (t) => clearTimeout(t as NodeJS.Timeout),
      });
  if (liveStore.get().kickChannel) kickChat.connect(liveStore.get().kickChannel!);
  const overlayUrlFor = (req: IncomingMessage): string | null => {
    const token = liveStore.get().token;
    if (options.hosted) return options.hosted.agentId ? `${options.hosted.publicOrigin}/_cloud/overlay/${options.hosted.agentId}/${token}` : null;
    const host = String(req.headers.host ?? "127.0.0.1");
    return /^[a-z0-9.\-\[\]:]+$/i.test(host) ? `http://${host}/overlay/${token}` : null;
  };
  const liveView = (req: IncomingMessage) => {
    const st = liveStore.get();
    return {
      ok: true,
      scene: st.scene,
      kickChannel: st.kickChannel,
      chat: kickChat.view(),
      crowd: crowd.view(),
      recentVotes: kickChat.view().status === "connected" ? crowd.recentVotes() : [],
      focus: st.focus,
      overlayUrl: overlayUrlFor(req),
    };
  };

  /** R-P1 inputs from the practice book and Replay (the ledger gives the rest). */
  function disciplineInput(now = new Date()): DisciplineInput {
    const snap = paperBook.snapshot();
    const progress = computeGoalProgress(goalStore.get(), 0);
    const cap = progress.suggestedMaxPositionUsd;
    const all = [...snap.positions, ...snap.history].filter((p) => p.venue !== "base");
    const seals = all.map((p) => ({
      at: p.openedAt,
      checked: p.checkVerdict === "allow" || p.checkVerdict === "review",
      withinLimits: !(cap > 0) || p.sizeUsd <= cap + 1e-9,
    }));
    return {
      seals,
      stopDays: goalStore.get().active ? stopRespectedDays(seals, snap.history, progress.maxDailyLossUsd, now) : [],
      replays: replayStore.plays().map((p) => ({ at: p.at })),
    };
  }

  /** R-P2: Brier over replays and resolved practice quests that carry a confidence. */
  function calibration() {
    const items = [
      ...replayStore.plays().map((p) => ({ pYes: forecastYes(p.side, p.confidence), yes: p.outcome === "YES" })),
      ...paperBook
        .snapshot()
        .history.filter((h) => h.resolution && typeof h.confidence === "number")
        .map((h) => ({ pYes: forecastYes(h.side, Number(h.confidence)), yes: h.resolution!.outcome === "YES" })),
    ];
    return calibrationView(items, 10);
  }
  const wardrobeStore = new WardrobeStore(join(homeDir, "wardrobe.json"));
  const zeroLink = new ZeroLink(options.config.baseRpcUrl, options.zeroReader);
  const trustStore = new TrustStore(join(homeDir, "trust.json"), options.trustReader, terenoIdentityLookup(options.fetchImpl ?? fetch));
  const envValue = (name: string): string | undefined => options.runtimeEnv?.[name] ?? process.env[name];
  const trustContext = (): TrustContext => ({
    network: options.config.network,
    rpcUrl: options.config.baseRpcUrl,
    terenoApiUrl: options.config.terenoApiUrl,
    wallet: parseAddress(options.config.intelWalletAddress),
    configAgentId: parseAgentId(envValue("NAMI_ERC8004_AGENT_ID")),
    attester: parseAddress(envValue("NAMI_TRUST_ATTESTER")),
  });
  /** Cached view now; a stale cache is refreshed in the background (never blocks /api/state). */
  const trustView = () => {
    const ctx = trustContext();
    void trustStore.refresh(ctx);
    return trustStore.view(ctx);
  };
  const broadcastWardrobe = () =>
    emitCompanion({
      type: "cosmetic",
      at: new Date().toISOString(),
      cosmetic: true,
      costUsd: 0,
      details: { wardrobe: wardrobeStore.equipped() },
    });

  /**
   * Records what XP needs from the watcher (days on watch, flagged launches),
   * then celebrates a new level once. Never spends, signs or calls the network.
   */
  function syncProgress(): ProgressView {
    const now = new Date();
    const stats = options.watcher?.getStats();
    const today = now.toISOString().slice(0, 10);
    const workedToday = options.ledger.allEntries().some((e) => typeof e.at === "string" && e.at.startsWith(today));
    if ((stats && stats.running && !stats.paused && stats.lastTickAt?.startsWith(today)) || workedToday) {
      progressStore.markActive(now);
    }
    if (options.watcher) {
      const launches = options.watcher.getDiscoveries().launches;
      const events = options.watcher.getRecentEvents(100).filter((e) => e.kind === "launch_observed" || e.kind === "launch_verdict_changed");
      progressStore.recordFlagged([...launches, ...events], now);
    }
    const view = buildProgress(options.ledger.allEntries(), progressStore.get(), now, disciplineInput(now));
    const fresh = wardrobeStore.unlockFrom(view);
    if (fresh.length > 0) {
      emitCompanion({
        type: "notification",
        at: now.toISOString(),
        state: "victory",
        text: `New look unlocked: ${fresh.map((i) => i.name).join(", ")}. Try it on in Wardrobe.`,
        details: { unlocked: fresh.map((i) => i.id) },
      });
      broadcastWardrobe();
    }
    const leveled = progressStore.takeLevelUp(view.level);
    if (leveled) {
      emitCompanion({
        type: "notification",
        at: now.toISOString(),
        state: "level_up",
        text: `Level up! I reached level ${leveled}.`,
        details: { level: leveled, mainClass: view.mainClass },
      });
    }
    return view;
  }
  const progressTimer = setInterval(() => {
    try {
      syncProgress();
    } catch {
      // progress is cosmetic; never let it disturb the console
    }
  }, 30_000);
  progressTimer.unref();

  // ---- Shop: looks sold by Tereno, unlocked here once Tereno lists them as owned ----
  type ShopState = { view: TerenoShopView | null; fetchedAt: number; error: string | null };
  const shopState: ShopState = { view: null, fetchedAt: 0, error: null };
  let shopInflight: Promise<void> | null = null;
  const shopQuotes = () => new Map((shopState.view?.items ?? []).map((i) => [i.id, { priceUsd: i.priceUsd, priceBrl: i.priceBrl }]));
  const wardrobeView = (progress: ProgressView) => wardrobeStore.view(progress, shopQuotes());
  /** Never spends or signs: one free GET to Tereno. */
  function syncShop(minAgeMs = 5 * 60_000): Promise<void> {
    if (!options.bridge) return Promise.resolve();
    if (Date.now() - shopState.fetchedAt < minAgeMs) return Promise.resolve();
    if (shopInflight) return shopInflight;
    shopInflight = (async () => {
      try {
        const view = await options.bridge!.fetchShop(options.config.intelWalletAddress);
        shopState.view = view;
        shopState.error = null;
        const fresh = wardrobeStore.grantOwned(view.owned.map((o) => o.itemId));
        if (fresh.length > 0) {
          emitCompanion({
            type: "notification",
            at: new Date().toISOString(),
            state: "victory",
            text: `New look arrived: ${fresh.map((i) => i.name).join(", ")}. Try it on in Wardrobe.`,
            details: { unlocked: fresh.map((i) => i.id) },
          });
          broadcastWardrobe();
        }
      } catch (error) {
        shopState.error = error instanceof Error ? error.message.slice(0, 160) : "Shop unavailable";
      } finally {
        shopState.fetchedAt = Date.now();
        shopInflight = null;
      }
    })();
    return shopInflight;
  }
  const shopSummary = () => ({
    enabled: Boolean(shopState.view?.enabled),
    rails: shopState.view?.rails ?? { usdc: false, card: false, pix: false },
    walletReady: Boolean(options.config.intelWalletAddress),
    signerUnlocked: Boolean(options.bridge?.hasIntelSigner()),
    error: shopState.error,
    checkedAt: shopState.fetchedAt ? new Date(shopState.fetchedAt).toISOString() : null,
  });
  const shopTimer = setInterval(() => { void syncShop(); }, 5 * 60_000);
  shopTimer.unref();
  void syncShop(0);
  const marketData = options.marketData ?? new MarketDataClient();
  const paperBook = options.paperBook ?? new PaperBook(join(homeDir, "paper-book.json"));
  // R-N2: limits chosen in NAMI Cloud's "Create your NAMI" become this agent's first limits, once.
  const oracleStart = oracleStartFromEnv(options.runtimeEnv ?? process.env);
  const goalExisted = existsSync(join(homeDir, "goal.json"));
  const goalStore = new GoalStore(join(homeDir, "goal.json"));
  if (oracleStart && !goalExisted && (oracleStart.bankrollUsd !== null || oracleStart.stopPct !== null)) {
    goalStore.update({
      active: true,
      ...(oracleStart.bankrollUsd !== null ? { bankrollUsd: oracleStart.bankrollUsd } : {}),
      ...(oracleStart.stopPct !== null ? { maxDailyLossPct: oracleStart.stopPct } : {}),
    });
  }
  // The Start screen of NAMI Cloud shows the same notice; its acceptance counts only for this exact version.
  if (envValue("NAMI_START_CONSENT") === NAMI_NOTICE_VERSION && !readConsentStatus(homeDir).accepted) {
    writeConsentRecord(homeDir, NAMI_CLIENT_VERSION, NAMI_NOTICE_ACKS);
  }
  const watchlist = options.watchlist ?? new WatchlistStore(join(homeDir, "watchlist.json"));
  const approvals = options.approvals ?? new ApprovalQueue(join(homeDir, "approvals.json"));
  const runtimeEnv = options.runtimeEnv ?? process.env;
  const pmEnabled = options.predictionMarkets ?? predictionMarketsEnabled(runtimeEnv);
  const paxEnabled = options.paxEnabled ?? paxEnabledFromEnv(runtimeEnv);
  const paxAdapter =
    options.paxAdapter ??
    (options.bridge ? new PaxAdapter(options.config, options.bridge, options.fetchImpl ?? fetch, runtimeEnv) : undefined);
  const keyFetch = options.fetchImpl ?? fetch;
  const keystoreFile = join(homeDir, "intel.keystore.json");
  const autonomy: SessionAutonomy = {
    autoSolveQuests: Boolean(options.watcher?.getStats().autoSolveQuests && readConsentStatus(homeDir).accepted),
    autoApproveChecksUpToUsd: 0,
    updatedAt: null,
  };

  function autonomyView(): SessionAutonomy & { maxAutoApproveCheckUsd: number; hardMaxAutoApproveCheckUsd: number } {
    return {
      ...autonomy,
      maxAutoApproveCheckUsd: Math.min(HARD_MAX_AUTO_APPROVE_CHECK_USD, options.config.maxPriceUsd),
      hardMaxAutoApproveCheckUsd: HARD_MAX_AUTO_APPROVE_CHECK_USD,
    };
  }

  function estimateCheckCeilingUsd(body: Record<string, unknown>): number {
    const market = String(body.market ?? "base");
    const missPrice = (
      cap: "contract.guard" | "token.launch.guard" | "token.holders.guard" | "prediction.evidence",
      fallback: number,
    ): number => options.bridge?.getPriceTier(cap)?.cacheMissUsd ?? fallback;
    if (market === "base") {
      const mode = String(body.baseMode ?? "contract");
      if (mode === "full") {
        return Number((missPrice("token.launch.guard", 0.07) + missPrice("token.holders.guard", 0.04) + missPrice("contract.guard", 0.03)).toFixed(4));
      }
      if (mode === "launch") return missPrice("token.launch.guard", 0.07);
      if (mode === "holders") return missPrice("token.holders.guard", 0.04);
      return missPrice("contract.guard", 0.03);
    }
    return missPrice("prediction.evidence", 0.05);
  }

  function canAutoApprovePaidCheck(body: Record<string, unknown>): boolean {
    if (autonomy.autoApproveChecksUpToUsd <= 0) return false;
    if (options.policyGuard.isKillSwitchActive()) return false;
    if (!consentStatus().accepted) return false;
    const ceiling = estimateCheckCeilingUsd(body);
    return ceiling <= autonomy.autoApproveChecksUpToUsd && ceiling <= options.config.maxPriceUsd;
  }

  function persistSavedConfig(patch: Record<string, unknown>): void {
    const cfgPath = join(homeDir, "config.json");
    let existing: Record<string, unknown> = {
      version: 1,
      createdAt: new Date().toISOString(),
      terenoApiUrl: options.config.terenoApiUrl,
      network: options.config.network,
      baseRpcUrl: options.config.baseRpcUrl,
      maxPriceUsd: options.config.maxPriceUsd,
      dailyIntelBudgetUsd: options.config.dailyIntelBudgetUsd,
      dailyLlmBudgetUsd: options.config.dailyLlmBudgetUsd,
      llmProvider: "none",
    };
    if (existsSync(cfgPath)) {
      try {
        const parsed = JSON.parse(readFileSync(cfgPath, "utf8")) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          existing = parsed as Record<string, unknown>;
        }
      } catch {
        // overwrite corrupt config cleanly
      }
    }
    atomicWritePrivateJson(cfgPath, { ...existing, ...patch });
  }

  function consentStatus(): { accepted: boolean; version: string; acceptedAt: string | null } {
    return readConsentStatus(homeDir);
  }
  /** Actions that check, trade, sign or spend need the owner notice accepted first. */
  function consentBlocked(res: ServerResponse): boolean {
    if (consentStatus().accepted) return false;
    sendJson(res, 428, { ok: false, consentRequired: true, error: "Read and accept the NAMI notice first (Settings → Notice)." });
    return true;
  }

  function walletStatus(): { exists: boolean; address: string | null; unlocked: boolean } {
    const exists = existsSync(keystoreFile);
    return {
      exists,
      address: options.config.intelWalletAddress ?? (exists ? readKeystoreAddress(keystoreFile) : null),
      unlocked: Boolean(options.bridge?.hasIntelSigner()),
    };
  }

  function brainView(): Record<string, unknown> {
    return {
      active: options.chatSession?.getActiveProvider() ?? { provider: "none", model: "none" },
      keys: keyStatus(runtimeEnv),
      wallet: walletStatus(),
    };
  }

  function describeInvestigation(body: Record<string, unknown>): string {
    const market = String(body.market ?? "base");
    if (market === "base") {
      const a = String(body.address ?? "");
      return a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a || "Base contract";
    }
    return String(body.ticker || body.question || market).slice(0, 80);
  }

  function requestApproval(input: Omit<ApprovalRecord, "id" | "createdAt" | "expiresAt" | "status">): ApprovalRecord {
    const rec = approvals.create(input);
    emitCompanion({
      type: "notification",
      at: new Date().toISOString(),
      state: "needs_approval",
      text: `${rec.title}${rec.amountUsd > 0 ? ` — up to $${rec.amountUsd.toFixed(2)} USDC` : ""}. Your call — approve?`,
      details: { approvalId: rec.id, kind: rec.kind },
    });
    return rec;
  }

  // Connect chat engine to live read-only local activity, owner consent/approval gates & safe $0 quest dry-run hook
  options.chatSession?.attachRuntimeHooks({
    getLiveActivity: () => {
      const stats = options.watcher?.getStats();
      const disc = options.watcher?.getDiscoveries();
      const evs = options.watcher?.getRecentEvents(8) ?? [];
      return {
        watcherRunning: Boolean(stats?.running),
        watcherPaused: Boolean(stats?.paused),
        seenLaunches: stats?.seenLaunches ?? 0,
        openQuestsCount: (disc?.openQuests ?? []).filter((q) => pmEnabled || !isPredictionQuest(q)).length,
        recentEvents: evs.filter((e) => pmEnabled || !/prediction_/.test(e.summary)).map((e) => ({ at: e.at, kind: e.kind, summary: e.summary })),
        recentLaunches: (disc?.launches ?? []).slice(0, 6).map((l) => ({
          title: l.title,
          subject: l.subject,
          verdict: l.verdict,
        })),
      };
    },
    checkConsent: () => consentStatus(),
    requestPaidCheckApproval: ({ address, baseMode, market, question, ticker }) => {
      const targetMarket = market ?? "base";
      const body: Record<string, unknown> =
        targetMarket === "base"
          ? { market: "base", rail: "paid", address, baseMode }
          : { market: targetMarket, rail: "paid", question: question ?? address, ...(ticker ? { ticker } : {}) };
      if (canAutoApprovePaidCheck(body)) return null;
      const ceiling = Math.min(options.config.maxPriceUsd * 3, estimateCheckCeilingUsd(body));
      const rec = requestApproval({
        kind: "paid_check",
        title: `Paid check · ${describeInvestigation(body)}`,
        detail: `Requested via chat. Spends up to $${ceiling.toFixed(2)} USDC (${targetMarket}, x402 or prepaid key). Shared results cost less. Checks are automated and can be wrong.`,
        amountUsd: ceiling,
        payload: body,
      });
      return { id: rec.id, title: rec.title, amountUsd: rec.amountUsd };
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

  /** What Tereno answered here, so an order cannot arrive with a verdict the page made up. */
  const checkMemory = new Map<string, string>();
  async function runInvestigation(body: Record<string, unknown>, forcePaid = false): Promise<{ status: number; payload: Record<string, unknown> }> {
    const market = String(body.market ?? "base");
    const rail = String(body.rail ?? "auto");
    const hasPaidRail = Boolean(options.config.intelWalletAddress || options.config.prepaidTokenConfigured);
    const useFreeTrial = !forcePaid && (rail === "free_trial" || (rail === "auto" && !hasPaidRail));
    const useCredit = !forcePaid && rail === "credit";
    const meta = { origin: "local_ui" as const, turnId: `ui-inv-${Date.now()}` };
    emitCompanion({ type: "state", at: new Date().toISOString(), state: "investigating", text: `Checking ${describeInvestigation(body)}…` });

    let report: MarketAuditReport;
    if (market === "base") {
      if (!options.baseAdapter) return { status: 503, payload: { ok: false, error: "BaseAdapter not attached." } };
      report = await options.baseAdapter.audit(
        {
          address: String(body.address ?? ""),
          mode: (body.baseMode as "launch" | "contract" | "holders" | "full") ?? "contract",
          useFreeTrial,
          useCredit,
        },
        meta,
      );
    } else if (market === "predictasiax") {
      if (!paxAdapter) return { status: 503, payload: { ok: false, error: "PaxAdapter not attached." } };
      report = await paxAdapter.audit(
        {
          question: String(body.question ?? ""),
          marketId: typeof body.marketId === "string" && body.marketId ? body.marketId : undefined,
          marketUrl: typeof body.marketUrl === "string" && body.marketUrl ? body.marketUrl : undefined,
          compareVenues: body.compareVenues === true,
          useFreeTrial,
          useCredit,
        },
        meta,
      );
    } else if (market === "polymarket") {
      if (!options.polymarketAdapter) return { status: 503, payload: { ok: false, error: "PolymarketAdapter not attached." } };
      report = await options.polymarketAdapter.audit(
        {
          question: String(body.question ?? ""),
          marketUrl: typeof body.marketUrl === "string" && body.marketUrl ? body.marketUrl : undefined,
          useFreeTrial,
          useCredit,
        },
        meta,
      );
    } else {
      if (!options.kalshiAdapter) return { status: 503, payload: { ok: false, error: "KalshiAdapter not attached." } };
      report = await options.kalshiAdapter.audit(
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
    }
    const ran = report.checks.some((c) => c.outcome.ok && c.outcome.envelope);
    if (!ran) {
      const why = report.checks.map((c) => c.outcome.policyReasonCode || c.outcome.error).filter(Boolean)[0] ?? "no answer from tereno";
      emitCompanion({
        type: "notification",
        at: new Date().toISOString(),
        state: "confused",
        text: `The check did not run: ${String(why).slice(0, 140)}`,
      });
      return { status: 200, payload: { ok: true, ran: false, report } };
    }
    const answered = report.checks.length > 0 && report.checks.every((c) => c.outcome.ok && c.outcome.envelope);
    for (const key of answered ? [body.marketId, body.address, body.ticker, body.question] : []) {
      if (typeof key === "string" && key) checkMemory.set(`${market}:${key.toLowerCase()}`, report.overallVerdict);
    }
    while (checkMemory.size > 500) checkMemory.delete(checkMemory.keys().next().value!);
    emitCompanion({
      type: "notification",
      at: new Date().toISOString(),
      state: report.overallVerdict === "block" || report.overallVerdict === "review" ? "risk_detected" : "speaking",
      text: `${market} check [${report.overallVerdict.toUpperCase()}]: ${report.reasonCodes.slice(0, 2).join(", ") || "complete"}`,
      costUsd: report.totalPaidUsd,
    });
    return { status: 200, payload: { ok: true, ran: true, report } };
  }

  async function priceMap(): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    const open = paperBook.snapshot().positions;
    if (!open.length) return map;
    const venues = [...new Set(open.map((p) => p.venue))];
    for (const v of venues) {
      const list = await marketData.listMarkets(v, 24).catch(() => null);
      for (const r of list?.rows ?? []) map.set(`${r.venue}:${r.id}`, r.price);
    }
    return map;
  }

  const resolutionCheckedAt = new Map<string, number>();
  /**
   * R-E2: an open PredictAsiaX practice position whose market resolved is settled at 1 or 0 and becomes Loot.
   * Each position is looked up at most every 10 minutes; a feed failure changes nothing.
   */
  async function settleResolved(): Promise<void> {
    if (!paxEnabled) return;
    const now = Date.now();
    const open = paperBook.snapshot().positions.filter((p) => p.venue === "predictasiax" && p.side !== "long");
    for (const p of open.slice(0, 20)) {
      if (now - (resolutionCheckedAt.get(p.id) ?? 0) < 10 * 60_000) continue;
      resolutionCheckedAt.set(p.id, now);
      const r = await marketData.paxResolution(p.marketId).catch(() => null);
      const outcome = r && r.status === "settled" ? String(r.settledOutcome ?? "").toUpperCase() : "";
      if (outcome !== "YES" && outcome !== "NO") continue;
      const done = paperBook.settle(p.id, outcome, r?.settlementTime ?? null);
      if (!done) continue;
      emitCompanion({
        type: "notification",
        at: new Date().toISOString(),
        state: done.resolution?.won ? "victory" : "greeting",
        text: `Quest resolved ${outcome}: ${done.title.slice(0, 48)}. ${done.resolution?.won ? "Your side was right." : "Your side missed this one."} Open Loot to see it.`,
        details: { tradeId: done.id, outcome },
      });
    }
  }

  async function paperView(): Promise<Record<string, unknown>> {
    await Promise.race([settleResolved().catch(() => undefined), new Promise((r) => setTimeout(r, 4_000))]);
    const snap = paperBook.snapshot();
    const marked = paperBook.mark(await priceMap());
    return {
      startingUsd: snap.startingUsd,
      cashUsd: snap.cashUsd,
      equityUsd: marked.equityUsd,
      openPnlUsd: marked.openPnlUsd,
      realizedUsd: marked.realizedUsd,
      positions: marked.positions,
      history: snap.history.slice(0, 20),
      tilt: tiltPause(snap.history, Date.now()),
      calibration: calibration(),
    };
  }

  async function executeApproval(rec: ApprovalRecord): Promise<{ ok: true; result: unknown } | { ok: false; error: string }> {
    try {
      if (options.policyGuard.isKillSwitchActive()) return { ok: false, error: "Kill switch is active. Release it first." };
      if (!consentStatus().accepted) return { ok: false, error: "Read and accept the NAMI notice first." };
      if (rec.kind === "paid_check") {
        const checkMarket = String(rec.payload.market ?? "base");
        if (checkMarket === "predictasiax" ? !paxEnabled : !pmEnabled && checkMarket !== "base") {
          return { ok: false, error: checkMarket === "predictasiax" ? "PredictAsiaX integration is disabled (set NAMI_PAX_ENABLED=true)." : PM_DISABLED_ERROR };
        }
        const out = await runInvestigation(rec.payload, true);
        return out.payload.ok === true ? { ok: true, result: out.payload } : { ok: false, error: String(out.payload.error ?? "Check failed") };
      }
      if (rec.kind === "quest_submit") {
        if (!options.questWorker) return { ok: false, error: "QuestWorker not attached." };
        const questId = typeof rec.payload.questId === "string" ? rec.payload.questId : undefined;
        const result = await options.questWorker.solveContractQuest({ questId, dryRun: false });
        emitCompanion({
          type: "notification",
          at: new Date().toISOString(),
          state: result.creditEarnedUsd > 0 ? "credit_earned" : "quest_completed",
          text: `Quest ${result.questId} submitted (${result.creditEarnedUsd > 0 ? `+$${result.creditEarnedUsd.toFixed(4)} credit` : "waiting for verification"}).`,
          costUsd: result.creditEarnedUsd,
        });
        return { ok: true, result };
      }
      if (rec.kind === "paper_order") {
        const p = rec.payload;
        const venue = String(p.venue) as TerminalVenue;
        if (venue === "predictasiax" ? !paxEnabled : !pmEnabled && venue !== "base") {
          return { ok: false, error: venue === "predictasiax" ? "PredictAsiaX integration is disabled (set NAMI_PAX_ENABLED=true)." : PM_DISABLED_ERROR };
        }
        const marketId = String(p.marketId);
        const fresh = await marketData.findMarket(venue, marketId).catch(() => null);
        const price = fresh?.price ?? Number(p.price);
        const pos = paperBook.open({
          venue,
          marketId,
          title: String(p.title ?? marketId),
          side: String(p.side) as PaperSide,
          sizeUsd: Number(p.sizeUsd),
          marketPrice: price,
          checkVerdict: typeof p.checkVerdict === "string" ? p.checkVerdict : null,
          approvalId: rec.id,
          confidence: typeof p.confidence === "number" ? p.confidence : null,
        });
        emitCompanion({
          type: "notification",
          at: new Date().toISOString(),
          state: "greeting",
          expression: "confident",
          text: `Practice order filled: ${pos.title.slice(0, 48)} · $${pos.sizeUsd.toFixed(2)}.`,
        });
        return { ok: true, result: { position: pos } };
      }
      return { ok: false, error: "Unknown approval kind." };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  const missionApi = createMissionApi({
    homeDir,
    config: options.config,
    ledger: options.ledger,
    policyGuard: options.policyGuard,
    bridge: options.bridge,
    marketData,
    predictions: pmEnabled && Boolean(options.polymarketAdapter),
    realEnabled: envValue("NAMI_MAINNET_ENABLED")?.trim().toLowerCase() !== "false",
    limits: oracleStart?.bankrollUsd ? limitsFor(oracleStart.bankrollUsd, oracleStart.stopPct ?? 5) : undefined,
    consentAccepted: () => consentStatus().accepted,
    check: async (input, rail) => {
      const out = await runInvestigation({ ...input, baseMode: "launch", rail }, rail === "paid");
      const p = out.payload as { ran?: boolean; report?: MarketAuditReport; error?: string };
      // A check that did not answer (free trial used up, payment failed) is not a "no" from Tereno.
      const failed = p.report?.checks.find((c) => !c.outcome.ok || !c.outcome.envelope);
      const why = failed?.outcome.policyReason || failed?.outcome.error;
      return p.ran && p.report && !failed ? { report: p.report } : { report: null, error: p.error ?? why };
    },
    checkPriceUsd: (kind) => estimateCheckCeilingUsd(kind === "launch" ? { market: "base", baseMode: "launch" } : { market: "polymarket" }),
    canPayChecks: () => Boolean(options.bridge?.hasIntelSigner() || options.config.prepaidTokenConfigured),
    onEvent: (e) => {
      if (e.kind === "bought" || e.kind === "sold") emitCompanion({ type: "notification", at: e.at, state: e.kind === "bought" ? "greeting" : "speaking", text: `${e.symbol}: ${e.why}` });
    },
    fetchImpl: options.fetchImpl ?? fetch,
    chain: options.chainReader,
    router: options.tradeRouter,
    send: sendJson,
    readBody: readJsonBody,
  });

  const server = createServer((req, res) => {
    void handleHttpRequest(req, res).catch((err) => {
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : "Internal server error" });
      } else {
        try {
          res.end();
        } catch {
          // ignore
        }
      }
    });
  });

  async function handleHttpRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    setSecurityHeaders(res);
    let url: URL;
    try {
      url = new URL(req.url ?? "/", "http://127.0.0.1");
    } catch {
      sendJson(res, 400, { ok: false, error: "Malformed request URL." });
      return;
    }

    // In hosted mode, EVERY route (including static HTML/assets) must come through the authenticated gateway.
    if (options.hosted && !isHostedProxyRequest(req, options.hosted)) {
      sendJson(res, 403, { ok: false, error: "Requests to NAMI must come from the authenticated gateway." });
      return;
    }

    // F5 overlay: an OBS browser source holds no session, so the unguessable token in the path is the key.
    const overlayMatch = /^\/overlay\/([0-9a-f]{48})(\/state|\/avatar\.png)?$/.exec(url.pathname);
    if (req.method === "GET" && url.pathname.startsWith("/overlay/")) {
      const st = liveStore.get();
      const a = Buffer.from(overlayMatch?.[1] ?? "");
      const b = Buffer.from(st.token);
      if (!overlayMatch || a.length !== b.length || !timingSafeEqual(a, b)) {
        sendJson(res, 404, { ok: false, error: "Unknown overlay." });
        return;
      }
      const sub = overlayMatch[2] ?? "";
      if (sub === "/avatar.png") {
        if (!existsSync(avatarFile)) {
          res.writeHead(404);
          res.end();
          return;
        }
        res.writeHead(200, { "content-type": "image/png", "cache-control": "max-age=3600" });
        res.end(readFileSync(avatarFile));
        return;
      }
      if (sub === "/state") {
        const snap = paperBook.snapshot();
        res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(
          JSON.stringify(
            buildOverlayState({
              settings: st,
              positions: snap.positions,
              history: snap.history,
              crowd: crowd.view(),
              chat: kickChat.view(),
              sceneOverride: url.searchParams.get("scene"),
            }),
          ),
        );
        return;
      }
      res.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "content-security-policy":
          "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'",
        "referrer-policy": "no-referrer",
      });
      res.end(renderOverlayHtml(st.token));
      return;
    }

    if (url.pathname.startsWith("/api/")) {
      if (!isTrustedLocalRequest(req, options.hosted)) {
        sendJson(res, 403, { ok: false, error: "Requests to NAMI must come from the local dashboard." });
        return;
      }
      if (!options.hosted && !hasValidLocalSession(req, localToken)) {
        sendJson(res, 401, { ok: false, error: "Local dashboard session authentication required." });
        return;
      }
    }

    if (req.method === "GET" && url.pathname === "/favicon.ico") {
      res.writeHead(204, { "cache-control": "public, max-age=86400" });
      res.end();
      return;
    }

    if (await missionApi.handle(req, res, url.pathname)) return;

    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/console")) {
      const htmlHeaders: Record<string, string> = {
        "content-type": "text/html; charset=utf-8",
        "content-security-policy":
          "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      };
      if (!options.hosted) {
        htmlHeaders["set-cookie"] = `${LOCAL_SESSION_COOKIE}=${localToken}; Path=/; HttpOnly; SameSite=Strict`;
      }
      res.writeHead(200, htmlHeaders);
      res.end(url.pathname === "/" ? renderMissionHtml({ hosted: Boolean(options.hosted) }) : renderAgentDashboardHtml());
      return;
    }

    // The game: same Godot build as the companion, played full screen.
    if (req.method === "GET" && url.pathname === "/play") {
      res.writeHead(302, {
        location: "/companion-web/index.html?game=1",
        "cache-control": "no-store",
        ...(options.hosted ? {} : { "set-cookie": `${LOCAL_SESSION_COOKIE}=${localToken}; Path=/; HttpOnly; SameSite=Strict` }),
      });
      res.end();
      return;
    }

    if (req.method === "GET" && url.pathname === "/assets/nami-bust.webp") {
      const bust = join(dirname(avatarFile), "nami-bust.webp");
      if (existsSync(bust)) {
        res.writeHead(200, { "content-type": "image/webp", "cache-control": "public, max-age=86400" });
        res.end(readFileSync(bust));
      } else {
        res.writeHead(404);
        res.end();
      }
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

    // Serve declarative Open Character Format (.nami) assets safely (read-only, zero path traversal / symlink escape)
    if (req.method === "GET" && url.pathname.startsWith("/character/")) {
      let rel: string;
      try {
        rel = decodeURIComponent(url.pathname.slice("/character/".length));
      } catch {
        sendJson(res, 400, { error: "Malformed character asset path." });
        return;
      }
      if (!rel || rel.includes("..") || rel.includes("\\") || rel.startsWith("/") || rel.includes("\0")) {
        sendJson(res, 400, { error: "Invalid character asset path." });
        return;
      }
      const allowedExt = /\.(json|png|webp|txt|md)$/i;
      if (!allowedExt.test(rel)) {
        sendJson(res, 403, { error: "Only declarative character assets (.json/.png/.webp) are allowed." });
        return;
      }
      const target = resolve(characterRoot, rel);
      if (!target.startsWith(characterRoot + sep) || !existsSync(target)) {
        res.writeHead(404);
        res.end("Character asset not found");
        return;
      }
      try {
        const st = lstatSync(target);
        if (!st.isFile() || st.isSymbolicLink() || st.size > 10 * 1024 * 1024) {
          res.writeHead(403);
          res.end("Forbidden character asset");
          return;
        }
        const realRoot = realpathSync(characterRoot);
        const realTarget = realpathSync(target);
        if (!realTarget.startsWith(realRoot + sep)) {
          res.writeHead(403);
          res.end("Forbidden character asset");
          return;
        }
      } catch {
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
      // Strictly same-origin authenticated bootstrap for the embedded companion rig in the dashboard
      if (
        req.headers.origin &&
        !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(req.headers.origin) &&
        !isHostedOrigin(req.headers.origin, options.hosted)
      ) {
        sendJson(res, 403, { error: "Forbidden origin" });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        wsUrl: options.hosted ? null : (companion?.wsUrl ?? null),
        wsPath: "/ws/companion",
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
        baseRpcUrl: redactRpcUrl(options.config.baseRpcUrl),
        killSwitchPath: options.hosted ? null : options.config.killSwitchPath,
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
        oracleStart: {
          region: oracleStart?.region ?? null,
          seeded: Boolean(oracleStart),
          firstRun: replayStore.plays().length === 0 && paperBook.snapshot().positions.length === 0 && paperBook.snapshot().history.length === 0,
        },
        ...(() => {
          const progress = syncProgress();
          return { progress, wardrobe: wardrobeView(progress), trust: trustView(), shop: shopSummary() };
        })(),
        discoveries: (() => {
          const d = options.watcher?.getDiscoveries() ?? { launches: [], openQuests: [], lastTickAt: null };
          return pmEnabled ? d : { ...d, openQuests: d.openQuests.filter((q) => !isPredictionQuest(q)) };
        })(),
        watchEvents: (options.watcher?.getRecentEvents(30) ?? []).filter((e) => pmEnabled || !/prediction_/.test(e.summary)),
        recentLedger: [...options.ledger.allEntries()].reverse().slice(0, 30),
        recommendations: buildRecommendations(options, pmEnabled),
        approvals: approvals.list(),
        autonomy: autonomyView(),
        brain: brainView(),
        consent: consentStatus(),
        features: {
          predictionMarkets: pmEnabled,
          pax: paxEnabled,
          paxSandbox: runtimeEnv.NAMI_PAX_SANDBOX_ENABLED?.trim().toLowerCase() === "true",
        },
        watchlist: watchlist.list(),
        ...(() => {
          const g = goalStore.get();
          return { goal: g, goalProgress: computeGoalProgress(g, dailyRealizedPnl(paperBook.snapshot().history)) };
        })(),
        hosted: options.hosted ? { publicOrigin: options.hosted.publicOrigin, label: options.hosted.label ?? null } : null,
      });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/goals") {
      const g = goalStore.get();
      sendJson(res, 200, { ok: true, goal: g, progress: computeGoalProgress(g, dailyRealizedPnl(paperBook.snapshot().history)) });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/goals") {
      try {
        const body = await readJsonBody(req);
        const updated = goalStore.update({
          active: body.active !== undefined ? Boolean(body.active) : true,
          title: typeof body.title === "string" ? body.title : undefined,
          bankrollUsd: body.bankrollUsd !== undefined ? Number(body.bankrollUsd) : undefined,
          dailyTargetPct: body.dailyTargetPct !== undefined ? Number(body.dailyTargetPct) : undefined,
          maxDailyLossPct: body.maxDailyLossPct !== undefined ? Number(body.maxDailyLossPct) : undefined,
          venue: body.venue === "all" ? "all" : "predictasiax",
          asiaFocus: body.asiaFocus !== undefined ? Boolean(body.asiaFocus) : undefined,
        });
        const progress = computeGoalProgress(updated, dailyRealizedPnl(paperBook.snapshot().history));
        emitCompanion({
          type: "notification",
          at: new Date().toISOString(),
          state: "speaking",
          text: updated.active
            ? `Limits set (Practice): $${updated.bankrollUsd} bankroll · daily stop -$${progress.maxDailyLossUsd.toFixed(2)} · max $${progress.suggestedMaxPositionUsd.toFixed(2)} per setup. Check every quest on Tereno before you seal.`
            : "Limits paused.",
        });
        sendJson(res, 200, { ok: true, goal: updated, progress });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    // The owner's NAMI Zero cards. In hosted mode the wallet comes from the gateway (verified by SIWE).
    if (req.method === "GET" && url.pathname === "/api/zero") {
      const owner = isHostedProxyRequest(req, options.hosted)
        ? parseAddress(req.headers["x-nami-owner-wallet"])
        : (parseAddress(envValue("NAMI_OWNER_WALLET")) ?? parseAddress(options.config.intelWalletAddress));
      const zero = await zeroLink.view(owner);
      if (zero.status !== "unreadable" && wardrobeStore.syncZero(zero.owned.length > 0)) broadcastWardrobe();
      sendJson(res, 200, { ok: true, zero });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/wardrobe") {
      sendJson(res, 200, { ok: true, wardrobe: wardrobeView(syncProgress()) });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/wardrobe/equip") {
      let body: Record<string, unknown>;
      try {
        body = await readJsonBody(req);
      } catch {
        sendJson(res, 400, { ok: false, error: "Invalid JSON body." });
        return;
      }
      const slot = String(body.slot ?? "") as WardrobeSlot;
      const itemId = body.itemId === null ? null : typeof body.itemId === "string" ? body.itemId : undefined;
      if (itemId === undefined) {
        sendJson(res, 400, { ok: false, error: "itemId must be an item id or null." });
        return;
      }
      const result = wardrobeStore.equip(slot, itemId);
      if (!result.ok) {
        sendJson(res, 409, { ok: false, error: result.error });
        return;
      }
      broadcastWardrobe();
      sendJson(res, 200, { ok: true, wardrobe: wardrobeView(syncProgress()) });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/shop") {
      await syncShop(url.searchParams.get("refresh") === "1" ? 10_000 : 5 * 60_000);
      sendJson(res, 200, { ok: true, shop: shopSummary(), wardrobe: wardrobeView(syncProgress()) });
      return;
    }

    if (req.method === "POST" && (url.pathname === "/api/shop/buy" || url.pathname === "/api/shop/checkout")) {
      let body: Record<string, unknown>;
      try {
        body = await readJsonBody(req);
      } catch {
        sendJson(res, 400, { ok: false, error: "Invalid JSON body." });
        return;
      }
      const item = WARDROBE_CATALOG.find((i) => i.id === body.itemId && isShopItem(i));
      if (!item) {
        sendJson(res, 404, { ok: false, error: "That look is not in the shop." });
        return;
      }
      const wallet = options.config.intelWalletAddress;
      if (!options.bridge || !wallet) {
        sendJson(res, 409, { ok: false, error: "Set up NAMI's work wallet first (Settings, Wallets). Looks are kept on her wallet." });
        return;
      }
      // Sync first, so a look already paid by card is never offered for payment again.
      await syncShop(60_000);
      if (wardrobeView(syncProgress()).items.find((i) => i.id === item.id)?.unlocked) {
        sendJson(res, 409, { ok: false, error: "She already has this look." });
        return;
      }
      const quote = shopState.view?.items.find((i) => i.id === item.id);
      if (!shopState.view?.enabled || !quote) {
        sendJson(res, 503, { ok: false, error: "The shop is not open yet. Nothing was charged." });
        return;
      }

      if (url.pathname === "/api/shop/checkout") {
        const method = body.method === "pix" ? "pix" : body.method === "card" ? "card" : null;
        if (!method || !shopState.view.rails[method]) {
          sendJson(res, 503, { ok: false, error: `${method === "pix" ? "Pix" : "Card"} payments are not available yet.` });
          return;
        }
        try {
          const { checkoutUrl } = await options.bridge.createShopCheckout({ itemId: item.id, wallet, method });
          sendJson(res, 200, { ok: true, checkoutUrl });
        } catch (error) {
          sendJson(res, 502, { ok: false, error: error instanceof Error ? error.message : "Checkout unavailable." });
        }
        return;
      }

      // USDC: the owner confirmed this exact price in the console.
      const confirmed = Number(body.priceUsd);
      if (!shopState.view.rails.usdc) {
        sendJson(res, 503, { ok: false, error: "USDC payments are not available yet." });
        return;
      }
      if (!Number.isFinite(confirmed) || Math.abs(confirmed - quote.priceUsd) > 1e-9) {
        sendJson(res, 409, { ok: false, error: `The price is now $${quote.priceUsd.toFixed(2)}. Please confirm again.`, priceUsd: quote.priceUsd });
        return;
      }
      if (!options.bridge.hasIntelSigner()) {
        sendJson(res, 409, { ok: false, error: "Unlock NAMI's work wallet first (Settings, Wallets)." });
        return;
      }
      const outcome = await options.bridge.buyShopItem({ itemId: item.id, wallet, expectedPriceUsd: quote.priceUsd });
      if (!outcome.ok && !outcome.owned) {
        sendJson(res, outcome.pending ? 202 : 402, { ok: false, pending: Boolean(outcome.pending), error: outcome.error });
        return;
      }
      wardrobeStore.grantOwned([item.id]);
      // "It appears on her."
      wardrobeStore.equip(item.slot, item.id);
      broadcastWardrobe();
      emitCompanion({
        type: "notification",
        at: new Date().toISOString(),
        state: "victory",
        text: outcome.ok ? `New look: ${item.name}. Thank you!` : `${item.name} was already mine.`,
        details: { unlocked: [item.id] },
      });
      shopState.fetchedAt = 0;
      sendJson(res, 200, {
        ok: true,
        ...(outcome.ok ? { paidUsd: outcome.paidUsd, receiptUrl: outcome.receiptUrl ?? null } : { alreadyOwned: true }),
        wardrobe: wardrobeView(syncProgress()),
      });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/trust") {
      const ctx = trustContext();
      await trustStore.refresh(ctx, { force: url.searchParams.get("refresh") === "1" });
      sendJson(res, 200, { ok: true, trust: trustStore.view(ctx) });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/trust/identity") {
      // Free lookup only: asks Tereno whether it granted NAMI an identity. Never pays, never signs.
      const ctx = trustContext();
      const result = await trustStore.checkIdentity(ctx);
      if (!result.ok) {
        sendJson(res, 502, { ok: false, error: result.error, trust: trustStore.view(ctx) });
        return;
      }
      sendJson(res, 200, { ok: true, identity: result.state, trust: trustStore.view(ctx) });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/progress") {
      sendJson(res, 200, { ok: true, progress: syncProgress() });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/report/weekly") {
      const d = options.watcher?.getDiscoveries();
      sendJson(res, 200, {
        ok: true,
        report: buildWeeklyReport({
          entries: options.ledger.allEntries(),
          watcherStats: options.watcher?.getStats() ?? null,
          launches: d?.launches ?? [],
        }),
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
        const uiContext =
          body.uiContext && typeof body.uiContext === "object"
            ? (body.uiContext as Parameters<NamiChatSession["send"]>[2])
            : undefined;
        emitCompanion({
          type: "state",
          at: new Date().toISOString(),
          state: ((pmEnabled || paxEnabled) ? /0x[a-fA-F0-9]{40}|\bKX[A-Z0-9]{2,}|polymarket\.com|kalshi\.com|predictasiax\.com|\bpax\b/i : /0x[a-fA-F0-9]{40}/).test(message)
            ? "investigating"
            : "thinking",
        });
        const result = await options.chatSession.send(message, "local_ui", uiContext);
        if (result.reply.startsWith("[NOTICE REQUIRED]")) {
          sendJson(res, 428, { ok: false, consentRequired: true, error: result.reply, result });
          return;
        }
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
      if (consentBlocked(res)) return;
      try {
        const body = await readJsonBody(req);
        const reqMarket = String(body.market ?? "base");
        if (reqMarket === "predictasiax") {
          if (!paxEnabled) {
            sendJson(res, 403, { ok: false, error: "PredictAsiaX integration is disabled (set NAMI_PAX_ENABLED=true)." });
            return;
          }
        } else if (!pmEnabled && reqMarket !== "base") {
          sendJson(res, 403, { ok: false, error: PM_DISABLED_ERROR });
          return;
        }
        const rail = String(body.rail ?? "auto");
        const hasPaidRail = Boolean(options.config.intelWalletAddress || options.config.prepaidTokenConfigured);
        const paysUsdc = rail === "paid" || (rail === "auto" && hasPaidRail);
        if (paysUsdc) {
          if (canAutoApprovePaidCheck(body)) {
            const out = await runInvestigation(body, true);
            sendJson(res, out.status, { ...out.payload, autoApproved: true });
            return;
          }
          const ceiling = estimateCheckCeilingUsd(body);
          const approval = requestApproval({
            kind: "paid_check",
            title: `Paid check · ${describeInvestigation(body)}`,
            detail: `Spends up to $${ceiling.toFixed(2)} USDC (x402 or prepaid key). Shared results cost less. Checks are automated and can be wrong.`,
            amountUsd: ceiling,
            payload: body,
          });
          sendJson(res, 202, { ok: true, pending: true, approval });
          return;
        }
        const out = await runInvestigation(body);
        sendJson(res, out.status, out.payload);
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
        const rawQuests = await options.questWorker.listOpenQuests();
        const quests = pmEnabled ? rawQuests : rawQuests.filter((q) => !isPredictionQuest(q));
        sendJson(res, 200, { ok: true, quests });
      } catch (err) {
        sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/network") {
      try {
        const [leaderboard, bountiesRaw, quests, hunt, claimsRaw, opportunitiesRaw] = await Promise.all([
          options.bridge?.fetchLeaderboard().catch(() => null) ?? Promise.resolve(null),
          options.bridge?.fetchBounties().catch(() => null) ?? Promise.resolve(null),
          (options.questWorker?.listOpenQuests().catch(() => []) ?? Promise.resolve([])).then((qs) => (pmEnabled ? qs : qs.filter((q) => !isPredictionQuest(q)))),
          options.bridge?.fetchHunt().catch(() => null) ?? Promise.resolve(null),
          options.bridge?.fetchClaims(12).catch(() => null) ?? Promise.resolve(null),
          options.bridge?.fetchOpportunities(8).catch(() => null) ?? Promise.resolve(null),
        ]);
        const claims = Array.isArray((claimsRaw as { claims?: unknown[] } | null)?.claims)
          ? (claimsRaw as { claims: unknown[] }).claims.slice(0, 12)
          : [];
        const opportunities = Array.isArray((opportunitiesRaw as { opportunities?: unknown[] } | null)?.opportunities)
          ? (opportunitiesRaw as { opportunities: unknown[] }).opportunities.slice(0, 8)
          : [];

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
          hunt,
          claims,
          claimsOpen: (claimsRaw as { open?: unknown } | null)?.open ?? null,
          opportunities,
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
        const questId = typeof body.questId === "string" && body.questId ? body.questId : undefined;
        if (body.dryRun === false) {
          if (consentBlocked(res)) return;
          if (autonomy.autoSolveQuests) {
            if (options.policyGuard.isKillSwitchActive()) {
              sendJson(res, 422, { ok: false, error: "Kill switch is active. Release it first." });
              return;
            }
            const result = await options.questWorker.solveContractQuest({ questId, dryRun: false });
            emitCompanion({
              type: "notification",
              at: new Date().toISOString(),
              state: result.creditEarnedUsd > 0 ? "credit_earned" : "quest_completed",
              text: `Quest ${result.questId} auto-submitted (${result.creditEarnedUsd > 0 ? `+$${result.creditEarnedUsd.toFixed(4)} credit` : "waiting for verification"}).`,
              costUsd: result.creditEarnedUsd,
            });
            sendJson(res, 200, { ok: true, autoApproved: true, result });
            return;
          }
          const approval = requestApproval({
            kind: "quest_submit",
            title: `Submit quest ${questId ?? "(next open)"} to Tereno`,
            detail: "NAMI checks the contract on your Base RPC, signs the proof with your work wallet and submits it. $0 USDC, no gas.",
            amountUsd: 0,
            payload: { questId: questId ?? null },
          });
          sendJson(res, 202, { ok: true, pending: true, approval });
          return;
        }
        const result = await options.questWorker.solveContractQuest({ questId, dryRun: true });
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
        if (body.autoSolveQuests === true) {
          if (consentBlocked(res)) return;
          autonomy.autoSolveQuests = true;
          autonomy.updatedAt = new Date().toISOString();
        } else if (body.autoSolveQuests === false) {
          autonomy.autoSolveQuests = false;
          autonomy.updatedAt = new Date().toISOString();
        }
        const stats = options.watcher.updateConfig({
          intervalMs: typeof body.intervalMs === "number" ? body.intervalMs : undefined,
          autoSolveQuests: typeof body.autoSolveQuests === "boolean" ? body.autoSolveQuests : undefined,
          paused: typeof body.paused === "boolean" ? body.paused : undefined,
        });
        sendJson(res, 200, { ok: true, stats, autonomy: autonomyView() });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/autonomy") {
      try {
        const body = await readJsonBody(req);
        const nextAutoSolve =
          typeof body.autoSolveQuests === "boolean" ? body.autoSolveQuests : autonomy.autoSolveQuests;
        const maxAllowed = Math.min(HARD_MAX_AUTO_APPROVE_CHECK_USD, options.config.maxPriceUsd);
        const nextAutoChecks =
          body.autoApproveChecksUpToUsd !== undefined
            ? Number(body.autoApproveChecksUpToUsd)
            : autonomy.autoApproveChecksUpToUsd;

        if (!Number.isFinite(nextAutoChecks) || nextAutoChecks < 0 || nextAutoChecks > maxAllowed + 1e-9) {
          sendJson(res, 400, {
            ok: false,
            error: `autoApproveChecksUpToUsd must be between 0 and $${maxAllowed.toFixed(2)}.`,
          });
          return;
        }
        if ((nextAutoSolve || nextAutoChecks > 0) && consentBlocked(res)) return;

        autonomy.autoSolveQuests = nextAutoSolve;
        autonomy.autoApproveChecksUpToUsd = Number(nextAutoChecks.toFixed(4));
        autonomy.updatedAt = new Date().toISOString();

        if (typeof body.autoSolveQuests === "boolean") {
          options.watcher?.updateConfig({ autoSolveQuests: nextAutoSolve });
        }

        const parts: string[] = [];
        if (autonomy.autoSolveQuests) parts.push("$0 quests auto-on");
        if (autonomy.autoApproveChecksUpToUsd > 0) parts.push(`checks <= $${autonomy.autoApproveChecksUpToUsd.toFixed(2)}`);
        emitCompanion({
          type: "notification",
          at: autonomy.updatedAt,
          state: parts.length > 0 ? "greeting" : "idle",
          expression: parts.length > 0 ? "smile" : undefined,
          text:
            parts.length > 0
              ? `Session autonomy active (${parts.join(" · ")}). Kill Switch stops everything.`
              : "Session autonomy off. I will ask before every spend or quest submit.",
        });
        sendJson(res, 200, { ok: true, autonomy: autonomyView(), watcher: options.watcher?.getStats() ?? null });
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
        const rawBaseRpcUrl = typeof body.baseRpcUrl === "string" ? body.baseRpcUrl.trim() : options.config.baseRpcUrl;
        const baseRpcUrl = validateEndpointUrl(rawBaseRpcUrl, "baseRpcUrl");
        if (options.hosted && /^http:\/\//i.test(baseRpcUrl)) {
          sendJson(res, 400, { ok: false, error: "Hosted mode requires an https:// Base RPC URL." });
          return;
        }
        const llmProvider = String(body.llmProvider ?? "none");

        if (!["none", "ollama", "gaib-kiosk", "openai", "anthropic", "gemini"].includes(llmProvider)) {
          sendJson(res, 400, { ok: false, error: "Unsupported llmProvider." });
          return;
        }
        if (options.hosted && llmProvider === "ollama") {
          sendJson(res, 403, { ok: false, error: "Local Ollama provider is disabled in hosted mode." });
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
        persistSavedConfig({
          llmProvider,
          terenoApiUrl: options.config.terenoApiUrl,
          network: options.config.network,
          baseRpcUrl,
          maxPriceUsd,
          dailyIntelBudgetUsd,
          dailyLlmBudgetUsd,
        });

        // Update live in-memory caps immediately (still strictly within hard ceilings)
        options.config.maxPriceUsd = maxPriceUsd;
        options.config.dailyIntelBudgetUsd = dailyIntelBudgetUsd;
        options.config.dailyLlmBudgetUsd = dailyLlmBudgetUsd;
        options.config.baseRpcUrl = baseRpcUrl;
        autonomy.autoApproveChecksUpToUsd = Math.min(autonomy.autoApproveChecksUpToUsd, maxPriceUsd);
        options.chatSession?.reconfigure({ provider: llmProvider as never });

        sendJson(res, 200, { ok: true, path: options.hosted ? null : cfgPath, brain: brainView(), autonomy: autonomyView() });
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

    if (req.method === "POST" && url.pathname === "/api/consent") {
      try {
        const body = await readJsonBody(req);
        const acks = Array.isArray(body.acks) ? body.acks.map(String) : [];
        const missing = NAMI_NOTICE_ACKS.filter((a) => !acks.includes(a));
        if (body.version !== NAMI_NOTICE_VERSION || missing.length) {
          sendJson(res, 400, { ok: false, error: "Every item of the notice must be accepted.", missing });
          return;
        }
        const consent = writeConsentRecord(homeDir, NAMI_CLIENT_VERSION, acks);
        sendJson(res, 200, { ok: true, consent });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/keys") {
      sendJson(res, 200, { ok: true, ...brainView() });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/keys") {
      try {
        const body = await readJsonBody(req);
        if (!isKeyKind(body.kind)) throw new Error("Unknown key type.");
        if (options.hosted && body.kind === "ollama") {
          sendJson(res, 403, { ok: false, error: "Custom Ollama endpoints are disabled in hosted mode." });
          return;
        }
        const spec = KEY_SPECS[body.kind];
        const value = sanitizeKeyValue(spec, body.value);
        const test = await testKey(spec, value, keyFetch, {
          checkTerenoKey: async (token) => {
            const res = await keyFetch(`${options.config.terenoApiUrl.replace(/\/+$/, "")}/api/v1/prepaid/balance`, {
              headers: { authorization: `Bearer ${token}`, accept: "application/json" },
              signal: AbortSignal.timeout(8_000),
            });
            if (res.ok) return true;
            if (res.status === 401 || res.status === 403 || res.status === 404) return false;
            return null;
          },
        });
        if (test.status === "invalid") {
          sendJson(res, 422, { ok: false, error: test.detail, test: test.status });
          return;
        }
        writeEnvVar(homeDir, spec.envName, value);
        runtimeEnv[spec.envName] = value;
        if (spec.kind === "tereno") {
          options.bridge?.setPrepaidToken(value);
          options.config.prepaidTokenConfigured = true;
        }
        if (spec.provider && body.activate !== false) {
          options.chatSession?.reconfigure({ provider: spec.provider });
          persistSavedConfig({ llmProvider: spec.provider });
        }
        emitCompanion({
          type: "notification",
          at: new Date().toISOString(),
          state: "greeting",
          expression: "smile",
          text: spec.provider ? `Done! I now think with ${spec.label}.` : `${spec.label} saved.`,
        });
        sendJson(res, 200, { ok: true, test: test.status, warning: test.status === "unreachable" ? `Saved, but I could not test it right now (${test.detail}).` : null, ...brainView() });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/keys/remove") {
      try {
        const body = await readJsonBody(req);
        if (!isKeyKind(body.kind)) throw new Error("Unknown key type.");
        const spec = KEY_SPECS[body.kind];
        writeEnvVar(homeDir, spec.envName, null);
        delete runtimeEnv[spec.envName];
        if (spec.kind === "tereno") {
          options.bridge?.setPrepaidToken(undefined);
          options.config.prepaidTokenConfigured = false;
        }
        if (spec.provider && options.chatSession?.getActiveProvider().provider === spec.provider) {
          options.chatSession.reconfigure({ provider: "none" });
          persistSavedConfig({ llmProvider: "none" });
        }
        sendJson(res, 200, { ok: true, ...brainView() });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/brain") {
      try {
        const body = await readJsonBody(req);
        const provider = String(body.provider ?? "none");
        const allowed = ["none", "ollama", "anthropic", "openai", "gemini", "gaib-kiosk"];
        if (!allowed.includes(provider)) throw new Error("Unknown brain.");
        const needs = Object.values(KEY_SPECS).find((k) => k.provider === provider);
        if (needs && provider !== "ollama" && !runtimeEnv[needs.envName]?.trim()) {
          throw new Error(`Save a ${needs.label} key first.`);
        }
        options.chatSession?.reconfigure({ provider: provider as never });
        persistSavedConfig({ llmProvider: provider });
        sendJson(res, 200, { ok: true, ...brainView() });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "POST" && (url.pathname === "/api/wallet/create" || url.pathname === "/api/wallet/unlock")) {
      try {
        if (!options.bridge) throw new Error("TerenoBridge not attached.");
        const body = await readJsonBody(req);
        const passphrase = typeof body.passphrase === "string" ? body.passphrase : "";
        const creating = url.pathname.endsWith("/create");
        if (!creating) {
          const cutoff = Date.now() - 5 * 60_000;
          while (unlockFailures.length > 0 && unlockFailures[0]! < cutoff) unlockFailures.shift();
          if (unlockFailures.length >= 5) {
            sendJson(res, 429, { ok: false, error: "Too many failed unlock attempts. Wait a few minutes." });
            return;
          }
        }
        if (creating) {
          if (existsSync(keystoreFile)) throw new Error("A work wallet already exists. Unlock it with its password.");
          if (passphrase.trim().length < 12) throw new Error("Use a password with at least 12 characters.");
          createEncryptedKeystore({ filePath: keystoreFile, passphrase, role: "intel" });
        } else if (!existsSync(keystoreFile)) {
          throw new Error("There is no work wallet yet.");
        }
        let signer;
        try {
          signer = unlockEncryptedKeystore({ filePath: keystoreFile, passphrase, expectedRole: "intel" });
        } catch {
          if (!creating) unlockFailures.push(Date.now());
          throw new Error("Wrong password.");
        }
        unlockFailures.length = 0;
        options.bridge.attachIntelSigner(signer);
        options.config.intelWalletAddress = signer.address;
        persistSavedConfig({ intelWalletAddress: signer.address, intelKeystorePath: keystoreFile });
        emitCompanion({
          type: "notification",
          at: new Date().toISOString(),
          state: "greeting",
          expression: "smile",
          text: creating ? "Work wallet created! I can now earn real credits." : "Wallet unlocked. Back to work.",
        });
        sendJson(res, 200, { ok: true, ...brainView() });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    // Godot companion (Full motion), served only from a fixed list of export files.
    if ((req.method === "GET" || req.method === "HEAD") && url.pathname.startsWith("/companion-web/")) {
      const name = url.pathname.slice("/companion-web/".length);
      const type = Object.prototype.hasOwnProperty.call(COMPANION_WEB_FILES, name) ? COMPANION_WEB_FILES[name] : undefined;
      const file = join(companionWebRoot, name);
      let st: ReturnType<typeof statSync> | null = null;
      try {
        st = type ? lstatSync(file) : null;
      } catch {
        st = null;
      }
      if (!type || !st || !st.isFile() || st.isSymbolicLink() || st.size > COMPANION_WEB_MAX_BYTES) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
      const headers: Record<string, string> = {
        "content-type": type,
        "cache-control": "no-cache",
        etag,
        vary: "accept-encoding",
      };
      if (name === "index.html") {
        headers["content-security-policy"] = COMPANION_WEB_CSP;
        res.setHeader("X-Frame-Options", "SAMEORIGIN");
      }
      if (req.headers["if-none-match"] === etag) {
        res.writeHead(304, headers);
        res.end();
        return;
      }
      let body = file;
      const gz = `${file}.gz`;
      if (/\bgzip\b/.test(String(req.headers["accept-encoding"] ?? "")) && existsSync(gz) && !lstatSync(gz).isSymbolicLink()) {
        body = gz;
        headers["content-encoding"] = "gzip";
      }
      headers["content-length"] = String(statSync(body).size);
      res.writeHead(200, headers);
      res.end(req.method === "HEAD" ? undefined : readFileSync(body));
      return;
    }

    if (req.method === "GET" && url.pathname.startsWith("/assets/fonts/")) {
      const name = url.pathname.slice("/assets/fonts/".length);
      const file = join(brandRoot, "../fonts", name);
      if (!FONT_FILES.has(name) || !existsSync(file)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "content-type": "font/ttf", "cache-control": "public, max-age=604800" });
      res.end(readFileSync(file));
      return;
    }

    if (req.method === "GET" && url.pathname.startsWith("/assets/brand/")) {
      const name = url.pathname.slice("/assets/brand/".length);
      const file = join(brandRoot, name);
      if (!BRAND_FILES.has(name) || !existsSync(file)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "content-type": "image/png", "cache-control": "max-age=86400" });
      res.end(readFileSync(file));
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/approvals") {
      sendJson(res, 200, { ok: true, ...approvals.list() });
      return;
    }

    const approvalMatch = /^\/api\/approvals\/([0-9a-f-]{36})$/.exec(url.pathname);
    if (req.method === "POST" && approvalMatch) {
      try {
        const body = await readJsonBody(req);
        const decision = body.decision === "approve" ? "approve" : body.decision === "reject" ? "reject" : null;
        if (!decision) {
          sendJson(res, 400, { ok: false, error: "decision must be 'approve' or 'reject'." });
          return;
        }
        const rec = approvals.take(approvalMatch[1]!, decision);
        if (!rec) {
          sendJson(res, 409, { ok: false, error: "This request is no longer waiting (already decided or expired)." });
          return;
        }
        if (decision === "reject") {
          emitCompanion({ type: "notification", at: new Date().toISOString(), state: "idle", text: "Okay, skipped. Nothing was spent." });
          sendJson(res, 200, { ok: true, approval: rec });
          return;
        }
        const outcome = await executeApproval(rec);
        const done = approvals.finish(rec.id, outcome);
        if (!outcome.ok) {
          emitCompanion({ type: "notification", at: new Date().toISOString(), state: "confused", text: `Could not finish: ${outcome.error}` });
        }
        sendJson(res, outcome.ok ? 200 : 422, { ok: outcome.ok, approval: done, ...(outcome.ok ? { result: outcome.result } : { error: outcome.error }) });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/markets") {
      const venueParam = url.searchParams.get("venue") ?? "all";
      const allowedVenues: TerminalVenue[] = [
        ...(paxEnabled ? (["predictasiax"] as const) : []),
        "base",
        ...(pmEnabled ? (["polymarket", "kalshi"] as const) : []),
      ];
      if (venueParam === "all") {
        const results = await Promise.all(allowedVenues.map((v) => marketData.listMarkets(v, 16)));
        const liveRows = results.flatMap((r) => r.rows);
        const errors = Object.assign({}, ...results.map((r) => r.errors));
        watchlist.updateObservedPrices(liveRows.map((r) => ({ venue: r.venue, id: r.id, price: r.price })));
        // R-Q2: never an empty world because the PredictAsiaX feed blinked.
        const { rows, snapshotAt } = paxEnabled ? withPaxSnapshot(paxSnapshotPath, liveRows) : { rows: liveRows, snapshotAt: null };
        sendJson(res, 200, { ok: true, rows, errors, snapshotAt, fetchedAt: new Date().toISOString() });
        return;
      }
      const venue = (allowedVenues.includes(venueParam as TerminalVenue) ? venueParam : "base") as TerminalVenue;
      const list = await marketData.listMarkets(venue, 24);
      watchlist.updateObservedPrices(list.rows.map((r) => ({ venue: r.venue, id: r.id, price: r.price })));
      if (venue === "predictasiax") {
        const snap = withPaxSnapshot(paxSnapshotPath, list.rows);
        sendJson(res, 200, { ok: true, ...list, rows: snap.rows, snapshotAt: snap.snapshotAt });
        return;
      }
      sendJson(res, 200, { ok: true, ...list });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/markets/history") {
      const venue = url.searchParams.get("venue") as TerminalVenue | null;
      const rangeParam = url.searchParams.get("range") ?? "1W";
      const range = (["1D", "1W", "1M"].includes(rangeParam) ? rangeParam : "1W") as ChartRange;
      if (!venue || !["base", "polymarket", "kalshi", "predictasiax"].includes(venue)) {
        sendJson(res, 400, { ok: false, error: "venue must be base, predictasiax, polymarket or kalshi." });
        return;
      }
      if (venue === "predictasiax" && !paxEnabled) {
        sendJson(res, 403, { ok: false, error: "PredictAsiaX integration is disabled (set NAMI_PAX_ENABLED=true)." });
        return;
      }
      if (!pmEnabled && (venue === "polymarket" || venue === "kalshi")) {
        sendJson(res, 403, { ok: false, error: PM_DISABLED_ERROR });
        return;
      }
      const ref: Record<string, string> = {};
      for (const k of ["poolAddress", "clobTokenId", "ticker", "seriesTicker", "marketId", "eventId"]) {
        const v = url.searchParams.get(k);
        if (v) ref[k] = v.slice(0, 140);
      }
      try {
        const candles = await marketData.history(venue, ref, range);
        sendJson(res, 200, { ok: true, venue, range, candles });
      } catch (err) {
        sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    // ---- Watchlist (local persistent ~/.nami/watchlist.json) ----
    if (req.method === "GET" && url.pathname === "/api/watchlist") {
      sendJson(res, 200, { ok: true, items: watchlist.list() });
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/watchlist") {
      try {
        const body = await readJsonBody(req);
        const venue = String(body.venue ?? "") as TerminalVenue;
        if (!["base", "predictasiax", "polymarket", "kalshi"].includes(venue)) throw new Error("Unknown venue.");
        const marketId = String(body.marketId ?? "").trim();
        if (!marketId) throw new Error("marketId is required.");
        const item = watchlist.upsert({
          venue,
          marketId,
          title: String(body.title ?? marketId).slice(0, 200),
          price: Number.isFinite(Number(body.price)) ? Number(body.price) : 0,
          category: typeof body.category === "string" ? body.category.slice(0, 64) : undefined,
          url: typeof body.url === "string" ? body.url.slice(0, 300) : undefined,
        });
        sendJson(res, 200, { ok: true, item, items: watchlist.list() });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }
    if (req.method === "DELETE" && url.pathname.startsWith("/api/watchlist/")) {
      const targetId = decodeURIComponent(url.pathname.slice("/api/watchlist/".length));
      const removed = watchlist.remove(targetId);
      sendJson(res, 200, { ok: true, removed, items: watchlist.list() });
      return;
    }

    // ---- PredictAsiaX Specialized Terminal & Tereno Execution Bridge ----
    if (url.pathname.startsWith("/api/pax/")) {
      if (!paxEnabled) {
        sendJson(res, 403, { ok: false, error: "PredictAsiaX integration is disabled (set NAMI_PAX_ENABLED=true)." });
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/pax/markets") {
        try {
          const region = (url.searchParams.get("region") || "all").toLowerCase();
          const category = (url.searchParams.get("category") || "").trim().toLowerCase();
          const q = (url.searchParams.get("q") || "").trim().toLowerCase();
          const [list, categories] = await Promise.all([
            marketData.listMarkets("predictasiax", 40),
            marketData.paxCategories().catch(() => []),
          ]);
          let rows = list.rows;
          if (region === "asia") rows = rows.filter((r) => r.isAsiaFocused);
          if (category && category !== "all") rows = rows.filter((r) => (r.category || "").toLowerCase() === category);
          if (q) rows = rows.filter((r) => `${r.title} ${r.id} ${r.category || ""}`.toLowerCase().includes(q));
          watchlist.updateObservedPrices(list.rows.map((r) => ({ venue: r.venue, id: r.id, price: r.price })));
          sendJson(res, 200, {
            ok: true,
            rows,
            categories,
            attribution: "Market data via PredictAsiaX",
            intelligenceAttribution: "Intelligence powered by Tereno",
            fetchedAt: list.fetchedAt,
          });
        } catch (err) {
          sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }
      const paxDetailMatch = /^\/api\/pax\/markets\/([^/]+)$/.exec(url.pathname);
      if (req.method === "GET" && paxDetailMatch) {
        const marketId = decodeURIComponent(paxDetailMatch[1]!);
        try {
          const [orderbook, resolution] = await Promise.all([
            marketData.paxOrderBook(marketId).catch(() => null),
            marketData.paxResolution(marketId).catch(() => null),
          ]);
          sendJson(res, 200, {
            ok: true,
            marketId,
            orderbook,
            resolution,
            attribution: "Market data via PredictAsiaX",
            intelligenceAttribution: "Intelligence powered by Tereno",
          });
        } catch (err) {
          sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/pax/connect/status") {
        if (!options.bridge || !options.bridge.hasIntelSigner()) {
          sendJson(res, 200, { ok: true, connected: false, walletReady: false, connections: [], note: "Unlock or create an Intel Wallet to connect via Tereno Device Connect." });
          return;
        }
        try {
          const data = await options.bridge.getPaxConnectStatus();
          sendJson(res, 200, { ok: true, walletReady: true, ...data });
        } catch (err) {
          sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }
      const cloudHeadersFromReq = (): Record<string, string> => {
        const out: Record<string, string> = {};
        if (options.hosted) {
          for (const k of ["x-nami-cloud-user-id", "x-nami-cloud-agent-id", "x-nami-cloud-identity-proof"]) {
            const v = req.headers[k];
            if (typeof v === "string" && v.trim()) out[k] = v.trim();
          }
        }
        return out;
      };

      if (req.method === "POST" && url.pathname === "/api/pax/connect/start") {
        if (consentBlocked(res)) return;
        if (!options.bridge) {
          sendJson(res, 503, { ok: false, error: "TerenoBridge not attached." });
          return;
        }
        try {
          const started = await options.bridge.startPaxDeviceConnect({ cloudHeaders: cloudHeadersFromReq() });
          sendJson(res, 201, { ok: true, ...started });
        } catch (err) {
          sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/pax/connect/poll") {
        if (!options.bridge) {
          sendJson(res, 503, { ok: false, error: "TerenoBridge not attached." });
          return;
        }
        try {
          const body = await readJsonBody(req);
          const flowId = String(body.flowId ?? "").trim();
          if (!flowId) throw new Error("flowId is required.");
          const resPoll = await options.bridge.pollPaxDeviceConnect(flowId);
          sendJson(res, 200, { ok: true, ...resPoll });
        } catch (err) {
          sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/pax/connect/revoke") {
        if (!options.bridge) {
          sendJson(res, 503, { ok: false, error: "TerenoBridge not attached." });
          return;
        }
        try {
          const body = await readJsonBody(req);
          const connectionId = String(body.connectionId ?? "").trim();
          if (!connectionId) throw new Error("connectionId is required.");
          const resRev = await options.bridge.revokePaxConnect(connectionId);
          sendJson(res, 200, { ok: true, ...resRev });
        } catch (err) {
          sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/pax/orders/quote") {
        if (!options.bridge) {
          sendJson(res, 503, { ok: false, error: "TerenoBridge not attached." });
          return;
        }
        try {
          const body = await readJsonBody(req);
          const quote = await options.bridge.quotePaxOrder(body);
          sendJson(res, 200, { ok: true, ...quote });
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/pax/orders/simulate") {
        if (consentBlocked(res)) return;
        if (runtimeEnv.NAMI_PAX_SANDBOX_ENABLED?.trim().toLowerCase() !== "true") {
          sendJson(res, 403, { ok: false, error: "PredictAsiaX sandbox execution is disabled (set NAMI_PAX_SANDBOX_ENABLED=true)." });
          return;
        }
        if (!options.bridge) {
          sendJson(res, 503, { ok: false, error: "TerenoBridge not attached." });
          return;
        }
        try {
          const body = await readJsonBody(req);
          const price = Number(body.price);
          const size = Number(body.size);
          if (!Number.isFinite(price) || !Number.isFinite(size) || price <= 0 || price >= 1 || size <= 0 || price * size > 1.0001) {
            throw new Error("Simulated PAX demo intents are strictly capped at $1.00 virtual USDT with price in (0, 1).");
          }
          const idempotencyKey = String(body.idempotencyKey ?? `nami_sim_${Date.now()}_${randomBytes(4).toString("hex")}`);
          const executed = await options.bridge.executePaxOrder(
            { ...body, idempotencyKey },
            cloudHeadersFromReq(),
          );
          sendJson(res, 201, { ok: true, ...executed });
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }
      const paxRcptMatch = /^\/api\/pax\/receipts\/([^/]+)$/.exec(url.pathname);
      if (req.method === "GET" && paxRcptMatch) {
        if (!options.bridge) {
          sendJson(res, 503, { ok: false, error: "TerenoBridge not attached." });
          return;
        }
        try {
          const receipt = await options.bridge.getPaxReceipt(decodeURIComponent(paxRcptMatch[1]!));
          sendJson(res, 200, { ok: true, ...receipt });
        } catch (err) {
          sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }
    }

    if (req.method === "GET" && url.pathname === "/api/paper") {
      sendJson(res, 200, { ok: true, practice: true, ...(await paperView()) });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/paper/order") {
      if (consentBlocked(res)) return;
      try {
        const body = await readJsonBody(req);
        const venue = String(body.venue ?? "") as TerminalVenue;
        const side = String(body.side ?? "") as PaperSide;
        const sizeUsd = Number(body.sizeUsd);
        if (!["base", "polymarket", "kalshi", "predictasiax"].includes(venue)) throw new Error("Unknown venue.");
        if (venue === "predictasiax" && !paxEnabled) {
          sendJson(res, 403, { ok: false, error: "PredictAsiaX integration is disabled (set NAMI_PAX_ENABLED=true)." });
          return;
        }
        if (!pmEnabled && (venue === "polymarket" || venue === "kalshi")) {
          sendJson(res, 403, { ok: false, error: PM_DISABLED_ERROR });
          return;
        }
        if (!["long", "yes", "no"].includes(side)) throw new Error("side must be long, yes or no.");
        if (!Number.isFinite(sizeUsd) || sizeUsd <= 0) throw new Error("sizeUsd must be greater than 0.");
        if (!options.config.dryRun && options.config.executionEnabled) {
          throw new Error("Live order execution is not available in this version. Practice mode only.");
        }
        const price = Number(body.price);
        if (!Number.isFinite(price) || price <= 0) throw new Error("price must be a positive finite number.");
        if (venue !== "base" && price >= 1) throw new Error("Prediction price must be between 0 and 1.");
        // R-O3: a market Tereno flagged as block can never be sealed, whatever the client shows.
        const known = [body.marketId, body.title].map((k) => checkMemory.get(`${venue}:${String(k ?? "").toLowerCase()}`)).find(Boolean);
        if (known) body.checkVerdict = known;
        if (body.checkVerdict === "block") {
          sendJson(res, 409, { ok: false, error: "Tereno flagged this market (block). A blocked quest cannot be sealed." });
          return;
        }
        // R-L2, R-L4, R-L5: limits hold on the server too, whatever the client shows.
        if (venue !== "base") {
          const goal = goalStore.get();
          const history = paperBook.snapshot().history;
          const gp = computeGoalProgress(goal, dailyRealizedPnl(history));
          if (gp.suggestedMaxPositionUsd > 0 && sizeUsd > gp.suggestedMaxPositionUsd + 1e-9) {
            sendJson(res, 409, { ok: false, error: `Above your max per setup ($${gp.suggestedMaxPositionUsd.toFixed(2)}).` });
            return;
          }
          if (goal.active && gp.stopTriggered) {
            sendJson(res, 409, { ok: false, error: "Daily stop hit. Seals reopen at 00:00 UTC." });
            return;
          }
          const tilt = tiltPause(history, Date.now());
          if (tilt.active && tilt.untilMs) {
            sendJson(res, 409, { ok: false, error: `Cool-down after two losing exits in a row. Seals reopen at ${new Date(tilt.untilMs).toISOString().slice(11, 16)} UTC.` });
            return;
          }
        }
        const confidence = Number(body.confidence);
        const title = String(body.title ?? body.marketId ?? "").slice(0, 160);
        const approval = requestApproval({
          kind: "paper_order",
          title: `Practice ${side === "long" ? "buy" : `buy ${side.toUpperCase()}`} · ${title.slice(0, 60)}`,
          detail: `Simulated $${sizeUsd.toFixed(2)} order at the live price. No wallet signs anything. This is your decision, not a recommendation.`,
          amountUsd: 0,
          practiceUsd: sizeUsd,
          payload: {
            venue,
            marketId: String(body.marketId ?? ""),
            title,
            side,
            sizeUsd,
            price,
            checkVerdict: typeof body.checkVerdict === "string" ? body.checkVerdict : null,
            confidence: Number.isFinite(confidence) ? Math.max(0.5, Math.min(0.99, confidence)) : null,
          },
        });
        sendJson(res, 202, { ok: true, pending: true, approval });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/paper/close") {
      try {
        const body = await readJsonBody(req);
        const id = String(body.positionId ?? "");
        const pos = paperBook.snapshot().positions.find((p) => p.id === id);
        if (!pos) throw new Error("Position not found.");
        const fresh = await marketData.findMarket(pos.venue, pos.marketId).catch(() => null);
        if (!fresh) throw new Error("No live price for this market right now; try again shortly.");
        const closed = paperBook.close(id, fresh.price);
        sendJson(res, 200, { ok: true, closed, book: await paperView() });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/paper/loot-seen") {
      try {
        const body = await readJsonBody(req);
        sendJson(res, 200, { ok: true, marked: paperBook.markLootSeen(String(body.tradeId ?? "")) });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/replay/next") {
      if (!paxEnabled) {
        sendJson(res, 403, { ok: false, error: "Replay uses resolved PredictAsiaX markets (set NAMI_PAX_ENABLED=true)." });
        return;
      }
      try {
        const pool = await marketData.paxReplayPool();
        const played = replayStore.playedIds();
        const skip = new Set(url.searchParams.getAll("skip").map(String).slice(0, 50));
        const card = pickReplay(pool, played, skip);
        sendJson(res, 200, {
          ok: true,
          replay: true,
          card,
          remaining: pool.filter((c) => !played.has(c.marketId)).length,
          calibration: calibration(),
          attribution: "Market data via PredictAsiaX",
        });
      } catch (err) {
        sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/live") {
      sendJson(res, 200, liveView(req));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/live") {
      try {
        const body = await readJsonBody(req);
        const patch: Parameters<LiveStore["update"]>[0] = {};
        if (body.scene !== undefined) {
          if (!isLiveScene(body.scene)) throw new Error("scene must be starting, battle, loot or brb.");
          patch.scene = body.scene;
        }
        if (body.kickChannel !== undefined) {
          const slug = body.kickChannel === null || body.kickChannel === "" ? null : kickSlug(body.kickChannel);
          if (body.kickChannel && !slug) throw new Error("Use your Kick channel name, e.g. kick.com/yourname.");
          patch.kickChannel = slug;
        }
        if (body.focus !== undefined) patch.focus = body.focus === null ? null : parseFocus(body.focus);
        const prev = liveStore.get();
        const next = Object.keys(patch).length ? liveStore.update(patch) : prev;
        if (patch.kickChannel !== undefined && patch.kickChannel !== prev.kickChannel) {
          if (patch.kickChannel) kickChat.connect(patch.kickChannel);
          else kickChat.disconnect();
        } else if (patch.kickChannel && kickChat.view().status === "error") kickChat.connect(patch.kickChannel);
        crowd.setRound(next.focus?.marketId ?? null);
        if (body.newRound === true) crowd.newRound();
        sendJson(res, 200, liveView(req));
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : "Bad live settings." });
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/live/rotate") {
      liveStore.rotate();
      sendJson(res, 200, liveView(req));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/replay/seal") {
      if (!paxEnabled) {
        sendJson(res, 403, { ok: false, error: "Replay uses resolved PredictAsiaX markets (set NAMI_PAX_ENABLED=true)." });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const marketId = String(body.marketId ?? "");
        const side = String(body.side ?? "");
        const confidence = Number(body.confidence);
        if (side !== "yes" && side !== "no") throw new Error("side must be yes or no.");
        if (!Number.isFinite(confidence) || confidence < 0.5 || confidence > 0.99) throw new Error("confidence must be between 0.5 and 0.99.");
        const card = (await marketData.paxReplayPool()).find((c) => c.marketId === marketId);
        if (!card) throw new Error("This market is not in today's Replay pool.");
        if (replayStore.playedIds().has(marketId)) {
          sendJson(res, 409, { ok: false, error: "Already played: a revealed Replay cannot be played again." });
          return;
        }
        const r = await marketData.paxResolution(marketId);
        const outcome = r.status === "settled" ? String(r.settledOutcome ?? "").toUpperCase() : "";
        if (outcome !== "YES" && outcome !== "NO") throw new Error("PredictAsiaX has no final outcome for this market yet.");
        const before = buildProgress(options.ledger.allEntries(), progressStore.get(), new Date(), disciplineInput()).xp;
        const play = replayStore.record({
          marketId,
          title: card.title,
          side,
          confidence,
          yesPrice: card.yesPrice,
          snapshotDay: card.snapshotDay,
          outcome,
          won: (side === "yes") === (outcome === "YES"),
          at: new Date().toISOString(),
        });
        if (!play) {
          sendJson(res, 409, { ok: false, error: "Already played: a revealed Replay cannot be played again." });
          return;
        }
        const progress = syncProgress();
        sendJson(res, 200, {
          ok: true,
          replay: true,
          play,
          settledAt: r.settlementTime,
          xpGained: progress.xp - before,
          xpRule: `+${XP_RULES.replayDone} XP per replay (up to ${XP_RULES.replayDailyLimit} a day)`,
          calibration: calibration(),
          progress,
          attribution: "Market data via PredictAsiaX",
        });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/paper/reset") {
      paperBook.reset();
      sendJson(res, 200, { ok: true, book: await paperView() });
      return;
    }

    sendJson(res, 404, { error: "Not found" });
  }

  server.headersTimeout = 30_000;
  server.requestTimeout = 60_000;

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(options.port ?? 4242, "127.0.0.1", () => resolveListen());
  });

  const addr = server.address() as AddressInfo;
  companion = attachCompanionWebSocket(server, addr.port, options, () => ({ wardrobe: wardrobeStore.equipped() }));
  return {
    server,
    port: addr.port,
    url: `http://127.0.0.1:${addr.port}`,
    localToken,
    localTokenPath,
    companionWsUrl: companion.wsUrl,
    companionTokenPath: companion.tokenPath,
    broadcastCompanionEvent: (ev) => companion?.broadcast(ev),
    close: async () => {
      clearInterval(progressTimer);
      clearInterval(shopTimer);
      missionApi.close();
      kickChat.disconnect();
      await companion?.close();
      await new Promise<void>((res, rej) => server.close((err) => (err ? rej(err) : res())));
    },
  };
}
