import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import type { TerminalVenue } from "./market-data.js";

/**
 * Practice ("paper") trading book. Positions are simulated, never signed or
 * sent to a venue. It lets the owner rehearse NAMI's check → approve → trade
 * loop with real prices before any live execution exists.
 */

export type PaperSide = "long" | "yes" | "no";

export interface PaperPosition {
  id: string;
  venue: TerminalVenue;
  marketId: string;
  title: string;
  side: PaperSide;
  sizeUsd: number;
  /** Price paid per unit: token USD price, or YES/NO share price (0..1). */
  entryPrice: number;
  qty: number;
  openedAt: string;
  checkVerdict?: string | null;
  approvalId?: string | null;
  /** Probability (0.5..0.99) the owner gave their own side at the seal; feeds calibration. */
  confidence?: number | null;
}

export interface PaperClosedTrade extends PaperPosition {
  exitPrice: number;
  closedAt: string;
  realizedUsd: number;
  /**
   * Set only when the market resolved while the position was open (Loot).
   * A trade closed by the owner before resolution has none (a withdrawal).
   */
  resolution?: { outcome: "YES" | "NO"; settledAt: string | null; won: boolean } | null;
  /** When the owner saw the Loot screen for this resolution. */
  lootSeenAt?: string | null;
}

export interface PaperBookState {
  version: 1;
  startingUsd: number;
  cashUsd: number;
  positions: PaperPosition[];
  history: PaperClosedTrade[];
}

export interface MarkedPosition extends PaperPosition {
  markPrice: number | null;
  valueUsd: number | null;
  pnlUsd: number | null;
  pnlPct: number | null;
}

const MAX_ORDER_USD = 10_000;
const MAX_OPEN_POSITIONS = 100;

/** For predictions the stored market price is the YES probability; a NO share costs 1 - YES. */
export function unitPrice(side: PaperSide, marketPrice: number): number {
  return side === "no" ? 1 - marketPrice : marketPrice;
}

export class PaperBook {
  private state: PaperBookState;

  constructor(private readonly filePath: string, startingUsd = 1_000) {
    this.state = this.load(startingUsd);
  }

  private load(startingUsd: number): PaperBookState {
    if (existsSync(this.filePath)) {
      try {
        const raw = JSON.parse(readFileSync(this.filePath, "utf8")) as PaperBookState;
        if (raw && raw.version === 1 && Array.isArray(raw.positions)) return raw;
      } catch {
        // fall through to a fresh book
      }
    }
    return { version: 1, startingUsd, cashUsd: startingUsd, positions: [], history: [] };
  }

