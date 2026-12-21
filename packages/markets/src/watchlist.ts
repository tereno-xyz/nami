import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { TerminalVenue } from "./market-data.js";

export interface WatchlistItem {
  id: string;
  venue: TerminalVenue;
  marketId: string;
  title: string;
  category?: string;
  url?: string;
  /** Last observed YES probability (0..1) or USD price when added/checked. */
  baselinePrice: number;
  lastPrice: number;
  lastChangeDelta: number;
  addedAt: string;
  updatedAt: string;
}

const MAX_WATCHLIST_ITEMS = 60;

/**
 * Local persistent market watchlist (`~/.nami/watchlist.json`, mode 0600).
 * Tracks baseline vs latest observed market probabilities so NAMI can highlight
 * market movements without storing any financial credentials.
 */
export class WatchlistStore {
  private items: WatchlistItem[] = [];

  constructor(private readonly filePath: string) {
    this.load();
  }

  private load(): void {
    if (!existsSync(this.filePath)) return;
    try {
      const raw = JSON.parse(readFileSync(this.filePath, "utf8")) as unknown;
      if (Array.isArray(raw)) {
        this.items = raw.filter((x): x is WatchlistItem => Boolean(x && typeof x === "object" && typeof (x as WatchlistItem).marketId === "string"));
      }
    } catch {
      this.items = [];
    }
  }

  private persist(): void {
    mkdirSync(dirname(this.filePath), { recursive: true, mode: 0o700 });
    const tmp = `${this.filePath}.tmp-${process.pid}-${Date.now()}`;
    writeFileSync(tmp, JSON.stringify(this.items, null, 2), { mode: 0o600 });
    renameSync(tmp, this.filePath);
  }

  list(): WatchlistItem[] {
    return this.items.map((x) => ({ ...x }));
  }

  upsert(input: {
    venue: TerminalVenue;
    marketId: string;
    title: string;
    price: number;
    category?: string;
    url?: string;
  }): WatchlistItem {
    const id = `${input.venue}:${input.marketId}`;
    const now = new Date().toISOString();
    const idx = this.items.findIndex((x) => x.id === id);
    if (idx >= 0) {
      const prev = this.items[idx]!;
      const updated: WatchlistItem = {
        ...prev,
        title: input.title || prev.title,
        category: input.category ?? prev.category,
        url: input.url ?? prev.url,
        lastPrice: input.price,
        lastChangeDelta: Number((input.price - prev.baselinePrice).toFixed(4)),
        updatedAt: now,
      };
      this.items[idx] = updated;
      this.persist();
      return { ...updated };
    }
    if (this.items.length >= MAX_WATCHLIST_ITEMS) {
      this.items.shift();
    }
    const created: WatchlistItem = {
      id,
      venue: input.venue,
      marketId: input.marketId,
      title: input.title,
      category: input.category,
      url: input.url,
      baselinePrice: input.price,
      lastPrice: input.price,
      lastChangeDelta: 0,
      addedAt: now,
      updatedAt: now,
    };
    this.items.unshift(created);
    this.persist();
    return { ...created };
  }

  updateObservedPrices(rows: Array<{ venue: TerminalVenue; id: string; price: number }>): WatchlistItem[] {
    if (this.items.length === 0 || rows.length === 0) return this.list();
    const map = new Map(rows.map((r) => [`${r.venue}:${r.id}`, r.price]));
    let dirty = false;
    const now = new Date().toISOString();
    for (let i = 0; i < this.items.length; i += 1) {
      const item = this.items[i]!;
      const latest = map.get(item.id);
      if (typeof latest === "number" && Number.isFinite(latest) && latest !== item.lastPrice) {
        this.items[i] = {
          ...item,
          lastPrice: latest,
          lastChangeDelta: Number((latest - item.baselinePrice).toFixed(4)),
          updatedAt: now,
        };
        dirty = true;
      }
    }
    if (dirty) this.persist();
    return this.list();
  }

  remove(idOrMarketId: string): boolean {
    const before = this.items.length;
    this.items = this.items.filter((x) => x.id !== idOrMarketId && x.marketId !== idOrMarketId);
    if (this.items.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }
}
