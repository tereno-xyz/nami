import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { WebSocket } from "ws";
import { NamiChatSession } from "@tereno-xyz/nami-core";
import { EconomicLedger, loadEconomicConfig, PolicyGuard } from "@tereno-xyz/nami-economics";
import { BaseAdapter, KalshiAdapter, NamiWatchDaemon, PolymarketAdapter, QuestWorker } from "@tereno-xyz/nami-markets";
import { TerenoBridge } from "@tereno-xyz/nami-tereno-bridge";
import { parseCosmeticCommand, startLocalDashboard, type CompanionEvent } from "../src/index.js";

function makeTempDir(): string {
  return mkdtempSync(join(tmpdir(), "nami-dash-test-"));
}

describe("@tereno-xyz/nami-dashboard 7-view agent console", () => {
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
      assert.match(dash.url, /^http:\/\/127\.0\.0\.1:\d+$/);

      // 1. HTML contains all 7 experiences AND inline JS compiles with zero syntax errors
      const htmlRes = await fetch(dash.url);
      assert.equal(htmlRes.status, 200);
      assert.equal(htmlRes.headers.get("x-frame-options"), "DENY");
      const html = await htmlRes.text();
      for (const viewId of ["view-home", "view-chat", "view-investigate", "view-watch", "view-work", "view-economy", "view-settings"]) {
        assert.ok(html.includes(viewId), `Missing ${viewId}`);
      }
      const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(scriptMatch?.[1], "Missing inline dashboard script");
      assert.doesNotThrow(() => new Function(scriptMatch[1]!));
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
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: "NAMI, smile" }),
      });
      const cosData = (await cosRes.json()) as { ok: boolean; result: { mode: string; estimatedLlmCostUsd: number } };
      assert.equal(cosData.ok, true);
      assert.equal(cosData.result.mode, "cosmetic");
      assert.equal(cosData.result.estimatedLlmCostUsd, 0);

      // 3. Chat endpoint works (budget + live activity + network work tools)
      const chatRes = await fetch(`${dash.url}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: "show budget" }),
      });
      const chatData = (await chatRes.json()) as { ok: boolean; result: { actionName?: string } };
      assert.equal(chatData.ok, true);
      assert.equal(chatData.result.actionName, "NAMI_BUDGET_STATUS");

      const liveChatRes = await fetch(`${dash.url}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: "what is happening" }),
      });
      const liveChatData = (await liveChatRes.json()) as { ok: boolean; result: { actionName?: string; reply: string } };
      assert.equal(liveChatData.ok, true);
      assert.equal(liveChatData.result.actionName, "NAMI_LIVE_STATUS");
      assert.ok(liveChatData.result.reply.includes("NAMI Live Activity"));

      const workChatRes = await fetch(`${dash.url}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: "suggest work" }),
      });
      const workChatData = (await workChatRes.json()) as { ok: boolean; result: { actionName?: string; reply: string } };
      assert.equal(workChatData.ok, true);
      assert.equal(workChatData.result.actionName, "NAMI_NETWORK_WORK");
      assert.ok(workChatData.result.reply.includes("Tereno Collective Network"));

      // 4. Investigate auto-routes Zero-USDC user to free daily MCP trial
      const invRes = await fetch(`${dash.url}/api/investigate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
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
      const netRes = await fetch(`${dash.url}/api/network`);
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

      const graphRes = await fetch(`${dash.url}/api/context-graph?target=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`);
      assert.equal(graphRes.status, 200);
      const graphData = (await graphRes.json()) as { ok: boolean; status: number };
      assert.equal(graphData.ok, true);
      assert.equal(graphData.status, 200);

      // 5. Settings rejects values above hard ceilings & persists valid ones
      const badSet = await fetch(`${dash.url}/api/settings`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ llmProvider: "ollama", baseRpcUrl: "https://mainnet.base.org", maxPriceUsd: 99, dailyIntelBudgetUsd: 1, dailyLlmBudgetUsd: 2 }),
      });
      assert.equal(badSet.status, 400);

      const okSet = await fetch(`${dash.url}/api/settings`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ llmProvider: "ollama", baseRpcUrl: "https://mainnet.base.org", maxPriceUsd: 0.1, dailyIntelBudgetUsd: 2, dailyLlmBudgetUsd: 3 }),
      });
      assert.equal(okSet.status, 200);
      assert.equal(existsSync(join(dir, "config.json")), true);

      // 6. Watch pause/resume + Kill switch
      const watchRes = await fetch(`${dash.url}/api/watch/config`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ paused: true, intervalMs: 15000 }),
      });
      assert.equal(watchRes.status, 200);
      assert.equal(watcher.getStats().paused, true);

      await fetch(`${dash.url}/api/kill-switch`, {
        method: "POST",
        headers: { "content-type": "application/json" },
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
});
