import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { PaperClosedTrade, PaperPosition } from "@tereno/nami-markets";

/**
 * Oracle Run F5 · Live (Kick).
 *
 * R-C1: the compliance chip is always on the overlay.
 * R-C2: the overlay never carries balance, wallet, account ref, email, bankroll or stake.
 * R-C3: Crowd vs NAMI only with the Kick chat connected; no sample votes; votes never place an order
 *       (nothing in this file can reach the paper book, the approvals queue or a venue).
 * R-C5: no invented numbers: the tug-of-war is the market's own YES price, the tally is real votes.
 */

export const LIVE_SCENES = ["starting", "battle", "loot", "brb"] as const;
export type LiveScene = (typeof LIVE_SCENES)[number];
export const COMPLIANCE_CHIP = "PRACTICE · NOT FINANCIAL ADVICE · 18+";
export const LIVE_ATTRIBUTION = "Market data via PredictAsiaX · Intelligence by Tereno";

export interface LiveFocus {
  venue: string;
  marketId: string;
  title: string;
  /** The market's YES price (0..1) as the console last saw it. */
  yesPrice: number | null;
  at: string;
}

export interface LiveSettings {
  version: 1;
  token: string;
  kickChannel: string | null;
  scene: LiveScene;
  focus: LiveFocus | null;
}

export function isLiveScene(v: unknown): v is LiveScene {
  return typeof v === "string" && (LIVE_SCENES as readonly string[]).includes(v);
}