  private save(): void {
    mkdirSync(dirname(this.filePath), { recursive: true, mode: 0o700 });
    const tmp = `${this.filePath}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state, null, 2) + "\n", { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, this.filePath);
  }

  snapshot(): PaperBookState {
    return JSON.parse(JSON.stringify(this.state)) as PaperBookState;
  }

  open(input: {
    venue: TerminalVenue;
    marketId: string;
    title: string;
    side: PaperSide;
    sizeUsd: number;
    marketPrice: number;
    checkVerdict?: string | null;
    approvalId?: string | null;
    confidence?: number | null;
  }): PaperPosition {
    const sizeUsd = Number(input.sizeUsd);
    if (!Number.isFinite(sizeUsd) || sizeUsd <= 0) throw new Error("Order size must be greater than $0.");
    if (sizeUsd > MAX_ORDER_USD) throw new Error(`Practice orders are capped at $${MAX_ORDER_USD}.`);
    if (sizeUsd > this.state.cashUsd + 1e-9) throw new Error(`Not enough practice cash ($${this.state.cashUsd.toFixed(2)} left).`);
    if (this.state.positions.length >= MAX_OPEN_POSITIONS) {
      throw new Error(`Maximum ${MAX_OPEN_POSITIONS} open practice positions reached.`);
    }
    if (input.venue === "base" && input.side !== "long") throw new Error("Base tokens can only be bought (long) in practice mode.");
    if (input.venue !== "base" && input.side === "long") throw new Error("Prediction markets take a YES or NO side.");
    const rawMarketPrice = Number(input.marketPrice);
    if (input.venue !== "base" && (!Number.isFinite(rawMarketPrice) || rawMarketPrice <= 0 || rawMarketPrice >= 1)) {
      throw new Error("Prediction market probability must be strictly between 0 and 1.");
    }
    const entry = unitPrice(input.side, rawMarketPrice);
    if (!Number.isFinite(entry) || entry <= 0) throw new Error("No usable price for this market right now.");
    const pos: PaperPosition = {
      id: randomUUID(),
      venue: input.venue,
      marketId: input.marketId,
      title: input.title.slice(0, 160),
      side: input.side,
      sizeUsd,
      entryPrice: entry,
      qty: sizeUsd / entry,
      openedAt: new Date().toISOString(),
      checkVerdict: input.checkVerdict ?? null,
      approvalId: input.approvalId ?? null,
      confidence:
        typeof input.confidence === "number" && Number.isFinite(input.confidence)
          ? Math.max(0.5, Math.min(0.99, input.confidence))
          : null,
    };
    this.state.cashUsd -= sizeUsd;
    this.state.positions.unshift(pos);
    this.save();
    return pos;
  }

  close(positionId: string, marketPrice: number): PaperClosedTrade {
    const idx = this.state.positions.findIndex((p) => p.id === positionId);
    if (idx < 0) throw new Error("Position not found.");
    const pos = this.state.positions[idx]!;
    const exit = unitPrice(pos.side, Number(marketPrice));
    if (!Number.isFinite(exit) || exit < 0) throw new Error("No usable price to close this position.");
    const proceeds = pos.qty * exit;
    const closed: PaperClosedTrade = { ...pos, exitPrice: exit, closedAt: new Date().toISOString(), realizedUsd: proceeds - pos.sizeUsd };
    this.state.positions.splice(idx, 1);
    this.state.history.unshift(closed);
    this.state.history = this.state.history.slice(0, 100);
    this.state.cashUsd += proceeds;
    this.save();
    return closed;
  }

  /**
   * Settles an open prediction position at the market's resolution: the winning side pays 1, the other 0.
   * Idempotent per position: a position already settled or closed is not found and nothing changes.
   */
  settle(positionId: string, outcome: "YES" | "NO", settledAt: string | null = null): PaperClosedTrade | null {
    const idx = this.state.positions.findIndex((p) => p.id === positionId);
    if (idx < 0) return null;
    const pos = this.state.positions[idx]!;
    if (pos.side === "long") return null;
    const won = (pos.side === "yes") === (outcome === "YES");
    const exit = won ? 1 : 0;
    const proceeds = pos.qty * exit;
    const closed: PaperClosedTrade = {
      ...pos,
      exitPrice: exit,
      closedAt: new Date().toISOString(),
      realizedUsd: proceeds - pos.sizeUsd,
      resolution: { outcome, settledAt, won },
      lootSeenAt: null,
    };
    this.state.positions.splice(idx, 1);
    this.state.history.unshift(closed);
    this.state.history = this.state.history.slice(0, 100);
    this.state.cashUsd += proceeds;
    this.save();
    return closed;
  }

  /** Marks a resolution's Loot as seen so it is shown once. */
  markLootSeen(tradeId: string): boolean {
    const t = this.state.history.find((h) => h.id === tradeId && h.resolution);
    if (!t || t.lootSeenAt) return false;
    t.lootSeenAt = new Date().toISOString();
    this.save();
    return true;
  }

  reset(startingUsd = this.state.startingUsd): void {
    this.state = { version: 1, startingUsd, cashUsd: startingUsd, positions: [], history: [] };
    this.save();
  }

  /** Marks open positions with current market prices (map key: `${venue}:${marketId}`). */
  mark(prices: Map<string, number>): { positions: MarkedPosition[]; equityUsd: number; openPnlUsd: number; realizedUsd: number } {
    let openValue = 0;
    let openPnl = 0;
    const positions = this.state.positions.map((p) => {
      const mp = prices.get(`${p.venue}:${p.marketId}`);
      if (mp === undefined) {
        openValue += p.sizeUsd;
        return { ...p, markPrice: null, valueUsd: null, pnlUsd: null, pnlPct: null };
      }
      const unit = unitPrice(p.side, mp);
      const value = p.qty * unit;
      openValue += value;
      openPnl += value - p.sizeUsd;
      return { ...p, markPrice: unit, valueUsd: value, pnlUsd: value - p.sizeUsd, pnlPct: ((value - p.sizeUsd) / p.sizeUsd) * 100 };
    });
    const realized = this.state.history.reduce((s, h) => s + h.realizedUsd, 0);
    return { positions, equityUsd: this.state.cashUsd + openValue, openPnlUsd: openPnl, realizedUsd: realized };
  }
}
