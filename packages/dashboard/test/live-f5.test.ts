import assert from "node:assert/strict";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { EconomicLedger, loadEconomicConfig, PolicyGuard } from "@tereno/nami-economics";
import { MarketDataClient, type PaperClosedTrade, type PaperPosition } from "@tereno/nami-markets";
import { NAMI_NOTICE_ACKS, NAMI_NOTICE_VERSION, startLocalDashboard } from "../src/index.js";
import {
  buildOverlayState,
  COMPLIANCE_CHIP,
  CrowdTally,
  KickChat,
  kickSlug,
  LiveStore,
  parseVote,
  type KickChatLike,
  type KickChatView,
  type WsLike,
} from "../src/live.js";

const pos = (over: Partial<PaperPosition> = {}): PaperPosition => ({
  id: "p1",
  venue: "predictasiax",
  marketId: "m1",
  title: "Will the Nikkei close above 40,000 on Friday?",
  side: "no",
  sizeUsd: 7.5,
  entryPrice: 0.41,
  qty: 18.29,
  openedAt: "2026-12-21T10:00:00.000Z",
  checkVerdict: "allow",
  ...over,
});
const offChat: KickChatView = { channel: null, status: "off", error: null, lastMessageAt: null };
const onChat: KickChatView = { channel: "namizero", status: "connected", error: null, lastMessageAt: null };

