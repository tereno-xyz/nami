import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { WebSocket } from "ws";
import { NamiChatSession } from "@tereno/nami-core";
import { EconomicLedger, loadEconomicConfig, PolicyGuard } from "@tereno/nami-economics";
import { BaseAdapter, KalshiAdapter, MarketDataClient, NamiWatchDaemon, PolymarketAdapter, QuestWorker } from "@tereno/nami-markets";
import { TerenoBridge } from "@tereno/nami-tereno-bridge";
import { NAMI_NOTICE_ACKS, NAMI_NOTICE_VERSION, parseCosmeticCommand, startLocalDashboard, type CompanionEvent } from "../src/index.js";

async function acceptNotice(baseUrl: string, token: string): Promise<void> {
  const res = await fetch(`${baseUrl}/api/consent`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ version: NAMI_NOTICE_VERSION, acks: [...NAMI_NOTICE_ACKS] }),
  });
  assert.equal(res.status, 200);
}

function makeTempDir(): string {
  return mkdtempSync(join(tmpdir(), "nami-dash-test-"));
}

describe("@tereno/nami-dashboard 7-view agent console", () => {
  it("serves all 7 views, bundled avatar, chat, investigate, watch config, settings clamping, and kill switch on 127.0.0.1", async () => {
    const dir = makeTempDir();
    let dash: Awaited<ReturnType<typeof startLocalDashboard>> | null = null;
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const policyGuard = new PolicyGuard(config, ledger);
      const mockFetch: typeof fetch = async (url) => {
        const href = String(url);
        if (href.includes("/api/mcp")) {
          return new Response(
            JSON.stringify({
              jsonrpc: "2.0",
              id: "1",
              result: {
                structuredContent: {
                  invocationId: "inv_ui_free_1",
                  receiptUrl: "https://www.tereno.xyz/api/v1/receipts/inv_ui_free_1",
                  result: {
                    verdict: "allow",
                    cacheStatus: "hit",
                    reasonCodes: ["CONTRACT_VERIFIED"],
                    summary: "Verified executable Base contract.",
                  },
                },
              },
            }),
            { status: 200 },
          );
        }
        if (href.includes("/api/v1/leaderboard")) {
          return new Response(
            JSON.stringify({ totalAgents: 37, returningAgents: 13, returningRatePct: 35.1, topAgents: [] }),
            { status: 200 },
          );
        }
        if (href.includes("/api/v1/bounties")) {
          return new Response(
            JSON.stringify({ bounties: [{ capabilityId: "contract.guard", target: "0x1111111111111111111111111111111111111111", misses: 3 }] }),
            { status: 200 },
          );
        }
        if (href.includes("/api/v1/context-graph/")) {
          return new Response(JSON.stringify({ target: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", records: [] }), { status: 200 });
        }
        return new Response(JSON.stringify({ launches: [], quests: [] }), { status: 200 });
      };

      const bridge = new TerenoBridge({ config, policyGuard, ledger, fetchImpl: mockFetch });
      const baseAdapter = new BaseAdapter(config, bridge);
      const polymarketAdapter = new PolymarketAdapter(config, bridge, mockFetch);
      const kalshiAdapter = new KalshiAdapter(config, bridge, mockFetch, {});
      const questWorker = new QuestWorker(config, bridge, ledger);
      const watcher = new NamiWatchDaemon({ baseAdapter, questWorker, policyGuard });
      const chatSession = new NamiChatSession({
        config,
        policyGuard,
        ledger,
        bridge,
        provider: "none",
      });

      dash = await startLocalDashboard({
        config,
        ledger,
        policyGuard,
        watcher,
        chatSession,
        bridge,
        baseAdapter,
        polymarketAdapter,
        kalshiAdapter,
        questWorker,
        port: 0,
      });
      // Unauthenticated local API requests must be rejected (401), including companion-session
      assert.equal((await fetch(`${dash.url}/api/state`)).status, 401);
      assert.equal((await fetch(`${dash.url}/api/companion-session`)).status, 401);
      assert.equal((await fetch(`${dash.url}/character/%`)).status, 400);

      const authHeaders = { authorization: `Bearer ${dash.localToken}` };
      await acceptNotice(dash.url, dash.localToken);
      assert.match(dash.url, /^http:\/\/127\.0\.0\.1:\d+$/);

      // 1. HTML contains all 7 experiences AND sets HttpOnly SameSite=Strict local session cookie + CSP
      const htmlRes = await fetch(`${dash.url}/console`);
      assert.equal(htmlRes.status, 200);
      assert.equal(htmlRes.headers.get("x-frame-options"), "DENY");
      assert.ok(htmlRes.headers.get("content-security-policy")?.includes("frame-ancestors 'none'"));
      assert.ok(htmlRes.headers.get("set-cookie")?.includes(`nami_local_sid=${dash.localToken}`));
      const html = await htmlRes.text();
      for (const viewId of ["view-home", "view-work", "view-investigate", "view-economy", "view-settings", "chatDrawer", "namiWindow"]) {
        assert.ok(html.includes(viewId), `Missing ${viewId}`);
      }
      for (const mood of ["found", "working", "checking", "risk", "approval", "earned", "sleep"]) {
        assert.ok(html.includes(`data-mood="${mood}"`), `Missing NAMI mood ${mood}`);
      }
      const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(scriptMatch?.[1], "Missing inline dashboard script");
      assert.doesNotThrow(() => new Function(scriptMatch[1]!));
      // Every element the script looks up by id must exist (a missing one broke state rendering in v0.2.x).
      const referenced = new Set([...scriptMatch[1]!.matchAll(/getElementById\('([A-Za-z0-9_-]+)'\)/g)].map((m) => m[1]!));
      const declared = new Set([...html.matchAll(/id=\\?"([A-Za-z0-9_-]+)/g)].map((m) => m[1]!));
      for (const m of scriptMatch[1]!.matchAll(/\.id = '([A-Za-z0-9_-]+)'/g)) declared.add(m[1]!);
      assert.deepEqual([...referenced].filter((id) => !declared.has(id)), []);
      assert.ok(html.includes("Designed to work"), "Missing NAMI work tagline");
      assert.ok(html.includes("https://www.tereno.xyz/docs/nami"), "Missing Tereno NAMI docs link");

      // 2. Bundled avatar & declarative Open Character Format (.nami) assets serve cleanly + block traversal
      const avatarRes = await fetch(`${dash.url}/assets/nami-avatar.png`);
      assert.equal(avatarRes.status, 200);
      assert.equal(avatarRes.headers.get("content-type"), "image/png");

      const charJsonRes = await fetch(`${dash.url}/character/character.json`);
      assert.equal(charJsonRes.status, 200);
      const charJson = (await charJsonRes.json()) as { rigVersion: string; layers: unknown[] };
      assert.equal(charJson.rigVersion, "nami-bust-2d-v1");
      assert.ok(charJson.layers.length >= 6);

      const headTexRes = await fetch(`${dash.url}/character/textures/head.png`);
      assert.equal(headTexRes.status, 200);
      assert.equal(headTexRes.headers.get("content-type"), "image/png");

      const traversalRes = await fetch(`${dash.url}/character/..%2Fpackage.json`);
      assert.equal(traversalRes.status, 400);

      // 2b. Cosmetic command via HTTP /api/chat resolves at $0 without LLM/wallet
      const cosRes = await fetch(`${dash.url}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders },
        body: JSON.stringify({ message: "NAMI, smile" }),
      });
      const cosData = (await cosRes.json()) as { ok: boolean; result: { mode: string; estimatedLlmCostUsd: number } };
      assert.equal(cosData.ok, true);
      assert.equal(cosData.result.mode, "cosmetic");
      assert.equal(cosData.result.estimatedLlmCostUsd, 0);

      // 3. Chat endpoint works (budget + live activity + network work tools)
      const chatRes = await fetch(`${dash.url}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders },
        body: JSON.stringify({ message: "show budget" }),
      });
      const chatData = (await chatRes.json()) as { ok: boolean; result: { actionName?: string } };
      assert.equal(chatData.ok, true);
      assert.equal(chatData.result.actionName, "NAMI_BUDGET_STATUS");

      const liveChatRes = await fetch(`${dash.url}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders },
        body: JSON.stringify({ message: "what is happening" }),
      });
      const liveChatData = (await liveChatRes.json()) as { ok: boolean; result: { actionName?: string; reply: string } };
      assert.equal(liveChatData.ok, true);
      assert.equal(liveChatData.result.actionName, "NAMI_LIVE_STATUS");
      assert.ok(liveChatData.result.reply.includes("NAMI Live Activity"));

      const workChatRes = await fetch(`${dash.url}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders },
        body: JSON.stringify({ message: "suggest work" }),
      });
      const workChatData = (await workChatRes.json()) as { ok: boolean; result: { actionName?: string; reply: string } };
      assert.equal(workChatData.ok, true);
      assert.equal(workChatData.result.actionName, "NAMI_NETWORK_WORK");
      assert.ok(workChatData.result.reply.includes("Tereno Collective Network"));

      // 4. Investigate auto-routes Zero-USDC user to free daily MCP trial
      const invRes = await fetch(`${dash.url}/api/investigate`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders },
        body: JSON.stringify({
          market: "base",
          rail: "auto",
          address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
          baseMode: "contract",
        }),
      });
      const invData = (await invRes.json()) as { ok: boolean; report: { overallVerdict: string } };
      assert.equal(invData.ok, true);
      assert.equal(invData.report.overallVerdict, "allow");

      // 4b. Collective Network (/api/network) & Context Graph (/api/context-graph) endpoints
      const netRes = await fetch(`${dash.url}/api/network`, { headers: authHeaders });
      assert.equal(netRes.status, 200);
      const netData = (await netRes.json()) as {
        ok: boolean;
        leaderboard: { totalAgents: number };
        bounties: unknown[];
        suggestedJob: { kind: string } | null;
      };
      assert.equal(netData.ok, true);
      assert.equal(netData.leaderboard.totalAgents, 37);
      assert.equal(netData.bounties.length, 1);
      assert.equal(netData.suggestedJob?.kind, "bounty");

      const graphRes = await fetch(`${dash.url}/api/context-graph?target=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`, { headers: authHeaders });
      assert.equal(graphRes.status, 200);
      const graphData = (await graphRes.json()) as { ok: boolean; status: number };
      assert.equal(graphData.ok, true);
      assert.equal(graphData.status, 200);

      // 5. Settings rejects values above hard ceilings & SSRF metadata URLs & persists valid ones
      const badSet = await fetch(`${dash.url}/api/settings`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders },
        body: JSON.stringify({ llmProvider: "ollama", baseRpcUrl: "https://mainnet.base.org", maxPriceUsd: 99, dailyIntelBudgetUsd: 1, dailyLlmBudgetUsd: 2 }),
      });
      assert.equal(badSet.status, 400);

      const ssrfSet = await fetch(`${dash.url}/api/settings`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders },
        body: JSON.stringify({ llmProvider: "ollama", baseRpcUrl: "http://169.254.169.254/latest/meta-data", maxPriceUsd: 0.1, dailyIntelBudgetUsd: 1, dailyLlmBudgetUsd: 2 }),
      });
      assert.equal(ssrfSet.status, 400);

      const okSet = await fetch(`${dash.url}/api/settings`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders },
        body: JSON.stringify({ llmProvider: "ollama", baseRpcUrl: "https://mainnet.base.org", maxPriceUsd: 0.1, dailyIntelBudgetUsd: 2, dailyLlmBudgetUsd: 3 }),
      });
      assert.equal(okSet.status, 200);
      assert.equal(existsSync(join(dir, "config.json")), true);

      // 6. Watch pause/resume + Kill switch
      const watchRes = await fetch(`${dash.url}/api/watch/config`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders },
        body: JSON.stringify({ paused: true, intervalMs: 15000 }),
      });
      assert.equal(watchRes.status, 200);
      assert.equal(watcher.getStats().paused, true);

      await fetch(`${dash.url}/api/kill-switch`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders },
        body: JSON.stringify({ active: true, reason: "dash_test" }),
      });
      assert.equal(policyGuard.isKillSwitchActive(), true);

      // 7. Authenticated Companion WebSocket: 0600 token, anti-CSWSH origin block, cosmetic $0 commands & real events
      assert.equal(statSync(dash.companionTokenPath).mode & 0o777, 0o600);
      const token = readFileSync(dash.companionTokenPath, "utf8").trim();
      assert.equal(token.length, 64);

      // Foreign Origin rejected (anti-CSWSH)
      await assert.rejects(
        () =>
          new Promise<void>((resolve, reject) => {
            const evil = new WebSocket(dash!.companionWsUrl, {
              headers: { origin: "https://evil.example", authorization: `Bearer ${token}` },
            });
            evil.once("open", () => {
              evil.close();
              resolve();
            });
            evil.once("error", reject);
          }),
      );

      // Bad bearer token rejected
      await assert.rejects(
        () =>
          new Promise<void>((resolve, reject) => {
            const bad = new WebSocket(dash!.companionWsUrl, {
              headers: { authorization: "Bearer deadbeef" },
            });
            bad.once("open", () => {
              bad.close();
              resolve();
            });
            bad.once("error", reject);
          }),
      );

      // Valid native client connects, receives hello, runs cosmetic "NAMI, wave" at $0, then real "show budget"
      const queue: CompanionEvent[] = [];
      const waiters: Array<(ev: CompanionEvent) => void> = [];
      const ws = new WebSocket(dash.companionWsUrl, { headers: { authorization: `Bearer ${token}` } });
      ws.on("message", (data) => {
        const ev = JSON.parse(data.toString("utf8")) as CompanionEvent;
        const waiter = waiters.shift();
        if (waiter) waiter(ev);
        else queue.push(ev);
      });
      await new Promise<void>((resolve, reject) => {
        ws.once("open", () => resolve());
        ws.once("error", reject);
      });

      const nextEvent = () =>
        queue.length > 0
          ? Promise.resolve(queue.shift()!)
          : new Promise<CompanionEvent>((resolve, reject) => {
              const timer = setTimeout(() => reject(new Error("Timed out waiting for CompanionEvent")), 3000);
              waiters.push((ev) => {
                clearTimeout(timer);
                resolve(ev);
              });
            });

      const hello = await nextEvent();
      assert.equal(hello.type, "hello");
      assert.equal(hello.killSwitchActive, true);

      // Cosmetic command runs at $0 without calling LLM or touching wallet
      assert.equal(parseCosmeticCommand("NAMI, change your outfit")?.outfitAction, "cycle");
      ws.send(JSON.stringify({ type: "chat", message: "NAMI, wave" }));
      const waveEv = await nextEvent();
      assert.equal(waveEv.type, "cosmetic");
      assert.equal(waveEv.gesture, "wave");
      assert.equal(waveEv.costUsd, 0);

      // Real chat command triggers thinking -> speaking with real EconomicLedger reply
      ws.send(JSON.stringify({ type: "chat", message: "show budget" }));
      const thinkEv = await nextEvent();
      assert.equal(thinkEv.state, "thinking");
      const replyEv = await nextEvent();
      assert.equal(replyEv.type, "chat_reply");
      assert.ok(replyEv.text?.includes("NAMI Economic Ledger"));

      ws.close();
      await new Promise<void>((resolve) => ws.once("close", () => resolve()));
    } finally {
      if (dash) await dash.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("parks paid checks and practice orders behind owner approval, fills once, and exposes Launch Hunt", async () => {
    const dir = makeTempDir();
    let dash: Awaited<ReturnType<typeof startLocalDashboard>> | null = null;
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const policyGuard = new PolicyGuard(config, ledger);
      const pool = "0x83f3aca29bc79b048b99c56013475570acc97ccf";
      const mockFetch: typeof fetch = async (url) => {
        const href = String(url);
        if (href.includes("geckoterminal.com") && href.includes("trending_pools")) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: `base_${pool}`,
                  attributes: {
                    name: "ELSA / USDC 0.01%",
                    address: pool,
                    base_token_price_usd: "0.10",
                    price_change_percentage: { h24: "17.7" },
                    volume_usd: { h24: "4719376" },
                    reserve_in_usd: "636033",
                  },
                  relationships: { base_token: { data: { id: "base_0x29cc30f9d113b356ce408667aa6433589cecbdca" } } },
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (href.includes("/api/v1/hunt")) {
          return new Response(
            JSON.stringify({ rules: { trapPoints: [100, 50, 25] }, thisWeek: { week: "2026-11-23", end: "2026-11-30T00:00:00.000Z", settled: false, poolUsd: 2, board: [] } }),
            { status: 200 },
          );
        }
        if (href.includes("/api/v1/claims")) return new Response(JSON.stringify({ claims: [], open: { priceUsd: 0.25 } }), { status: 200 });
        if (href.includes("/api/v1/opportunities")) return new Response(JSON.stringify({ opportunities: [{ requestedCapability: "token.tax.guard", unknownCapabilityRequests: 4 }] }), { status: 200 });
        if (href.includes("gamma-api") || href.includes("kalshi")) return new Response("blocked", { status: 503 });
        return new Response(
          JSON.stringify({
            launches: [],
            quests: [
              { questId: "q-base-1", type: "contract_investigation", title: "Base check", target: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" },
              { questId: "q-pred-1", type: "prediction_audit", title: "Prediction check", target: "KXFED-26DEC" },
            ],
          }),
          { status: 200 },
        );
      };
      const bridge = new TerenoBridge({ config, policyGuard, ledger, fetchImpl: mockFetch });
      const baseAdapter = new BaseAdapter(config, bridge);
      const questWorker = new QuestWorker(config, bridge, ledger);
      dash = await startLocalDashboard({
        config,
        ledger,
        policyGuard,
        bridge,
        baseAdapter,
        questWorker,
        marketData: new MarketDataClient(mockFetch),
        port: 0,
      });

      const auth = { authorization: `Bearer ${dash.localToken}` };
      // Nothing that checks, trades or signs runs before the owner accepts the notice.
      const early = await fetch(`${dash.url}/api/paper/order`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({ venue: "base", marketId: pool, title: "x", side: "long", sizeUsd: 5, price: 0.1 }),
      });
      assert.equal(early.status, 428);
      const partial = await fetch(`${dash.url}/api/consent`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({ version: NAMI_NOTICE_VERSION, acks: ["not_advice"] }),
      });
      assert.equal(partial.status, 400, "every notice item must be accepted");
      await acceptNotice(dash.url, dash.localToken);
      assert.equal(statSync(join(dir, "consent.json")).mode & 0o777, 0o600);

      // Paid USDC check never runs without the owner: it becomes a pending approval.
      const paid = await fetch(`${dash.url}/api/investigate`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({ market: "base", rail: "paid", address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", baseMode: "contract" }),
      });
      assert.equal(paid.status, 202);
      const paidData = (await paid.json()) as { pending: boolean; approval: { id: string; kind: string; amountUsd: number } };
      assert.equal(paidData.pending, true);
      assert.equal(paidData.approval.kind, "paid_check");
      assert.ok(paidData.approval.amountUsd > 0);
      const reject = await fetch(`${dash.url}/api/approvals/${paidData.approval.id}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({ decision: "reject" }),
      });
      assert.equal(reject.status, 200);
      assert.equal(ledger.allEntries().length, 0, "rejected paid check must not spend");

      // Live market list survives an unreachable venue.
      const marketsRes = await fetch(`${dash.url}/api/markets?venue=all`, { headers: auth });
      const markets = (await marketsRes.json()) as { rows: Array<{ venue: string; id: string; price: number }>; errors: Record<string, string> };
      assert.equal(markets.rows.length, 1);
      assert.equal(markets.rows[0]!.venue, "base");
      assert.equal(Object.keys(markets.errors).length, 0, "prediction venues are not even queried when disabled");

      // Prediction markets are off by default: server refuses them everywhere.
      const pmList = (await (await fetch(`${dash.url}/api/markets?venue=polymarket`, { headers: auth })).json()) as { rows: Array<{ venue: string }> };
      assert.ok(pmList.rows.every((r) => r.venue === "base"));
      const pmCheck = await fetch(`${dash.url}/api/investigate`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({ market: "kalshi", question: "Fed cut?", ticker: "KXFED-26DEC" }),
      });
      assert.equal(pmCheck.status, 403);
      const pmOrder = await fetch(`${dash.url}/api/paper/order`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({ venue: "polymarket", marketId: "1", title: "x", side: "yes", sizeUsd: 5, price: 0.5 }),
      });
      assert.equal(pmOrder.status, 403);
      const pmHist = await fetch(`${dash.url}/api/markets/history?venue=kalshi&ticker=KX&seriesTicker=KX`, { headers: auth });
      assert.equal(pmHist.status, 403);
      const questsData = (await (await fetch(`${dash.url}/api/quests`, { headers: auth })).json()) as { quests: Array<{ type: string }> };
      assert.ok(questsData.quests.every((q) => !q.type.startsWith("prediction")), "/api/quests must filter prediction quests");
      const stateData = (await (await fetch(`${dash.url}/api/state`, { headers: auth })).json()) as { recommendations: Array<{ title: string; detail: string }> };
      assert.equal(/kalshi|polymarket|\bbets\b/i.test(JSON.stringify(stateData.recommendations)), false);

      // R-O3: an order on a market Tereno blocked is refused before any approval exists.
      const blockedOrder = await fetch(`${dash.url}/api/paper/order`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({ venue: "base", marketId: pool, title: "ELSA / USDC", side: "long", sizeUsd: 5, price: 0.1, checkVerdict: "block" }),
      });
      assert.equal(blockedOrder.status, 409);

      // Practice order → approval → fill exactly once.
      const order = await fetch(`${dash.url}/api/paper/order`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({ venue: "base", marketId: pool, title: "ELSA / USDC", side: "long", sizeUsd: 50, price: 0.1 }),
      });
      assert.equal(order.status, 202);
      const orderData = (await order.json()) as { approval: { id: string } };
      const pending = (await (await fetch(`${dash.url}/api/approvals`, { headers: auth })).json()) as { pending: Array<{ id: string }> };
      assert.equal(pending.pending.length, 1);
      const approve = await fetch(`${dash.url}/api/approvals/${orderData.approval.id}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({ decision: "approve" }),
      });
      assert.equal(approve.status, 200);
      const again = await fetch(`${dash.url}/api/approvals/${orderData.approval.id}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({ decision: "approve" }),
      });
      assert.equal(again.status, 409, "an approval can only be used once");
      const book = (await (await fetch(`${dash.url}/api/paper`, { headers: auth })).json()) as { cashUsd: number; positions: Array<{ id: string; qty: number }> };
      assert.equal(book.positions.length, 1);
      assert.equal(book.cashUsd, 950);
      assert.ok(Math.abs(book.positions[0]!.qty - 500) < 1e-6);
      const close = await fetch(`${dash.url}/api/paper/close`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({ positionId: book.positions[0]!.id }),
      });
      assert.equal(close.status, 200);

      // Tereno shared-work feeds reach the Work view.
      const net = (await (await fetch(`${dash.url}/api/network`, { headers: auth })).json()) as { hunt: { thisWeek: { poolUsd: number } }; opportunities: unknown[] };
      assert.equal(net.hunt.thisWeek.poolUsd, 2);
      assert.equal(net.opportunities.length, 1);

      // Brand assets are served from a fixed allowlist only.
      assert.equal((await fetch(`${dash.url}/assets/brand/tereno-lockup-light.png`)).status, 200);
      assert.equal((await fetch(`${dash.url}/assets/brand/..%2Fnami-avatar.png`)).status, 404);
    } finally {
      if (dash) await dash.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("saves owner keys locally (0600, masked), hot-swaps the brain, creates a work wallet, and blocks cross-site calls", async () => {
    const dir = makeTempDir();
    let dash: Awaited<ReturnType<typeof startLocalDashboard>> | null = null;
    const SECRET = "sk-ant-test-0123456789abcdefWXYZ";
    try {
      const runtimeEnv: Record<string, string | undefined> = { NAMI_HOME: dir };
      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const policyGuard = new PolicyGuard(config, ledger);
      const providerFetch: typeof fetch = async (url, init) => {
        const href = String(url);
        const headers = new Headers(init?.headers);
        if (href.startsWith("https://api.anthropic.com/")) {
          return new Response("{}", { status: headers.get("x-api-key") === SECRET ? 200 : 401 });
        }
        if (href.startsWith("https://api.openai.com/")) return new Response("{}", { status: 401 });
        return new Response(JSON.stringify({ launches: [], quests: [] }), { status: 200 });
      };
      const bridge = new TerenoBridge({ config, policyGuard, ledger, fetchImpl: providerFetch });
      const chatSession = new NamiChatSession({ config, policyGuard, ledger, bridge, env: runtimeEnv });
      dash = await startLocalDashboard({ config, ledger, policyGuard, bridge, chatSession, runtimeEnv, fetchImpl: providerFetch, port: 0 });
      const auth = { authorization: `Bearer ${dash.localToken}` };
      const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
        fetch(`${dash!.url}${path}`, { method: "POST", headers: { "content-type": "application/json", ...auth, ...headers }, body: JSON.stringify(body) });

      assert.equal(chatSession.getActiveProvider().provider, "none");

      // A key the provider rejects is never written.
      const bad = await post("/api/keys", { kind: "openai", value: "sk-wrong-000000000000" });
      assert.equal(bad.status, 422);
      assert.equal(existsSync(join(dir, ".env")) && readFileSync(join(dir, ".env"), "utf8").includes("OPENAI_API_KEY"), false);

      // .env injection attempts are refused.
      const inj = await post("/api/keys", { kind: "anthropic", value: "sk-ant-x\nNAMI_EXECUTION_ENABLED=true" });
      assert.equal(inj.status, 400);

      // A valid key is saved 0600, applied immediately, and only its last 4 chars ever come back.
      const ok = await post("/api/keys", { kind: "anthropic", value: SECRET });
      assert.equal(ok.status, 200);
      const okText = await ok.text();
      assert.equal(okText.includes(SECRET), false);
      assert.ok(okText.includes("WXYZ"));
      assert.equal(statSync(join(dir, ".env")).mode & 0o777, 0o600);
      assert.ok(readFileSync(join(dir, ".env"), "utf8").includes(`ANTHROPIC_API_KEY=${SECRET}`));
      assert.equal(chatSession.getActiveProvider().provider, "anthropic");
      const stateText = await (await fetch(`${dash.url}/api/state`, { headers: auth })).text();
      assert.equal(stateText.includes(SECRET), false, "state must never contain a secret");

      // Removing the key falls back to no LLM.
      const rm = await post("/api/keys/remove", { kind: "anthropic" });
      assert.equal(rm.status, 200);
      assert.equal(chatSession.getActiveProvider().provider, "none");
      assert.equal(readFileSync(join(dir, ".env"), "utf8").includes("ANTHROPIC_API_KEY"), false);

      // Cross-site and DNS-rebinding requests are refused before any handler runs.
      const evil = await post("/api/kill-switch", { active: true }, { origin: "https://evil.example" });
      assert.equal(evil.status, 403);
      const crossSite = await post("/api/keys", { kind: "anthropic", value: SECRET }, { "sec-fetch-site": "cross-site" });
      assert.equal(crossSite.status, 403);
      assert.equal(policyGuard.isKillSwitchActive(), false);

      // Work wallet: created and unlocked from the UI, wrong password refused.
      const weak = await post("/api/wallet/create", { passphrase: "short" });
      assert.equal(weak.status, 400);
      const created = await post("/api/wallet/create", { passphrase: "correct horse battery" });
      assert.equal(created.status, 200);
      const createdData = (await created.json()) as { wallet: { exists: boolean; unlocked: boolean; address: string } };
      assert.equal(createdData.wallet.unlocked, true);
      assert.match(createdData.wallet.address, /^0x[0-9a-fA-F]{40}$/);
      assert.equal(statSync(join(dir, "intel.keystore.json")).mode & 0o777, 0o600);
      const wrong = await post("/api/wallet/unlock", { passphrase: "not the password" });
      assert.equal(wrong.status, 400);
      const again = await post("/api/wallet/create", { passphrase: "another long password" });
      assert.equal(again.status, 400, "never overwrite an existing wallet");
      // Chat base checks require owner notice first (HTTP 428) and park paid checks behind approval.
      const chatNoNotice = await post("/api/chat", { message: "check 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" });
      assert.equal(chatNoNotice.status, 428);
      const chatNoNoticeData = (await chatNoNotice.json()) as { consentRequired?: boolean };
      assert.equal(chatNoNoticeData.consentRequired, true);

      await acceptNotice(dash.url, dash.localToken);
      const chatPaid = await post("/api/chat", { message: "check 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" });
      assert.equal(chatPaid.status, 200);
      const chatPaidData = (await chatPaid.json()) as { result: { reply: string } };
      assert.match(chatPaidData.result.reply, /APPROVAL REQUIRED/);
      const chatApprovals = (await (await fetch(`${dash.url}/api/approvals`, { headers: auth })).json()) as { pending: Array<{ kind: string }> };
      assert.equal(chatApprovals.pending.length, 1);
      assert.equal(chatApprovals.pending[0]!.kind, "paid_check");
      assert.equal(ledger.allEntries().length, 0, "chat paid check must wait for explicit approval");
    } finally {
      if (dash) await dash.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("serves the Godot companion export (Full motion) only from its fixed file list, framed by the console alone", async () => {
    const dir = makeTempDir();
    const web = join(dir, "companion-web");
    mkdirSync(web);
    writeFileSync(join(web, "index.html"), "<!DOCTYPE html><title>NAMI</title>");
    writeFileSync(join(web, "index.wasm"), Buffer.from([0x00, 0x61, 0x73, 0x6d]));
    writeFileSync(join(web, "secret.txt"), "not part of the export");
    symlinkSync(join(dir, "companion-web", "secret.txt"), join(web, "index.pck"));
    let dash: Awaited<ReturnType<typeof startLocalDashboard>> | null = null;
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const policyGuard = new PolicyGuard(config, ledger);
      dash = await startLocalDashboard({ config, ledger, policyGuard, port: 0, companionWebDir: web });

      const page = await fetch(`${dash.url}/companion-web/index.html`);
      assert.equal(page.status, 200);
      assert.match(page.headers.get("content-security-policy") ?? "", /'wasm-unsafe-eval'/);
      assert.doesNotMatch(page.headers.get("content-security-policy") ?? "", /'unsafe-eval'/);
      assert.match(page.headers.get("content-security-policy") ?? "", /frame-ancestors 'self'/);
      assert.equal(page.headers.get("x-frame-options"), "SAMEORIGIN");

      const wasm = await fetch(`${dash.url}/companion-web/index.wasm`);
      assert.equal(wasm.status, 200);
      assert.equal(wasm.headers.get("content-type"), "application/wasm");
      assert.equal(wasm.headers.get("x-frame-options"), "DENY");
      const etag = wasm.headers.get("etag");
      assert.ok(etag);
      assert.equal((await fetch(`${dash.url}/companion-web/index.wasm`, { headers: { "if-none-match": etag! } })).status, 304);

      // Anything outside the export's file list, and symlinks, are never served.
      assert.equal((await fetch(`${dash.url}/companion-web/secret.txt`)).status, 404);
      assert.equal((await fetch(`${dash.url}/companion-web/index.pck`)).status, 404);
      assert.equal((await fetch(`${dash.url}/companion-web/%2e%2e%2fcompanion-web%2fsecret.txt`)).status, 404);
      assert.equal((await fetch(`${dash.url}/companion-web/index.js`)).status, 404);

      // XP and levels ride along with the state, and on their own route.
      const auth = { authorization: `Bearer ${dash.localToken}` };
      const prog = (await (await fetch(`${dash.url}/api/progress`, { headers: auth })).json()) as { ok: boolean; progress: { level: number; xp: number; classes: unknown[] } };
      assert.equal(prog.ok, true);
      assert.equal(prog.progress.level >= 1, true);
      assert.equal(prog.progress.classes.length, 3);
      assert.equal((await fetch(`${dash.url}/api/progress`)).status, 401);

      // Trust: with no identity it says so, never a made-up number; the route needs the token.
      const tr = (await (await fetch(`${dash.url}/api/trust`, { headers: auth })).json()) as { ok: boolean; trust: { status: string; score: number; max: number } };
      assert.equal(tr.ok, true);
      assert.equal(tr.trust.max, 1000);
      assert.equal(tr.trust.score, 0);
      assert.ok(["no_identity", "no_validator", "unrated", "unreadable"].includes(tr.trust.status));
      assert.equal((await fetch(`${dash.url}/api/trust`)).status, 401);

      // Shop: closed without Tereno; buying is refused before any payment, and the route needs the token.
      const shop = (await (await fetch(`${dash.url}/api/shop`, { headers: auth })).json()) as { ok: boolean; shop: { enabled: boolean }; wardrobe: { items: Array<{ id: string; source: string; unlocked: boolean }> } };
      assert.equal(shop.ok, true);
      assert.equal(shop.wardrobe.items.find((i) => i.id === "pet-kit")?.source, "shop");
      assert.equal(shop.wardrobe.items.find((i) => i.id === "pet-kit")?.unlocked, false);
      const buy = await fetch(`${dash.url}/api/shop/buy`, { method: "POST", headers: { "content-type": "application/json", ...auth }, body: JSON.stringify({ itemId: "pet-kit", priceUsd: 2.99 }) });
      assert.ok([409, 503].includes(buy.status));
      assert.equal((await fetch(`${dash.url}/api/shop/buy`, { method: "POST", headers: { "content-type": "application/json", ...auth }, body: JSON.stringify({ itemId: "ears-cat" }) })).status, 404, "earned looks are not for sale");
      assert.equal((await fetch(`${dash.url}/api/shop/buy`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status, 401);

      // Wardrobe: the starter pin is earned and worn; locked looks cannot be put on.
      const wd = (await (await fetch(`${dash.url}/api/wardrobe`, { headers: auth })).json()) as { wardrobe: { equipped: Record<string, string> } };
      assert.equal(wd.wardrobe.equipped.chest, "pin-tereno");
      const equip = (body: unknown) => fetch(`${dash!.url}/api/wardrobe/equip`, { method: "POST", headers: { "content-type": "application/json", ...auth }, body: JSON.stringify(body) });
      assert.equal((await equip({ slot: "head", itemId: "ears-cat" })).status, 409);
      assert.equal((await equip({ slot: "chest", itemId: null })).status, 200);
      assert.equal((await equip({ slot: "chest" })).status, 400);
      const unauth = await fetch(`${dash.url}/api/wardrobe/equip`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slot: "chest", itemId: "pin-tereno" }) });
      assert.equal(unauth.status, 401);

      // The console page itself stays unframeable and offers the motion levels.
      const html = await (await fetch(`${dash.url}/console`)).text();
      for (const id of ["motionSel", "motionPill", "view-profile", "namiXp", "namiLevel", "view-wardrobe", "wardrobeGrid"]) assert.ok(html.includes(`id="${id}"`), `Missing ${id}`);
      assert.ok(html.includes("/companion-web/index.html"));
    } finally {
      if (dash) await dash.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("supports opt-in session autonomy for $0 quests and micro-checks while staying fail-closed by default", async () => {
    const dir = makeTempDir();
    let dash: Awaited<ReturnType<typeof startLocalDashboard>> | null = null;
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir, TERENO_PREPAID_TOKEN: "trno_live_test_autonomy" });
      const ledger = new EconomicLedger(config.ledgerPath);
      const policyGuard = new PolicyGuard(config, ledger);
      const mockFetch: typeof fetch = async (url) => {
        const href = String(url);
        if (href.includes("/api/v1/quests") && !href.includes("/claim") && !href.includes("/submit")) {
          return new Response(
            JSON.stringify({
              quests: [
                {
                  questId: "q_session_1",
                  type: "contract_investigation",
                  status: "OPEN",
                  target: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
                  title: "Verify Base USDC",
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (href.includes("/claim")) return new Response(JSON.stringify({ ok: true }), { status: 200 });
        if (href.includes("/submit")) {
          return new Response(JSON.stringify({ ok: true, reward: { creditAwardedUsd: 0.005 } }), { status: 200 });
        }
        if (href.includes("/api/v1/capabilities/contract.guard")) {
          return new Response(
            JSON.stringify({
              invocationId: "inv_auto_1",
              receiptUrl: "https://www.tereno.xyz/api/v1/receipts/inv_auto_1",
              pricing: { chargedUsd: 0.01 },
              result: {
                verdict: "allow",
                cacheStatus: "hit",
                reasonCodes: ["CONTRACT_VERIFIED"],
                summary: "Shared contract hit.",
              },
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ launches: [], quests: [] }), { status: 200 });
      };
      const fakeInspector = async () => ({
        address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const,
        computedAtBlock: 123456,
        isContract: true,
        bytecodeBytes: 100,
        bytecodeHash: "0xabc" as const,
        eip1967Implementation: null,
        paused: false,
        detectedRiskSelectors: [],
        verdict: "allow" as const,
      });
      const bridge = new TerenoBridge({
        config,
        policyGuard,
        ledger,
        prepaidToken: "trno_live_test_autonomy",
        fetchImpl: mockFetch,
      });
      const baseAdapter = new BaseAdapter(config, bridge);
      const questWorker = new QuestWorker(config, bridge, ledger, fakeInspector);
      const watcher = new NamiWatchDaemon({ baseAdapter, questWorker, policyGuard });
      const chatSession = new NamiChatSession({ config, policyGuard, ledger, bridge, provider: "none" });
      dash = await startLocalDashboard({
        config,
        ledger,
        policyGuard,
        watcher,
        chatSession,
        bridge,
        baseAdapter,
        questWorker,
        port: 0,
      });
      const auth = { authorization: `Bearer ${dash.localToken}` };
      const post = (path: string, body: unknown) =>
        fetch(`${dash!.url}${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", ...auth },
          body: JSON.stringify(body),
        });

      // 1. Defaults are fail-closed and enabling autonomy before notice acceptance is blocked (428).
      const initState = (await (await fetch(`${dash.url}/api/state`, { headers: auth })).json()) as {
        autonomy: { autoSolveQuests: boolean; autoApproveChecksUpToUsd: number };
      };
      assert.equal(initState.autonomy.autoSolveQuests, false);
      assert.equal(initState.autonomy.autoApproveChecksUpToUsd, 0);

      assert.equal((await post("/api/autonomy", { autoSolveQuests: true })).status, 428);
      assert.equal((await post("/api/watch/config", { autoSolveQuests: true })).status, 428);

      await acceptNotice(dash.url, dash.localToken);

      // Create & unlock a work wallet so signed quest submission can execute.
      const wRes = await post("/api/wallet/create", { passphrase: "correct horse battery" });
      assert.equal(wRes.status, 200);

      // 2. Rejects auto-approve micro-check limit above hard ceiling ($0.05).
      assert.equal((await post("/api/autonomy", { autoApproveChecksUpToUsd: 0.2 })).status, 400);

      // 3. Enable session autonomy: $0 quests + micro-checks up to $0.03.
      const enabled = await post("/api/autonomy", { autoSolveQuests: true, autoApproveChecksUpToUsd: 0.03 });
      assert.equal(enabled.status, 200);
      assert.equal(watcher.getStats().autoSolveQuests, true);

      // 4. Quest submit runs immediately (200, autoApproved) without parking in Needs you.
      const qRes = await post("/api/quests/solve", { dryRun: false });
      assert.equal(qRes.status, 200);
      const qData = (await qRes.json()) as { ok: boolean; autoApproved?: boolean; result: { questId: string; creditEarnedUsd: number } };
      assert.equal(qData.ok, true);
      assert.equal(qData.autoApproved, true);
      assert.equal(qData.result.questId, "q_session_1");
      assert.equal(qData.result.creditEarnedUsd, 0.005);

      // 5. Contract check (ceiling $0.03 <= $0.03) runs immediately in /api/investigate and /api/chat.
      const invContract = await post("/api/investigate", {
        market: "base",
        rail: "paid",
        address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        baseMode: "contract",
      });
      assert.equal(invContract.status, 200);
      const invContractData = (await invContract.json()) as { ok: boolean; autoApproved?: boolean; report: { overallVerdict: string } };
      assert.equal(invContractData.autoApproved, true);
      assert.equal(invContractData.report.overallVerdict, "allow");

      const chatContract = await post("/api/chat", { message: "check 0x4200000000000000000000000000000000000006" });
      assert.equal(chatContract.status, 200);
      const chatContractData = (await chatContract.json()) as { result: { reply: string } };
      assert.equal(chatContractData.result.reply.includes("APPROVAL REQUIRED"), false);
      assert.match(chatContractData.result.reply, /Verdict: ALLOW/);

      // 6. Launch check (ceiling $0.07 > $0.03) and practice orders STILL require explicit approval (202).
      const invLaunch = await post("/api/investigate", {
        market: "base",
        rail: "paid",
        address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        baseMode: "launch",
      });
      assert.equal(invLaunch.status, 202);

      const paper = await post("/api/paper/order", {
        venue: "base",
        marketId: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        title: "USDC",
        side: "long",
        sizeUsd: 10,
        price: 1,
      });
      assert.equal(paper.status, 202);

      // 7. Kill switch immediately stops autonomous quest submission too.
      await post("/api/kill-switch", { active: true, reason: "autonomy_halt_test" });
      const haltedQuest = await post("/api/quests/solve", { dryRun: false });
      assert.equal(haltedQuest.status, 422);
    } finally {
      if (dash) await dash.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
