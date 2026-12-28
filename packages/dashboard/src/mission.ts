import { randomBytes, randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { confirmOnBase, gate, type GateDecision, type LaunchCheck, type PoolQuote, type RadarSnapshot, type TradeQuoter } from "@tereno/nami-markets";

/**
 * The mission: turn a small amount into five times as much, with one rule: nothing enters
 * a trade before both gates (Tereno's token check, then the pool check) say yes.
 *
 * Practice money: NAMI opens and closes trades by herself.
 * Real money: she only suggests. Every buy and sell is signed by the owner's own wallet.
 */

export type MissionMode = "practice" | "mainnet";

export const RULES = {
  goalMultiple: 5,
  maxOpen: 3,
  maxEntriesPerDay: 5,
  takeProfitPct: 50,
  cutLossPct: 25,
  maxHours: 24,
  /** Leave when the pool falls below this share of what it held at entry. */
  drainShare: 0.5,
  /** Practice fills lose at least this much per side, so results are not flattering. */
  minCost: 0.01,
  /** Most real money a mission can hold. */
  maxRealUsd: 100,
  maxRealTradeUsd: 20,
} as const;

export interface MissionPosition {
  id: string;
  venue: "base" | "polymarket";
  /** Token address, or the prediction market id. */
  ref: string;
  symbol: string;
  side: "long" | "yes" | "no";
  costUsd: number;
  qty: number;
  sellTaxBps: number;
  entryLiquidityUsd: number;
  openedAt: string;
  valueUsd: number;
  /** When the value was last read from the market; stale values stay visible as stale. */
  markedAt: string;
  why: string;
  buyTx?: string;
  /** Real money only: she thinks it is time to leave and waits for the owner. */
  exitWhy?: string | null;
}

export interface MissionTrade extends MissionPosition {
  closedAt: string;
  proceedsUsd: number;
  pnlUsd: number;
  closeWhy: string;
  sellTx?: string;
}

export interface MissionBook {
  startUsd: number;
  cashUsd: number;
  startedAt: string;
  positions: MissionPosition[];
  history: MissionTrade[];
  day: { utc: string; startUsd: number; entries: number };
}

export interface MissionEvent {
  id: string;
  at: string;
  kind: "stopped" | "held" | "cleared" | "bought" | "sold" | "note";
  symbol: string;
  address?: string;
  why: string;
}

export interface MissionState {
  version: 1;
  mode: MissionMode;
  paused: boolean;
  startUsd: number;
  maxTradeUsd: number;
  dailyStopUsd: number;
  wallet: string | null;
  books: { practice: MissionBook; mainnet: MissionBook | null };
  events: MissionEvent[];
  /** Last decision per token, so each one is announced once and never bought twice. */
  decided: Record<string, { result: string; at: string }>;
  entered: string[];
}

export interface GateRow extends LaunchCheck {
  decision: GateDecision;
  liquidityUsd: number | null;
  priceUsd: number | null;
}

export interface MissionLimits {
  startUsd: number;
  maxTradeUsd: number;
  dailyStopUsd: number;
}

export function limitsFor(startUsd: number, stopPct = 5): MissionLimits {
  const s = Math.min(100_000, Math.max(1, startUsd));
  return { startUsd: s, maxTradeUsd: Number((s <= 10 ? s * 0.1 : s * 0.2).toFixed(2)), dailyStopUsd: Number(((s * stopPct) / 100).toFixed(2)) };
}

const utcDay = (d: Date): string => d.toISOString().slice(0, 10);
const round = (n: number): number => Number(n.toFixed(6));

function newBook(startUsd: number, now: Date): MissionBook {
  return { startUsd, cashUsd: startUsd, startedAt: now.toISOString(), positions: [], history: [], day: { utc: utcDay(now), startUsd, entries: 0 } };
}

export function bookEquity(b: MissionBook): number {
  return round(b.cashUsd + b.positions.reduce((s, p) => s + p.valueUsd, 0));
}

/** What selling the whole position would really bring in: tax, price impact, and never more than half the pool. */
export function exitValue(p: Pick<MissionPosition, "qty" | "sellTaxBps">, q: PoolQuote): number {
  const gross = p.qty * q.priceUsd;
  const liq = Math.max(0, q.liquidityUsd ?? 0);
  if (liq <= 0) return 0;
  const cost = Math.min(1, Math.max(RULES.minCost, (2 * gross) / liq));
  return round(Math.max(0, Math.min(gross * (1 - p.sellTaxBps / 10_000) * (1 - cost), liq / 2)));
}

export interface MissionDeps {
  radar(): Promise<RadarSnapshot>;
  quotes(addresses: string[]): Promise<Map<string, PoolQuote>>;
  /** Base itself: confirms a way out before entering, and prices open trades. */
  onchain: TradeQuoter & { exitUsd(address: string, qty: number): Promise<number> };
  /** YES price of an open prediction market, or null when it cannot be read now. */
  predictionPrice?(marketId: string): Promise<number | null>;
  /** False while the kill switch is on or the owner notice is not accepted. */
  mayTrade(): boolean;
  onEvent?(e: MissionEvent): void;
  now?(): Date;
}

export class Mission {
  private state: MissionState;
  private rows: GateRow[] = [];
  private radarInfo: { generatedAt: string; observed: number; readAt: string } | null = null;
  private radarError: string | null = null;
  private inFlight: Promise<void> | null = null;

  constructor(
    private readonly file: string,
    private readonly deps: MissionDeps,
    defaults: MissionLimits = limitsFor(10),
  ) {
    this.state = this.load(defaults);
  }

  private now(): Date {
    return this.deps.now?.() ?? new Date();
  }

  private load(d: MissionLimits): MissionState {
    if (existsSync(this.file)) {
      try {
        const raw = JSON.parse(readFileSync(this.file, "utf8")) as MissionState;
        if (raw?.version === 1 && raw.books?.practice && Array.isArray(raw.events)) return raw;
      } catch {
        // keep the damaged file for inspection instead of overwriting trades
        renameSync(this.file, `${this.file}.damaged-${Date.now()}`);
      }
    }
    return { version: 1, mode: "practice", paused: false, ...d, wallet: null, books: { practice: newBook(d.startUsd, this.now()), mainnet: null }, events: [], decided: {}, entered: [] };
  }

  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    const tmp = `${this.file}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state) + "\n", { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, this.file);
  }

  private event(kind: MissionEvent["kind"], symbol: string, why: string, address?: string, at = this.now()): void {
    const e: MissionEvent = { id: randomUUID(), at: at.toISOString(), kind, symbol, why, ...(address ? { address } : {}) };
    this.state.events.unshift(e);
    this.state.events = this.state.events.slice(0, 200);
    this.deps.onEvent?.(e);
  }

  get mode(): MissionMode {
    return this.state.mode;
  }
  get wallet(): string | null {
    return this.state.wallet;
  }
  get limits(): MissionLimits {
    const { startUsd, maxTradeUsd, dailyStopUsd } = this.state;
    return { startUsd, maxTradeUsd, dailyStopUsd };
  }

  book(mode: MissionMode = this.state.mode): MissionBook {
    const b = mode === "mainnet" ? this.state.books.mainnet : this.state.books.practice;
    if (!b) throw new Error("Real money is not turned on.");
    const day = utcDay(this.now());
    if (b.day.utc !== day) b.day = { utc: day, startUsd: bookEquity(b), entries: 0 };
    return b;
  }

  /** Why no new trade may open right now, or null. The same rule guards practice and real money. */
  entryBlock(mode: MissionMode = this.state.mode): string | null {
    const b = this.book(mode);
    if (!this.deps.mayTrade()) return "Everything is stopped.";
    if (this.state.paused) return "Paused by you.";
    const equity = bookEquity(b);
    if (equity >= b.startUsd * RULES.goalMultiple) return "Goal reached. No new trades.";
    if (equity <= b.day.startUsd - this.state.dailyStopUsd + 1e-9) return "Daily stop reached. New trades reopen at 00:00 UTC.";
    if (b.positions.length >= RULES.maxOpen) return `${RULES.maxOpen} trades are open, the most she holds at once.`;
    if (b.day.entries >= RULES.maxEntriesPerDay) return `${RULES.maxEntriesPerDay} trades opened today, the most she opens in a day.`;
    if (b.cashUsd < 0.01) return "No cash left.";
    return null;
  }

  setPaused(paused: boolean): void {
    if (this.state.paused === paused) return;
    this.state.paused = paused;
    this.event("note", "NAMI", paused ? "Paused. Nothing new will open." : "Back to work.");
    this.save();
  }

  /** Starts the practice run again with a new amount. Real trades are never touched. */
  restart(startUsd: number, stopPct = 5): void {
    if (!Number.isFinite(startUsd) || startUsd < 1 || startUsd > 100_000) throw new Error("Pick an amount between $1 and $100,000.");
    if (this.state.mode === "mainnet") throw new Error("Switch to practice money first.");
    Object.assign(this.state, limitsFor(startUsd, stopPct));
    this.state.books.practice = newBook(this.state.startUsd, this.now());
    this.state.entered = [];
    this.event("note", "NAMI", `New practice run from $${this.state.startUsd}.`);
    this.save();
  }

  useMainnet(wallet: string, budgetUsd: number): void {
    if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) throw new Error("Connect a wallet first.");
    if (!Number.isFinite(budgetUsd) || budgetUsd < 1 || budgetUsd > RULES.maxRealUsd) throw new Error(`Pick an amount between $1 and $${RULES.maxRealUsd}.`);
    const b = this.state.books.mainnet;
    if (b?.positions.length && this.state.wallet?.toLowerCase() !== wallet.toLowerCase()) throw new Error("Close the open trades of the other wallet first.");
    // Turning it off and on again on the same day must not reset the daily stop.
    const tradedToday = Boolean(b && b.day.utc === utcDay(this.now()) && b.day.entries > 0);
    if (!b?.positions.length && !tradedToday) {
      const next = newBook(budgetUsd, this.now());
      next.history = b?.history ?? [];
      this.state.books.mainnet = next;
      const l = limitsFor(budgetUsd);
      Object.assign(this.state, { ...l, maxTradeUsd: Math.min(l.maxTradeUsd, RULES.maxRealTradeUsd) });
    }
    if (b && (b.positions.length || tradedToday)) {
      const l = limitsFor(b.startUsd);
      Object.assign(this.state, { ...l, maxTradeUsd: Math.min(l.maxTradeUsd, RULES.maxRealTradeUsd) });
    }
    this.state.wallet = wallet;
    this.state.mode = "mainnet";
    this.event("note", "NAMI", "Real money is on. She suggests, your wallet signs.");
    this.save();
  }

  usePractice(): void {
    if (this.state.mode === "practice") return;
    if (this.state.books.mainnet?.positions.length) throw new Error("Sell your open real trades first, so nothing is left unwatched.");
    this.state.mode = "practice";
    Object.assign(this.state, limitsFor(this.state.books.practice.startUsd));
    this.event("note", "NAMI", "Back to practice money.");
    this.save();
  }

  rowFor(address: string): GateRow | undefined {
    return this.rows.find((r) => r.address === address.toLowerCase());
  }

  /** One pass: read the radar, run both gates, mark and close trades, then maybe open one. */
  tick(): Promise<void> {
    this.inFlight ??= this.run().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async run(): Promise<void> {
    try {
      const snap = await this.deps.radar();
      const need = snap.launches.filter((l) => gate(l, null).by === "pool").map((l) => l.address);
      const quotes = await this.deps.quotes(need).catch(() => new Map<string, PoolQuote>());
      this.rows = snap.launches.map((l) => ({ ...l, decision: gate(l, quotes.get(l.address)), liquidityUsd: quotes.get(l.address)?.liquidityUsd ?? null, priceUsd: quotes.get(l.address)?.priceUsd ?? null }));
      for (const r of this.rows) r.decision = await confirmOnBase(r.decision, r, this.state.maxTradeUsd, this.deps.onchain);
      this.radarInfo = { generatedAt: snap.generatedAt, observed: snap.observed, readAt: this.now().toISOString() };
      this.radarError = null;
      this.announce();
    } catch (err) {
      this.radarError = err instanceof Error ? err.message : String(err);
    }
    await this.mark();
    // A failed radar read never opens a trade on old answers.
    if (!this.radarError && this.state.mode === "practice") this.enter();
    this.save();
  }

  private announce(): void {
    const live = new Set(this.rows.map((r) => r.address));
    for (const a of Object.keys(this.state.decided)) if (!live.has(a)) delete this.state.decided[a];
    for (const r of [...this.rows].reverse()) {
      if (this.state.decided[r.address]?.result === r.decision.result) continue;
      const first = !this.state.decided[r.address];
      this.state.decided[r.address] = { result: r.decision.result, at: this.now().toISOString() };
      this.event(r.decision.result, r.symbol, r.decision.why, r.address, first ? new Date(Math.min(Date.parse(r.observedAt), this.now().getTime())) : undefined);
    }
    this.state.events.sort((a, b) => b.at.localeCompare(a.at));
  }

  private async mark(): Promise<void> {
    const books = [this.state.books.practice, this.state.books.mainnet].filter((b): b is MissionBook => Boolean(b));
    const open = books.flatMap((b) => b.positions);
    if (!open.length) return;
    const quotes = await this.deps.quotes(open.filter((p) => p.venue === "base").map((p) => p.ref)).catch(() => new Map<string, PoolQuote>());
    const at = this.now();
    for (const b of books) {
      for (const p of [...b.positions]) {
        if (p.venue === "polymarket") {
          const yes = await this.deps.predictionPrice?.(p.ref).catch(() => null);
          if (typeof yes === "number") {
            p.valueUsd = round(p.qty * (p.side === "no" ? 1 - yes : yes));
            p.markedAt = at.toISOString();
          }
          continue;
        }
        const q = quotes.get(p.ref);
        if (!q || q.liquidityUsd === null) continue; // unknown keeps the last value, shown with its age
        const onBase = await this.deps.onchain.exitUsd(p.ref, p.qty).catch(() => null);
        if (onBase === null) continue; // Base did not answer: keep the last value rather than guess
        p.valueUsd = Math.min(exitValue(p, q), round(onBase * (1 - p.sellTaxBps / 10_000)));
        p.markedAt = at.toISOString();
        const why = this.exitReason(p, q, at);
        if (!why) {
          p.exitWhy = null;
          continue;
        }
        if (b === this.state.books.practice) this.closeAt(b, p, p.valueUsd, why);
        else if (!p.exitWhy) {
          p.exitWhy = why;
          this.event("note", p.symbol, `${why} Your wallet has to sign the sale.`, p.ref);
        }
      }
    }
  }

  private exitReason(p: MissionPosition, q: PoolQuote, at: Date): string | null {
    if (p.valueUsd <= 0) return "The pool was emptied. Nothing could be sold.";
    const pct = (p.valueUsd / p.costUsd - 1) * 100;
    if ((q.liquidityUsd ?? 0) < p.entryLiquidityUsd * RULES.drainShare) return "Money is leaving the pool.";
    if (pct <= -RULES.cutLossPct) return `Down ${RULES.cutLossPct}%, her limit on any trade.`;
    if (pct >= RULES.takeProfitPct) return `Up ${RULES.takeProfitPct}%, so she took it.`;
    if (at.getTime() - Date.parse(p.openedAt) >= RULES.maxHours * 3600_000) return `Held for ${RULES.maxHours} hours, the longest she waits.`;
    return null;
  }

  private closeAt(b: MissionBook, p: MissionPosition, proceedsUsd: number, closeWhy: string, sellTx?: string): MissionTrade {
    const t: MissionTrade = { ...p, closedAt: this.now().toISOString(), proceedsUsd: round(proceedsUsd), pnlUsd: round(proceedsUsd - p.costUsd), closeWhy, ...(sellTx ? { sellTx } : {}) };
    b.positions = b.positions.filter((x) => x.id !== p.id);
    b.history.unshift(t);
    b.history = b.history.slice(0, 500);
    b.cashUsd = round(b.cashUsd + proceedsUsd);
    this.event("sold", p.symbol, `${closeWhy} ${t.pnlUsd >= 0 ? "Made" : "Lost"} $${Math.abs(t.pnlUsd).toFixed(2)}.`, p.ref);
    return t;
  }

  /** The next token she would buy, best funded pool first. Never one she already tried. */
  candidate(usable: (address: string) => boolean = () => true): GateRow | null {
    // Practising a token does not use up the real trade, and the other way round.
    const real = this.state.mode === "mainnet" ? this.book() : null;
    const tried = new Set(real ? [...real.positions, ...real.history].map((p) => p.ref) : this.state.entered);
    const names = new Set(this.book().positions.map((p) => p.symbol.toUpperCase()));
    return (
      this.rows
        .filter((r) => r.decision.result === "cleared" && !tried.has(r.address) && usable(r.address) && !names.has(r.symbol.toUpperCase()))
        .sort((a, b) => (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0))[0] ?? null
    );
  }

  private enter(): void {
    if (this.entryBlock("practice")) return;
    const c = this.candidate();
    if (!c) return;
    this.openPractice(c);
  }

  private openPractice(c: GateRow): void {
    const b = this.book("practice");
    const costUsd = round(Math.min(this.state.maxTradeUsd, b.cashUsd));
    const liq = c.liquidityUsd ?? 0;
    const price = c.priceUsd;
    if (!price || liq <= 0) return;
    const qty = (costUsd * (1 - Math.max(RULES.minCost, (2 * costUsd) / liq))) / price;
    const at = this.now().toISOString();
    const p: MissionPosition = { id: randomUUID(), venue: "base", ref: c.address, symbol: c.symbol, side: "long", costUsd, qty, sellTaxBps: c.sellTaxBps ?? 0, entryLiquidityUsd: liq, openedAt: at, valueUsd: 0, markedAt: at, why: c.decision.why };
    p.valueUsd = exitValue(p, { priceUsd: price, liquidityUsd: liq, volume24hUsd: 0 });
    this.addPosition(b, p);
  }

  private addPosition(b: MissionBook, p: MissionPosition): void {
    b.positions.unshift(p);
    b.cashUsd = round(b.cashUsd - p.costUsd);
    b.day.entries += 1;
    if (b === this.state.books.practice) this.state.entered = [p.ref, ...this.state.entered].slice(0, 1000);
    this.event("bought", p.symbol, `Put in $${p.costUsd.toFixed(2)}. ${p.why}`, p.ref);
  }

  /** Practice only: the owner picked a side of a prediction market that Tereno cleared. */
  openPrediction(m: { id: string; title: string; yesPrice: number }, side: "yes" | "no"): MissionPosition {
    if (this.state.mode !== "practice") throw new Error("Prediction markets are practice only.");
    const block = this.entryBlock("practice");
    if (block) throw new Error(block);
    if (this.state.entered.includes(m.id)) throw new Error("She already has a trade in this market.");
    const unit = side === "yes" ? m.yesPrice : 1 - m.yesPrice;
    if (!(unit > 0 && unit < 1)) throw new Error("No usable price right now.");
    const b = this.book("practice");
    const costUsd = round(Math.min(this.state.maxTradeUsd, b.cashUsd));
    const at = this.now().toISOString();
    const p: MissionPosition = { id: randomUUID(), venue: "polymarket", ref: m.id, symbol: m.title.slice(0, 120), side, costUsd, qty: (costUsd * (1 - RULES.minCost)) / unit, sellTaxBps: 0, entryLiquidityUsd: 0, openedAt: at, valueUsd: round(costUsd * (1 - RULES.minCost)), markedAt: at, why: `You picked ${side}.` };
    this.addPosition(b, p);
    this.save();
    return p;
  }

  closePractice(id: string): MissionTrade {
    const b = this.state.books.practice;
    const p = b.positions.find((x) => x.id === id);
    if (!p) throw new Error("That trade is not open.");
    const t = this.closeAt(b, p, p.valueUsd, "Closed by you.");
    this.save();
    return t;
  }

  /** Books a real buy after its receipt was read from the chain. */
  recordRealBuy(r: { address: string; symbol: string; paidUsd: number; qty: number; tx: string; liquidityUsd: number; sellTaxBps: number; why: string }): MissionPosition {
    const b = this.book("mainnet");
    if (this.hasTx(r.tx)) throw new Error("This transaction is already recorded.");
    const at = this.now().toISOString();
    const p: MissionPosition = { id: randomUUID(), venue: "base", ref: r.address.toLowerCase(), symbol: r.symbol, side: "long", costUsd: round(r.paidUsd), qty: r.qty, sellTaxBps: r.sellTaxBps, entryLiquidityUsd: r.liquidityUsd, openedAt: at, valueUsd: round(r.paidUsd), markedAt: at, why: r.why, buyTx: r.tx, exitWhy: null };
    this.addPosition(b, p);
    this.save();
    return p;
  }

  recordRealSell(id: string, r: { receivedUsd: number; tx: string }): MissionTrade {
    const b = this.book("mainnet");
    if (this.hasTx(r.tx)) throw new Error("This transaction is already recorded.");
    const p = b.positions.find((x) => x.id === id);
    if (!p) throw new Error("That trade is not open.");
    const t = this.closeAt(b, p, r.receivedUsd, p.exitWhy ?? "Sold by you.", r.tx);
    this.save();
    return t;
  }

  private hasTx(tx: string): boolean {
    const b = this.state.books.mainnet;
    const t = tx.toLowerCase();
    return Boolean(b && [...b.positions, ...b.history].some((p) => p.buyTx?.toLowerCase() === t || (p as MissionTrade).sellTx?.toLowerCase() === t));
  }

  view(): Record<string, unknown> {
    const b = this.book();
    const equity = bookEquity(b);
    const count = (f: (r: GateRow) => boolean) => this.rows.filter(f).length;
    return {
      mode: this.state.mode,
      paused: this.state.paused,
      wallet: this.state.wallet,
      ...this.limits,
      goalUsd: b.startUsd * RULES.goalMultiple,
      startUsd: b.startUsd,
      equityUsd: equity,
      cashUsd: b.cashUsd,
      day: Math.floor((this.now().getTime() - Date.parse(b.startedAt.slice(0, 10) + "T00:00:00Z")) / 86_400_000) + 1,
      startedAt: b.startedAt,
      todayUsd: round(equity - b.day.startUsd),
      entryBlock: this.entryBlock(),
      positions: b.positions,
      history: b.history.slice(0, 100),
      events: this.state.events.slice(0, 60),
      gate: {
        checked: this.rows.length,
        observed: this.radarInfo?.observed ?? 0,
        stoppedByToken: count((r) => r.decision.result === "stopped" && r.decision.by === "token"),
        stoppedByPool: count((r) => r.decision.result === "stopped" && r.decision.by === "pool"),
        cannotSell: count((r) => r.canSell === false),
        held: count((r) => r.decision.result === "held"),
        cleared: count((r) => r.decision.result === "cleared"),
        rows: this.rows,
        generatedAt: this.radarInfo?.generatedAt ?? null,
        readAt: this.radarInfo?.readAt ?? null,
        error: this.radarError,
      },
      candidate: this.candidate(),
      rules: RULES,
    };
  }
}