describe("Oracle Run F5 · Live rules", () => {
  it("reads only !yes / !no as votes and a Kick slug from a name or URL", () => {
    assert.equal(parseVote("!yes"), "YES");
    assert.equal(parseVote("  NO "), "NO");
    assert.equal(parseVote("yes please"), null);
    assert.equal(parseVote("!buy"), null);
    assert.equal(kickSlug("https://kick.com/NamiZero"), "namizero");
    assert.equal(kickSlug("@nami_zero"), "nami_zero");
    assert.equal(kickSlug("kick.com/../etc"), null);
    assert.equal(kickSlug("a b"), null);
  });

  it("counts one vote per chatter per round, the last side counts, and a new quest opens a new round", () => {
    const t = new CrowdTally();
    assert.equal(t.vote("kenji", "YES"), false, "no round, no vote");
    t.setRound("m1");
    t.vote("kenji", "YES");
    t.vote("Kenji", "NO");
    t.vote("minji", "YES");
    assert.deepEqual(t.view(), { round: "m1", yes: 1, no: 1, total: 2, yesPct: 50 });
    t.setRound("m2");
    assert.deepEqual(t.view(), { round: "m2", yes: 0, no: 0, total: 0, yesPct: null }, "no votes is null, never a made-up 50%");
  });

  it("R-C2/R-C3/R-C5: the overlay carries no money figure, no votes without chat, and only real prices", () => {
    const tally = new CrowdTally();
    tally.setRound("m1");
    tally.vote("kenji", "YES");
    const history: PaperClosedTrade[] = [
      { ...pos({ id: "h1", marketId: "m0", title: "Old quest", side: "yes" }), exitPrice: 1, closedAt: "2026-12-20T09:00:00.000Z", realizedUsd: 4.2, resolution: { outcome: "YES", settledAt: "2026-12-20T09:00:00.000Z", won: true } },
    ];
    const focus = { venue: "predictasiax", marketId: "m1", title: pos().title, yesPrice: 0.38, at: "2026-12-21T09:59:00.000Z" };
    const off = buildOverlayState({ settings: { scene: "battle", focus, kickChannel: "namizero" }, positions: [pos()], history, crowd: tally.view(), chat: offChat });
    assert.equal(off.chip, COMPLIANCE_CHIP);
    assert.deepEqual(off.crowd, { connected: false, channel: "namizero" }, "chat off: no tally at all");
    assert.equal(off.quest?.yesPct, 38);
    assert.equal(off.quest?.namiSide, "NO");
    assert.equal(off.timeline.filter((e) => e.done).length, 3);
    const json = JSON.stringify(off);
    assert.doesNotMatch(json, /7\.5|18\.29|4\.2|sizeUsd|realized|qty|\$/, "no stake, size or P&L on the overlay");

    const on = buildOverlayState({ settings: { scene: "battle", focus, kickChannel: "namizero" }, positions: [pos()], history, crowd: tally.view(), chat: onChat });
    assert.equal(on.crowd.connected, true);
    assert.equal(on.crowd.connected && on.crowd.total, 1);

    const loot = buildOverlayState({ settings: { scene: "battle", focus, kickChannel: null }, positions: [], history, crowd: tally.view(), chat: offChat, sceneOverride: "loot" });
    assert.equal(loot.scene, "loot", "?scene= pins the scene");
    assert.deepEqual([loot.loot?.outcome, loot.loot?.won], ["YES", true]);
    const noPrice = buildOverlayState({ settings: { scene: "battle", focus: { ...focus, yesPrice: null }, kickChannel: null }, positions: [], history: [], crowd: tally.view(), chat: offChat });
    assert.equal(noPrice.quest?.yesPct, null);
    assert.equal(noPrice.quest?.sealed, false);
  });

  it("LiveStore keeps the token private (0600) and rotation changes it", () => {
    const dir = mkdtempSync(join(tmpdir(), "nami-live-"));
    try {
      const store = new LiveStore(join(dir, "live.json"));
      const t1 = store.get().token;
      assert.match(t1, /^[0-9a-f]{48}$/);
      assert.equal(statSync(join(dir, "live.json")).mode & 0o777, 0o600);
      assert.notEqual(store.rotate().token, t1);
      assert.equal(new LiveStore(join(dir, "live.json")).get().token, store.get().token);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("KickChat reads chat as a guest over Kick's realtime socket and hands every line to the tally", async () => {
    const sent: string[] = [];
    const handlers: Record<string, (x?: unknown) => void> = {};
    const ws: WsLike = {
      send: (d) => void sent.push(d),
      close: () => {},
      on: ((ev: string, cb: (x?: unknown) => void) => {
        handlers[ev] = cb;
      }) as WsLike["on"],
    };
    const calls: string[] = [];
    const fakeFetch = (async (url: string) => {
      calls.push(String(url));
      const body = String(url).includes("/v2/channels/")
        ? { id: 77, chatroom: { id: 88 } }
        : String(url).includes("/chat/connection")
          ? { data: { connections: [{ provider: "centrifugo", credentials: { url: "wss://realtime.us-east-1.platform.kick.com/connection/websocket" } }] } }
          : { data: { token: "guest-token" } };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof fetch;
    const lines: Array<[string, string]> = [];
    const chat = new KickChat((u, c) => void lines.push([u, c]), { fetch: fakeFetch, openSocket: () => ws, setTimer: () => ({}), clearTimer: () => {} });
    chat.connect("namizero");
    for (let i = 0; i < 20 && !handlers.open; i++) await new Promise((r) => setTimeout(r, 5));
    handlers.open!();
    assert.match(sent[0]!, /"token":"guest-token"/);
    handlers.message!(JSON.stringify({ id: 1, connect: { ttl: 2699 } }));
    assert.match(sent[1]!, /chatrooms\.88\.v2/);
    handlers.message!(JSON.stringify({ id: 2, subscribe: {} }));
    assert.equal(chat.view().status, "connected");
    handlers.message!(JSON.stringify({ push: { pub: { data: { event: "App\\Events\\ChatMessageEvent", data: JSON.stringify({ content: "!yes", sender: { username: "kenji_88" } }) } } } }));
    handlers.message!("{}");
    assert.deepEqual(lines, [["kenji_88", "!yes"]]);
    assert.equal(sent.at(-1), "{}", "answers the server ping");
    assert.ok(calls.every((u) => /^https:\/\/(web\.)?kick\.com\//.test(u)));
    chat.disconnect();
    assert.equal(chat.view().status, "off");
  });
});

describe("Oracle Run F5 · Live API and OBS overlay", () => {
  it("serves the overlay by token only, follows the console scene, and votes never create an order", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nami-live-e2e-"));
    let dash: Awaited<ReturnType<typeof startLocalDashboard>> | undefined;
    let push: ((u: string, c: string) => void) | null = null;
    const fakeChat: KickChatLike & { channel: string | null } = {
      channel: null,
      connect(slug) {
        this.channel = slug;
      },
      disconnect() {
        this.channel = null;
      },
      view() {
        return this.channel ? { channel: this.channel, status: "connected", error: null, lastMessageAt: null } : { channel: null, status: "off", error: null, lastMessageAt: null };
      },
    };
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const policyGuard = new PolicyGuard(config, ledger);
      const marketData = new MarketDataClient((async () => new Response("offline", { status: 503 })) as typeof fetch);
      dash = await startLocalDashboard({
        config,
        ledger,
        policyGuard,
        marketData,
        paxEnabled: true,
        runtimeEnv: { NAMI_HOME: dir },
        port: 0,
        createKickChat: (onMessage) => {
          push = onMessage;
          return fakeChat;
        },
      });
      const auth = { authorization: `Bearer ${dash.localToken}`, "content-type": "application/json" };
      await fetch(`${dash.url}/api/consent`, { method: "POST", headers: auth, body: JSON.stringify({ version: NAMI_NOTICE_VERSION, acks: [...NAMI_NOTICE_ACKS] }) });

      const live = (await (await fetch(`${dash.url}/api/live`, { headers: auth })).json()) as { overlayUrl: string; scene: string };
      assert.match(live.overlayUrl, /\/overlay\/[0-9a-f]{48}$/);
      assert.equal(live.scene, "battle");
      assert.equal((await fetch(`${dash.url}/overlay/${"0".repeat(48)}`)).status, 404, "a wrong token gets nothing");
      const page = await fetch(live.overlayUrl);
      assert.equal(page.status, 200);
      assert.match(page.headers.get("content-security-policy") ?? "", /default-src 'none'/);
      assert.match(await page.text(), /PRACTICE · NOT FINANCIAL ADVICE · 18\+/);

      assert.equal((await fetch(`${dash.url}/api/live`, { method: "POST", headers: auth, body: JSON.stringify({ kickChannel: "bad name!" }) })).status, 400);
      await fetch(`${dash.url}/api/live`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ kickChannel: "kick.com/NamiZero", scene: "starting", focus: { venue: "predictasiax", marketId: "m1", title: "Will it rain in Seoul?", yesPrice: 0.62 } }),
      });
      assert.equal(fakeChat.channel, "namizero");
      push!("kenji", "!no");
      push!("minji", "!yes");
      push!("yuna", "!yes");
      push!("troll", "!buy 1000");
      const st = (await (await fetch(`${live.overlayUrl}/state`)).json()) as { scene: string; crowd: { connected: boolean; yesPct: number; total: number }; quest: { yesPct: number } };
      assert.equal(st.scene, "starting");
      assert.deepEqual([st.crowd.connected, st.crowd.total, st.crowd.yesPct], [true, 3, 67]);
      assert.equal(st.quest.yesPct, 62);
      const pinned = (await (await fetch(`${live.overlayUrl}/state?scene=brb`)).json()) as { scene: string };
      assert.equal(pinned.scene, "brb");

      const book = (await (await fetch(`${dash.url}/api/paper`, { headers: auth })).json()) as { positions: unknown[] };
      const approvals = (await (await fetch(`${dash.url}/api/approvals`, { headers: auth })).json()) as { pending?: unknown[] };
      assert.equal(book.positions.length, 0, "chat votes never open a position");
      assert.equal((approvals.pending ?? []).length, 0, "chat votes never queue an approval");

      const rotated = (await (await fetch(`${dash.url}/api/live/rotate`, { method: "POST", headers: auth })).json()) as { overlayUrl: string };
      assert.notEqual(rotated.overlayUrl, live.overlayUrl);
      assert.equal((await fetch(`${live.overlayUrl}/state`)).status, 404, "the old URL stops at once");
    } finally {
      await dash?.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