/** A Kick channel slug, from a bare slug or a kick.com URL. */
export function kickSlug(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let v = raw.trim();
  const m = /^(?:https?:\/\/)?(?:www\.)?kick\.com\/([^/?#\s]+)/i.exec(v);
  if (m) v = m[1]!;
  v = v.replace(/^@/, "").toLowerCase();
  return /^[a-z0-9_-]{2,25}$/.test(v) ? v : null;
}

export function parseFocus(raw: unknown, now = new Date()): LiveFocus | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const venue = typeof r.venue === "string" ? r.venue.slice(0, 32) : "";
  const marketId = typeof r.marketId === "string" ? r.marketId.slice(0, 160) : "";
  const title = typeof r.title === "string" ? r.title.replace(/\s+/g, " ").trim().slice(0, 200) : "";
  if (!venue || !marketId || !title) return null;
  const p = Number(r.yesPrice);
  return { venue, marketId, title, yesPrice: Number.isFinite(p) && p >= 0 && p <= 1 ? p : null, at: now.toISOString() };
}

export class LiveStore {
  private state: LiveSettings;
  constructor(private readonly path: string) {
    this.state = this.load();
  }

  private fresh(): LiveSettings {
    return { version: 1, token: randomBytes(24).toString("hex"), kickChannel: null, scene: "battle", focus: null };
  }

  private load(): LiveSettings {
    if (!existsSync(this.path)) {
      const s = this.fresh();
      this.write(s);
      return s;
    }
    try {
      const raw = JSON.parse(readFileSync(this.path, "utf8")) as Partial<LiveSettings>;
      const s = this.fresh();
      return {
        version: 1,
        token: typeof raw.token === "string" && /^[0-9a-f]{48}$/.test(raw.token) ? raw.token : s.token,
        kickChannel: kickSlug(raw.kickChannel) ?? null,
        scene: isLiveScene(raw.scene) ? raw.scene : "battle",
        focus: parseFocus(raw.focus) ? { ...parseFocus(raw.focus)!, at: typeof raw.focus?.at === "string" ? raw.focus.at : new Date().toISOString() } : null,
      };
    } catch {
      const s = this.fresh();
      this.write(s);
      return s;
    }
  }

  private write(s: LiveSettings): void {
    const tmp = `${this.path}.tmp`;
    writeFileSync(tmp, JSON.stringify(s, null, 2) + "\n", { mode: 0o600 });
    renameSync(tmp, this.path);
    chmodSync(this.path, 0o600);
  }

  get(): LiveSettings {
    return { ...this.state, focus: this.state.focus ? { ...this.state.focus } : null };
  }

  update(patch: Partial<Pick<LiveSettings, "kickChannel" | "scene" | "focus">>): LiveSettings {
    this.state = { ...this.state, ...patch };
    this.write(this.state);
    return this.get();
  }

  /** A new overlay URL; the old one stops answering at once. */
  rotate(): LiveSettings {
    this.state = { ...this.state, token: randomBytes(24).toString("hex") };
    this.write(this.state);
    return this.get();
  }
}

/** `!yes` / `!no` (or a bare yes / no). Anything else is chat, not a vote. */
export function parseVote(text: unknown): "YES" | "NO" | null {
  if (typeof text !== "string") return null;
  const t = text.trim().toLowerCase();
  if (t === "!yes" || t === "yes" || t === "!y") return "YES";
  if (t === "!no" || t === "no" || t === "!n") return "NO";
  return null;
}

export interface CrowdView {
  round: string | null;
  yes: number;
  no: number;
  total: number;
  /** Whole percent of YES votes; null with no votes (never a made-up 50%). */
  yesPct: number | null;
}

const MAX_VOTERS = 50_000;

/** One vote per chatter per round; a chatter may change side, the last one counts. */
export class CrowdTally {
  private round: string | null = null;
  private votes = new Map<string, "YES" | "NO">();
  private recent: Array<{ user: string; side: "YES" | "NO"; at: string }> = [];

  setRound(key: string | null): void {
    if (key === this.round) return;
    this.round = key;
    this.votes.clear();
    this.recent = [];
  }

  newRound(): void {
    this.votes.clear();
    this.recent = [];
  }

  vote(user: string, side: "YES" | "NO", now = new Date()): boolean {
    if (!this.round) return false;
    const u = String(user).toLowerCase().slice(0, 40);
    if (!u) return false;
    if (!this.votes.has(u) && this.votes.size >= MAX_VOTERS) return false;
    this.votes.set(u, side);
    this.recent.unshift({ user: String(user).slice(0, 40), side, at: now.toISOString() });
    this.recent.length = Math.min(this.recent.length, 6);
    return true;
  }

  view(): CrowdView {
    let yes = 0;
    for (const s of this.votes.values()) if (s === "YES") yes += 1;
    const total = this.votes.size;
    return { round: this.round, yes, no: total - yes, total, yesPct: total ? Math.round((yes / total) * 100) : null };
  }

  recentVotes(): Array<{ user: string; side: "YES" | "NO"; at: string }> {
    return this.recent.map((r) => ({ ...r }));
  }
}

/* ───────────────────────── Kick chat (read-only, guest) ───────────────────────── */

export type KickChatStatus = "off" | "connecting" | "connected" | "error";

export interface KickChatView {
  channel: string | null;
  status: KickChatStatus;
  error: string | null;
  lastMessageAt: string | null;
}

export interface WsLike {
  send(data: string): void;
  close(): void;
  on(event: "open", cb: () => void): unknown;
  on(event: "message", cb: (data: unknown) => void): unknown;
  on(event: "close", cb: () => void): unknown;
  on(event: "error", cb: (err: Error) => void): unknown;
}

export interface KickChatDeps {
  fetch: typeof fetch;
  openSocket(url: string): WsLike;
  setTimer(fn: () => void, ms: number): { unref?: () => void } | unknown;
  clearTimer(t: unknown): void;
}

export interface KickChatLike {
  connect(slug: string): void;
  disconnect(): void;
  view(): KickChatView;
}

const KICK_UA = "Mozilla/5.0 (compatible; NAMI-overlay)";

/**
 * Reads a Kick channel's public chat as a guest (no Kick login, no posting, no moderation).
 * Every chat line goes through `onMessage`; the server only turns `!yes` / `!no` into a tally.
 */
export class KickChat implements KickChatLike {
  private state: KickChatView = { channel: null, status: "off", error: null, lastMessageAt: null };
  private ws: WsLike | null = null;
  private timer: unknown = null;
  private generation = 0;
  private failures = 0;

  constructor(
    private readonly onMessage: (user: string, content: string) => void,
    private readonly deps: KickChatDeps,
  ) {}

  view(): KickChatView {
    return { ...this.state };
  }

  connect(slug: string): void {
    this.disconnect();
    this.state = { channel: slug, status: "connecting", error: null, lastMessageAt: null };
    this.failures = 0;
    void this.open(++this.generation);
  }

  disconnect(): void {
    this.generation += 1;
    if (this.timer) this.deps.clearTimer(this.timer);
    this.timer = null;
    const ws = this.ws;
    this.ws = null;
    try {
      ws?.close();
    } catch {
      /* already closed */
    }
    this.state = { channel: null, status: "off", error: null, lastMessageAt: null };
  }

  private retry(gen: number, error: string | null): void {
    if (gen !== this.generation) return;
    this.failures += 1;
    this.state = { ...this.state, status: error ? "error" : "connecting", error };
    if (this.timer) this.deps.clearTimer(this.timer);
    const ms = Math.min(60_000, 5_000 * 2 ** Math.min(this.failures - 1, 4));
    const t = this.deps.setTimer(() => {
      if (gen !== this.generation) return;
      this.state = { ...this.state, status: "connecting" };
      void this.open(gen);
    }, ms) as { unref?: () => void };
    t?.unref?.();
    this.timer = t;
  }

  private async open(gen: number): Promise<void> {
    const slug = this.state.channel;
    if (!slug) return;
    try {
      const chRes = await this.deps.fetch(`https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`, {
        headers: { accept: "application/json", "user-agent": KICK_UA },
        signal: AbortSignal.timeout(10_000),
      });
      if (chRes.status === 404) {
        if (gen === this.generation) this.state = { ...this.state, status: "error", error: "Kick channel not found." };
        return;
      }
      if (!chRes.ok) throw new Error(`Kick answered ${chRes.status}`);
      const ch = (await chRes.json()) as { id?: number; chatroom?: { id?: number } };
      const channelId = Number(ch.id);
      const chatroomId = Number(ch.chatroom?.id);
      if (!Number.isInteger(channelId) || !Number.isInteger(chatroomId)) throw new Error("Kick channel has no chatroom");

      const clientId = `nami-${randomBytes(6).toString("hex")}`;
      const post = async (path: string, body: unknown) => {
        const r = await this.deps.fetch(`https://web.kick.com/api${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json", "user-agent": KICK_UA },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(10_000),
        });
        if (!r.ok) throw new Error(`Kick realtime answered ${r.status}`);
        return (await r.json()) as { data?: Record<string, unknown> };
      };
      const conn = await post(`/v1/realtime/channels/${channelId}/chat/connection`, {
        client: { id: clientId, type: "web" },
        capabilities: { accepted_providers: [{ provider: "centrifugo" }] },
      });
      const connections = (conn.data?.connections ?? []) as Array<{ provider?: string; credentials?: { url?: string } }>;
      const url = connections.find((c) => c.provider === "centrifugo")?.credentials?.url ?? "";
      if (!/^wss:\/\/[a-z0-9.-]+\.kick\.com\//i.test(url)) throw new Error("Kick offered no chat socket NAMI can read");
      const auth = await post("/v1/realtime/auth/connection", { client_id: clientId });
      const token = typeof auth.data?.token === "string" ? auth.data.token : "";
      if (!token) throw new Error("Kick gave no guest token");
      if (gen !== this.generation) return;

      const ws = this.deps.openSocket(url);
      this.ws = ws;
      const channel = `chatrooms.${chatroomId}.v2`;
      ws.on("open", () => ws.send(JSON.stringify({ id: 1, connect: { token, name: "js" } })));
      ws.on("message", (data) => {
        if (gen !== this.generation) return;
        for (const line of String(data).split("\n")) {
          if (!line.trim()) continue;
          if (line.trim() === "{}") {
            ws.send("{}");
            continue;
          }
          let msg: Record<string, any>;
          try {
            msg = JSON.parse(line);
          } catch {
            continue;
          }
          if (msg.id === 1) {
            if (msg.error) return this.retry(gen, "Kick refused the guest connection.");
            ws.send(JSON.stringify({ id: 2, subscribe: { channel } }));
            const ttl = Number(msg.connect?.ttl);
            // Guest tokens expire: reconnect with a fresh one a minute before.
            if (Number.isFinite(ttl) && ttl > 120) {
              if (this.timer) this.deps.clearTimer(this.timer);
              const t = this.deps.setTimer(() => {
                if (gen !== this.generation) return;
                const old = this.ws;
                this.ws = null;
                try {
                  old?.close();
                } catch {
                  /* already closed */
                }
                void this.open(gen);
              }, (ttl - 60) * 1000) as { unref?: () => void };
              t?.unref?.();
              this.timer = t;
            }
          } else if (msg.id === 2) {
            if (msg.error) return this.retry(gen, "Kick refused the chat subscription.");
            this.failures = 0;
            this.state = { ...this.state, status: "connected", error: null };
          } else if (msg.push?.pub?.data) {
            const d = msg.push.pub.data as { event?: string; data?: unknown };
            if (d.event !== "App\\Events\\ChatMessageEvent") continue;
            try {
              const m = (typeof d.data === "string" ? JSON.parse(d.data) : d.data) as { content?: string; sender?: { username?: string } };
              this.state = { ...this.state, lastMessageAt: new Date().toISOString() };
              if (m?.sender?.username && typeof m.content === "string") this.onMessage(m.sender.username, m.content);
            } catch {
              /* not a chat line */
            }
          }
        }
      });
      ws.on("close", () => {
        if (gen !== this.generation || this.ws !== ws) return;
        this.ws = null;
        this.retry(gen, null);
      });
      ws.on("error", () => {
        /* close follows */
      });
    } catch (err) {
      this.retry(gen, err instanceof Error ? err.message : "Kick chat failed");
    }
  }
}

/* ───────────────────────── Overlay state ───────────────────────── */

export interface OverlayState {
  ok: true;
  scene: LiveScene;
  chip: string;
  attribution: string;
  quest: { title: string; venue: string; yesPct: number | null; namiSide: "YES" | "NO" | null; sealed: boolean } | null;
  timeline: Array<{ label: string; at: string | null; done: boolean }>;
  loot: { title: string; outcome: "YES" | "NO"; side: "YES" | "NO"; won: boolean; at: string | null } | null;
  crowd: ({ connected: true; channel: string } & CrowdView) | { connected: false; channel: string | null };
  caption: string;
}

const sideOf = (s: string): "YES" | "NO" => (String(s).toUpperCase() === "NO" ? "NO" : "YES");
const venueName = (v: string) => (v === "predictasiax" ? "PredictAsiaX" : v);

/** Everything the chat sees. Built from real state only, with no money figure in it (R-C2, R-C5). */
export function buildOverlayState(input: {
  settings: Pick<LiveSettings, "scene" | "focus" | "kickChannel">;
  positions: readonly PaperPosition[];
  history: readonly PaperClosedTrade[];
  crowd: CrowdView;
  chat: KickChatView;
  sceneOverride?: unknown;
}): OverlayState {
  const scene = isLiveScene(input.sceneOverride) ? input.sceneOverride : input.settings.scene;
  const focus = input.settings.focus;
  const latestOpen = [...input.positions].filter((p) => p.venue !== "base").sort((a, b) => b.openedAt.localeCompare(a.openedAt))[0];
  const pos = focus ? input.positions.find((p) => p.venue === focus.venue && p.marketId === focus.marketId) : latestOpen;
  const subjectTitle = focus?.title ?? pos?.title ?? null;
  const yesPrice = focus?.yesPrice ?? null;
  const quest = subjectTitle
    ? {
        title: subjectTitle,
        venue: venueName(focus?.venue ?? pos?.venue ?? ""),
        yesPct: yesPrice === null ? null : Math.round(yesPrice * 100),
        namiSide: pos ? sideOf(pos.side) : null,
        sealed: Boolean(pos),
      }
    : null;

  const timeline: OverlayState["timeline"] = quest
    ? [
        { label: "Quest on the board", at: focus?.at ?? null, done: true },
        { label: pos?.checkVerdict ? `Tereno check · ${String(pos.checkVerdict).toUpperCase()}` : "Tereno check", at: null, done: Boolean(pos?.checkVerdict) },
        { label: pos ? `Sealed ${sideOf(pos.side)} · practice` : "Seal", at: pos?.openedAt ?? null, done: Boolean(pos) },
        { label: "Market resolves", at: null, done: false },
      ]
    : [];

  const last = [...input.history].filter((t) => t.resolution).sort((a, b) => String(b.resolution!.settledAt ?? b.closedAt).localeCompare(String(a.resolution!.settledAt ?? a.closedAt)))[0];
  const loot = last
    ? { title: last.title, outcome: last.resolution!.outcome, side: sideOf(last.side), won: last.resolution!.won, at: last.resolution!.settledAt ?? last.closedAt }
    : null;

  const chatOn = input.chat.status === "connected" && Boolean(input.chat.channel);
  const crowd: OverlayState["crowd"] = chatOn ? { connected: true, channel: input.chat.channel!, ...input.crowd } : { connected: false, channel: input.settings.kickChannel };

  let caption: string;
  if (scene === "starting") caption = "Starting soon. Practice quests on Asia markets, each one checked on Tereno before I seal it.";
  else if (scene === "brb") caption = "Be right back. I am watching the board.";
  else if (scene === "loot") {
    caption = loot
      ? loot.won
        ? `Quest resolved ${loot.outcome}. I called ${loot.side}, and it landed.`
        : `Quest resolved ${loot.outcome}. I called ${loot.side}; this one goes on the record as a miss.`
      : "No quest has resolved yet. Loot shows up here the moment one does.";
  } else if (!quest) caption = "Picking the next quest on the Hub.";
  else if (quest.sealed) caption = `I called ${quest.namiSide} on "${quest.title}".${quest.yesPct === null ? "" : ` The market says ${quest.yesPct}% YES.`}`;
  else caption = `On the board: "${quest.title}".${chatOn ? " Chat, !yes or !no? I decide; your votes never place an order." : ""}`;

  return { ok: true, scene, chip: COMPLIANCE_CHIP, attribution: LIVE_ATTRIBUTION, quest, timeline, loot, crowd, caption };
}

/* ───────────────────────── Overlay page (OBS browser source) ───────────────────────── */

/**
 * 1920×1080, transparent. Polls `<token>/state` every 1.5 s. `?scene=battle` pins a scene, so each
 * OBS scene can carry its own browser source and OBS's own hotkeys switch them; without it the page
 * follows the scene picked in the console (keys 1–4 on the Live view).
 */
export function renderOverlayHtml(token: string): string {
  const t = JSON.stringify(token);
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1920,height=1080">
<title>NAMI · Live overlay</title>
<style>
  :root{--bone:#F2EEE6;--muted:#9A97A6;--yes:#18E28C;--no:#FF2E88;--cyan:#00E5FF;--money:#F2B84B;--action:#FF4F00;--ink:rgba(8,8,14,.86)}
  *{box-sizing:border-box}
  html,body{margin:0;background:transparent;color:var(--bone);font-family:"Space Grotesk","IBM Plex Sans",system-ui,sans-serif;overflow:hidden}
  .stage{position:relative;width:1920px;height:1080px}
  .chip{position:absolute;right:48px;top:40px;font:700 18px "IBM Plex Mono",monospace;letter-spacing:.12em;color:var(--money);border:2px solid rgba(242,184,75,.7);background:var(--ink);padding:8px 16px}
  .attr{position:absolute;right:48px;bottom:28px;font:600 15px "IBM Plex Mono",monospace;letter-spacing:.06em;color:var(--muted);background:var(--ink);padding:6px 12px}
  .nami{position:absolute;left:48px;bottom:48px;display:flex;align-items:flex-end;gap:22px;max-width:1180px}
  .nami img{width:220px;height:220px;object-fit:cover;border:3px solid var(--action);background:#F7EFE5}
  .cap{background:var(--ink);border-left:6px solid var(--action);padding:20px 26px;font-size:34px;line-height:1.25;font-weight:600;max-width:940px}
  .cap small{display:block;font:700 15px "IBM Plex Mono",monospace;letter-spacing:.16em;color:var(--action);margin-bottom:8px}
  .card{position:absolute;background:var(--ink);border:2px solid rgba(255,255,255,.12)}
  .quest{left:48px;top:40px;width:1180px;padding:22px 26px}
  .eyebrow{font:700 15px "IBM Plex Mono",monospace;letter-spacing:.16em;color:var(--cyan)}
  .qt{font-size:38px;font-weight:700;line-height:1.15;margin:8px 0 16px}
  .tug{position:relative;height:46px;display:flex;border:2px solid rgba(255,255,255,.16)}
  .tug .y{background:linear-gradient(90deg,#0c7a4b,var(--yes));transition:width .8s}
  .tug .n{flex:1;background:linear-gradient(90deg,var(--no),#7a0f45)}
  .tug span{position:absolute;top:0;bottom:0;display:flex;align-items:center;font:800 20px "IBM Plex Mono",monospace;padding:0 14px;text-shadow:0 1px 3px #000}
  .tug .l{left:0}.tug .r{right:0}
  .pick{display:inline-block;margin-top:14px;font:800 20px "IBM Plex Mono",monospace;padding:6px 14px;border:2px solid var(--cyan);color:var(--cyan)}
  .tl{display:flex;gap:10px;margin-top:16px}
  .tl div{flex:1;font:600 15px "IBM Plex Mono",monospace;padding:8px 10px;border-top:4px solid rgba(255,255,255,.18);color:var(--muted)}
  .tl div.done{border-color:var(--yes);color:var(--bone)}
  .crowd{right:48px;top:110px;width:560px;padding:20px 24px}
  .crowd .big{font-size:26px;font-weight:700;margin:10px 0}
  .crowd p{margin:8px 0 0;font-size:20px;color:var(--muted);line-height:1.35}
  .center{position:absolute;left:0;right:0;top:300px;text-align:center}
  .title{font:900 150px/1 "Space Grotesk",system-ui,sans-serif;letter-spacing:-.02em;text-transform:uppercase;text-shadow:0 6px 30px rgba(0,0,0,.6)}
  .title b{color:var(--action)}
  .sub{font:700 30px "IBM Plex Mono",monospace;letter-spacing:.2em;color:var(--cyan);margin-top:18px;text-shadow:0 2px 10px #000}
  .loot{left:50%;top:150px;transform:translateX(-50%);width:1100px;padding:36px 44px;text-align:center;border-color:var(--money)}
  .loot .res{font:900 120px/1 "Space Grotesk",system-ui,sans-serif;margin:16px 0}
  .loot .res.won{color:var(--yes)} .loot .res.lost{color:var(--no)}
  [hidden]{display:none!important}
</style></head>
<body><div class="stage">
  <div class="chip" id="chip">PRACTICE · NOT FINANCIAL ADVICE · 18+</div>
  <section id="battle" hidden>
    <div class="card quest"><div class="eyebrow" id="qEye">QUEST · PREDICTASIAX</div><div class="qt" id="qTitle"></div>
      <div class="tug" id="tug"><div class="y" id="tugY" style="width:50%"></div><div class="n"></div><span class="l" id="tugL"></span><span class="r" id="tugR"></span></div>
      <span class="pick" id="qPick"></span>
      <div class="tl" id="tl"></div>
    </div>
    <div class="card crowd" id="crowd"></div>
  </section>
  <section id="loot" hidden><div class="card loot"><div class="eyebrow" style="color:var(--money)">QUEST RESOLVED</div><div class="qt" id="lTitle"></div><div class="res" id="lRes"></div><div class="eyebrow" id="lSide"></div></div></section>
  <section id="starting" hidden><div class="center"><div class="title">NAMI <b>//</b> ZERO</div><div class="sub">STARTING SOON · ORACLE RUN</div></div></section>
  <section id="brb" hidden><div class="center"><div class="title">BRB</div><div class="sub">NAMI IS WATCHING THE BOARD</div></div></section>
  <div class="nami"><img id="ava" alt=""><div class="cap"><small id="capEye">NAMI</small><span id="cap"></span></div></div>
  <div class="attr" id="attr"></div>
</div>
<script>
(function(){
  var TOKEN=${t};
  var pin=new URLSearchParams(location.search).get('scene')||'';
  var $=function(id){return document.getElementById(id)};
  var ava=$('ava'); ava.src=TOKEN+'/avatar.png'; ava.onerror=function(){ava.style.display='none'};
  function txt(id,v){var el=$(id); if(el) el.textContent=v==null?'':String(v)}
  function paint(s){
    ['battle','loot','starting','brb'].forEach(function(k){$(k).hidden=k!==s.scene});
    txt('chip',s.chip); txt('attr',s.attribution); txt('cap',s.caption);
    txt('capEye',s.scene==='battle'?'NAMI · LIVE':s.scene==='loot'?'NAMI · LOOT':'NAMI');
    var q=s.quest;
    if(q){
      txt('qEye','QUEST · '+(q.venue||'').toUpperCase()); txt('qTitle',q.title);
      var tug=$('tug');
      if(q.yesPct==null){tug.style.opacity='.35'; $('tugY').style.width='50%'; txt('tugL','YES —'); txt('tugR','— NO');}
      else {tug.style.opacity='1'; $('tugY').style.width=Math.max(2,Math.min(98,q.yesPct))+'%'; txt('tugL','YES '+q.yesPct+'%'); txt('tugR',(100-q.yesPct)+'% NO');}
      txt('qPick',q.sealed?'NAMI CALLED '+q.namiSide:'NAMI IS DECIDING');
    } else { txt('qEye','HUB'); txt('qTitle','Picking the next quest'); txt('qPick',''); txt('tugL',''); txt('tugR',''); }
    var tl=$('tl'); tl.textContent='';
    (s.timeline||[]).forEach(function(e){var d=document.createElement('div'); if(e.done) d.className='done'; d.textContent=e.label; tl.appendChild(d)});
    var c=$('crowd'); c.textContent='';
    var eye=document.createElement('div'); eye.className='eyebrow'; eye.textContent='CROWD vs NAMI'; c.appendChild(eye);
    if(s.crowd.connected){
      var big=document.createElement('div'); big.className='big';
      big.textContent=s.crowd.total? ('Chat '+s.crowd.yesPct+'% YES · '+s.crowd.total+' vote'+(s.crowd.total===1?'':'s')) : 'Chat: type !yes or !no';
      c.appendChild(big);
      var p=document.createElement('p'); p.textContent='kick.com/'+s.crowd.channel+' · votes are a scoreboard, they never place an order.'; c.appendChild(p);
    } else {
      var p2=document.createElement('p'); p2.textContent='Connect your Kick chat in NAMI › Live to let chat vote.'; c.appendChild(p2);
    }
    var l=s.loot;
    if(l){ txt('lTitle',l.title); var r=$('lRes'); r.textContent=l.outcome+(l.won?' ✓':' ✗'); r.className='res '+(l.won?'won':'lost'); txt('lSide','NAMI CALLED '+l.side); }
    else { txt('lTitle','Waiting for the first resolution'); txt('lRes',''); txt('lSide',''); }
  }
  function tick(){
    fetch(TOKEN+'/state'+(pin?('?scene='+encodeURIComponent(pin)):''),{cache:'no-store'})
      .then(function(r){return r.ok?r.json():null})
      .then(function(s){ if(s&&s.ok) paint(s); })
      .catch(function(){})
      .then(function(){ setTimeout(tick,1500) });
  }
  tick();
})();
</script></body></html>`;
}
