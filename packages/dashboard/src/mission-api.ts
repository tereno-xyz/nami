import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import type { EconomicConfig, EconomicLedger, PolicyGuard } from "@tereno/nami-economics";
import { BASE_USDC_ADDRESS, BaseRouter, fetchPoolQuotes, gate, parseRadar, type MarketAuditReport, type MarketDataClient, type MarketRow } from "@tereno/nami-markets";
import type { TerenoBridge } from "@tereno/nami-tereno-bridge";
import { limitsFor, Mission, RULES, type MissionEvent, type MissionLimits } from "./mission.js";
import { baseChainReader, RealTrades, type ChainReader, type RealTradeDeps } from "./real-trade.js";

const TICK_MS = 60_000;
const RADAR_TTL_MS = 5 * 60_000;
export const REAL_MONEY_ACK = "I can lose all of this money";

type Rail = "free_trial" | "paid";
export interface MissionApiDeps {
  homeDir: string;
  config: EconomicConfig;
  ledger: EconomicLedger;
  policyGuard: PolicyGuard;
  bridge?: TerenoBridge;
  marketData: MarketDataClient;
  predictions: boolean;
  /** Operator switch: NAMI_MAINNET_ENABLED=false removes real money from this install. */
  realEnabled: boolean;
  limits?: MissionLimits;
  consentAccepted(): boolean;
  /** Runs one Tereno check. Null when it could not run on this rail. */
  check(input: { market: "base"; address: string } | { market: "polymarket"; question: string; marketUrl?: string }, rail: Rail): Promise<{ report: MarketAuditReport | null; error?: string }>;
  checkPriceUsd(kind: "launch" | "prediction"): number;
  canPayChecks(): boolean;
  onEvent?(e: MissionEvent): void;
  fetchImpl: typeof fetch;
  chain?: ChainReader;
  router?: RealTradeDeps["router"];
  send(res: ServerResponse, status: number, body: unknown): void;
  readBody(req: IncomingMessage): Promise<Record<string, unknown>>;
}

interface PredictionCard {
  id: string;
  title: string;
  url?: string;
  yesPrice: number;
  verdict: "unchecked" | "allow" | "review" | "block";
  reasons: string[];
}

export function createMissionApi(d: MissionApiDeps) {
  const chain = d.chain ?? baseChainReader(d.config.baseRpcUrl);
  const router = d.router ?? new BaseRouter(d.config.baseRpcUrl, d.fetchImpl);
  const decimals = new Map<string, number>();
  let radar: { at: number; value: ReturnType<typeof parseRadar> } | null = null;
  const mission = new Mission(
    join(d.homeDir, "mission.json"),
    {
      radar: async () => {
        if (!radar || Date.now() - radar.at > RADAR_TTL_MS) {
          if (!d.bridge) throw new Error("Tereno is not connected.");
          radar = { at: Date.now(), value: parseRadar(await d.bridge.fetchLaunches(100)) };
        }
        return radar.value;
      },
      quotes: (a) => fetchPoolQuotes(a, d.fetchImpl),
      onchain: {
        quote: (side, token, amountIn) => router.quote(side, token, amountIn),
        exitUsd: async (address, qty) => {
          const dec = decimals.get(address) ?? (await chain.decimals(address as `0x${string}`));
          decimals.set(address, dec);
          const units = BigInt(Math.floor(qty * 10 ** Math.min(dec, 6))) * 10n ** BigInt(Math.max(0, dec - 6));
          return units > 0n ? Number((await router.quote("sell", address, units))?.expectedOut ?? 0n) / 1e6 : 0;
        },
      },
      predictionPrice: async (id) => (await d.marketData.findMarket("polymarket", id))?.price ?? null,
      mayTrade: () => d.consentAccepted() && !d.policyGuard.isKillSwitchActive(),
      onEvent: d.onEvent,
    },
    d.limits ?? limitsFor(10),
  );
  const real = new RealTrades({
    config: d.config,
    ledger: d.ledger,
    file: join(d.homeDir, "real-pending.json"),
    chain,
    router,
    quote: (i) => {
      if (!d.bridge) throw new Error("Tereno is not connected.");
      return d.bridge.quoteSwap(i);
    },
  });
  const realEnabled = d.realEnabled && d.config.network === "eip155:8453";

  const skipped = new Set<string>();
  const checks = new Map<string, { verdict: PredictionCard["verdict"]; reasons: string[] }>();
  let markets: { at: number; rows: MarketRow[]; down: boolean } = { at: 0, rows: [], down: false };
  let reading: Promise<void> | null = null;
  /** Never makes the page wait: Polymarket is unreachable from some networks and countries. */
  function refreshMarkets(): void {
    if (reading || Date.now() - markets.at < (markets.down ? TICK_MS : RADAR_TTL_MS)) return;
    reading = d.marketData
      .listMarkets("polymarket", 24)
      .then((l) => ({ at: Date.now(), rows: l.rows.length ? l.rows : markets.rows, down: l.rows.length === 0 }))
      .catch(() => ({ at: Date.now(), rows: markets.rows, down: true }))
      .then((next) => {
        markets = next;
        reading = null;
      });
  }

  function prediction(): PredictionCard | null {
    if (!d.predictions || mission.mode !== "practice") return null;
    refreshMarkets();
    if (markets.down) return null;
    const held = new Set([...mission.book("practice").positions, ...mission.book("practice").history].map((p) => p.ref));
    const soon = Date.now() + 24 * 3600_000;
    const row = markets.rows
      .filter((r) => r.venue === "polymarket" && r.price >= 0.1 && r.price <= 0.9 && !held.has(r.id) && !skipped.has(r.id) && (!r.endDate || Date.parse(r.endDate) > soon))
      .sort((a, b) => (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0))[0];
    if (!row) return null;
    const c = checks.get(row.id);
    return { id: row.id, title: row.title, url: row.url, yesPrice: row.price, verdict: c?.verdict ?? "unchecked", reasons: c?.reasons ?? [] };
  }

  /** Only a token that can be bought and sold back right now is ever suggested. */
  const routes = new Map<string, { ok: boolean | null; at: number }>();
  function realCandidate() {
    const wallet = mission.wallet;
    if (!wallet) return { candidate: null, noRoute: 0 };
    const amount = Math.min(mission.limits.maxTradeUsd, mission.book("mainnet").cashUsd);
    let noRoute = 0;
    const candidate = mission.candidate((a) => {
      const known = routes.get(a);
      if (!known || (known.ok !== null && Date.now() - known.at > RADAR_TTL_MS)) {
        routes.set(a, { ok: known?.ok ?? null, at: Date.now() });
        void real.hasRoute(a, wallet, amount, mission.rowFor(a)?.sellTaxBps ?? 0).then((ok) => routes.set(a, { ok, at: Date.now() }), () => routes.delete(a));
      }
      if (known?.ok === false) noRoute += 1;
      return known?.ok === true;
    });
    return { candidate, noRoute };
  }

  async function view(): Promise<Record<string, unknown>> {
    return {
      ok: true,
      ...mission.view(),
      ...(mission.mode === "mainnet" ? realCandidate() : {}),
      prediction: prediction(),
      predictionsDown: d.predictions && mission.mode === "practice" && markets.down,
      stopped: d.policyGuard.isKillSwitchActive(),
      consent: d.consentAccepted(),
      real: { enabled: realEnabled, ack: REAL_MONEY_ACK, maxUsd: RULES.maxRealUsd, usdc: BASE_USDC_ADDRESS },
      checks: { launchUsd: d.checkPriceUsd("launch"), predictionUsd: d.checkPriceUsd("prediction"), canPay: d.canPayChecks() },
    };
  }

  /** Free daily check first; a paid one runs only when the owner pressed the button that names its price. */
  async function check(input: Parameters<MissionApiDeps["check"]>[0], body: Record<string, unknown>, priceUsd: number) {
    const rail: Rail = body.pay === true ? "paid" : "free_trial";
    if (rail === "paid" && !d.canPayChecks()) throw new Error("Unlock the wallet that pays for checks first (More, Full console, Wallet).");
    const out = await d.check(input, rail);
    if (out.report) return { report: out.report };
    if (rail === "paid") throw new Error(out.error ?? "The check did not run. Nothing entered.");
    return { needsPaid: { priceUsd, canPay: d.canPayChecks() } };
  }

  const requireReal = (): string => {
    if (!realEnabled) throw new Error("Real money is turned off on this server.");
    if (mission.mode !== "mainnet" || !mission.wallet) throw new Error("Real money is not on.");
    return mission.wallet;
  };
  const busy = new Set<string>();

  async function post(path: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
    const id = String(body.id ?? "");
    switch (path) {
      case "/api/mission/pause":
        mission.setPaused(body.paused === true);
        return view();
      case "/api/mission/restart":
        mission.restart(Number(body.startUsd), Number(body.startUsd) >= 100 ? 4 : 5);
        void mission.tick();
        return view();
      case "/api/mission/close":
        mission.closePractice(id);
        return view();
      case "/api/mission/mode":
        if (body.mode === "practice") mission.usePractice();
        else if (body.mode === "mainnet") {
          if (!realEnabled) throw new Error("Real money is turned off on this server.");
          if (body.ack !== REAL_MONEY_ACK) throw new Error("Type the sentence exactly to turn on real money.");
          mission.useMainnet(String(body.wallet ?? ""), Number(body.budgetUsd));
        } else throw new Error("Unknown mode.");
        return view();
      case "/api/mission/prediction/skip":
        skipped.add(id);
        return view();
      case "/api/mission/prediction/check": {
        const p = prediction();
        if (!p || p.id !== id) throw new Error("That question is no longer open.");
        const out = await check({ market: "polymarket", question: p.title, marketUrl: p.url }, body, d.checkPriceUsd("prediction"));
        if (out.report) checks.set(p.id, { verdict: out.report.overallVerdict === "allow" || out.report.overallVerdict === "review" ? out.report.overallVerdict : "block", reasons: out.report.reasonCodes.slice(0, 4) });
        return { ...(await view()), ...(out.needsPaid ? { needsPaid: out.needsPaid } : {}) };
      }
      case "/api/mission/prediction/pick": {
        const p = prediction();
        if (!p || p.id !== id) throw new Error("That question is no longer open.");
        // The server's own record of the check decides, never what the page says.
        if (p.verdict !== "allow") throw new Error("Tereno has not cleared this question, so she cannot trade it.");
        if (body.side !== "yes" && body.side !== "no") throw new Error("Pick yes or no.");
        mission.openPrediction(p, body.side);
        return view();
      }
      case "/api/mission/real/buy": {
        const wallet = requireReal();
        const block = mission.entryBlock("mainnet");
        if (block) throw new Error(block);
        const row = mission.rowFor(String(body.address ?? ""));
        if (!row || row.decision.result !== "cleared") throw new Error("Only a token that passed both gates can be bought.");
        const q = (await fetchPoolQuotes([row.address], d.fetchImpl)).get(row.address);
        const g = gate(row, q);
        if (g.result !== "cleared" || !q) throw new Error(g.why);
        const amountUsd = Math.min(mission.limits.maxTradeUsd, mission.book("mainnet").cashUsd);
        if (!(await real.hasRoute(row.address, wallet, amountUsd, row.sellTaxBps ?? 0))) throw new Error("This token cannot be bought and sold back at a fair price right now. No check was used.");
        const out = await check({ market: "base", address: row.address }, body, d.checkPriceUsd("launch"));
        if (!out.report) return { ok: true, needsPaid: out.needsPaid };
        const r = await real.prepareBuy({ address: row.address, symbol: row.symbol, wallet, amountUsd, report: out.report, liquidityUsd: q.liquidityUsd ?? 0, sellTaxBps: row.sellTaxBps ?? 0, why: g.why });
        return { ok: true, planId: r.plan.id, amountUsd, symbol: row.symbol, wallet, txs: r.txs };
      }
      case "/api/mission/real/sell": {
        const wallet = requireReal();
        const p = mission.book("mainnet").positions.find((x) => x.id === id);
        if (!p) throw new Error("That trade is not open.");
        const r = await real.prepareSell(p, wallet);
        return { ok: true, planId: r.plan.id, symbol: p.symbol, wallet, minUsd: Number(r.minOut) / 1e6, txs: r.txs };
      }
      case "/api/mission/real/settle": {
        requireReal();
        const planId = String(body.planId ?? "");
        if (busy.has(planId)) return { ok: true, pending: true };
        busy.add(planId);
        try {
          const tx = String(body.tx ?? "");
          const s = await real.settle(planId, tx);
          if (!s) return { ok: true, pending: true };
          if (s.plan.side === "buy") mission.recordRealBuy({ address: s.plan.token, symbol: s.plan.symbol, paidUsd: s.usd, qty: s.qty, tx, ...s.plan.meta });
          else mission.recordRealSell(s.plan.positionId!, { receivedUsd: s.usd, tx });
          real.forget(planId);
        } finally {
          busy.delete(planId);
        }
        return view();
      }
      default:
        throw new Error("Not found");
    }
  }

  const timer = setInterval(() => void mission.tick().catch(() => undefined), TICK_MS);
  timer.unref();

  return {
    mission,
    /** Handles /api/mission*; false when the path is not ours. The caller has already checked who is asking. */
    async handle(req: IncomingMessage, res: ServerResponse, path: string): Promise<boolean> {
      if (path !== "/api/mission" && !path.startsWith("/api/mission/")) return false;
      if (req.method === "GET" && path === "/api/mission") {
        await Promise.race([radar ? Promise.resolve() : mission.tick(), new Promise((r) => setTimeout(r, 6_000))]);
        d.send(res, 200, await view());
        return true;
      }
      if (req.method !== "POST") {
        d.send(res, 405, { ok: false, error: "Method not allowed." });
        return true;
      }
      const alwaysOpen = path === "/api/mission/pause" || path === "/api/mission/close" || path === "/api/mission/real/sell" || path === "/api/mission/real/settle";
      if (!alwaysOpen && !d.consentAccepted()) {
        d.send(res, 428, { ok: false, consentRequired: true, error: "Accept the notice first." });
        return true;
      }
      try {
        d.send(res, 200, await post(path, await d.readBody(req)));
      } catch (err) {
        d.send(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return true;
    },
    close: () => clearInterval(timer),
  };
}
