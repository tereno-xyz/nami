import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { dirname } from "node:path";
import type { PaxReplayCandidate } from "@tereno/nami-markets";

/**
 * R-Q4 Replay: PredictAsiaX markets that already resolved, played blind.
 * The board shows the market as it was while open (price from an older daily export);
 * the outcome is read only after the seal and is never part of what the board serves.
 * A replay earns discipline XP and feeds calibration; it never moves practice cash.
 */

export interface ReplayPlay {
  marketId: string;
  title: string;
  side: "yes" | "no";
  /** Probability (0.5..0.99) the owner gave their side. */
  confidence: number;
  yesPrice: number;
  snapshotDay: string;
  outcome: "YES" | "NO";
  won: boolean;
  at: string;
}

interface ReplayFile {
  version: 1;
  plays: ReplayPlay[];
}

const MAX_PLAYS = 1_000;

/** What the board may show before the seal: everything but the outcome. */
export interface ReplayCard {
  marketId: string;
  title: string;
  question: string;
  category: string;
  isAsiaFocused: boolean;
  snapshotDay: string;
  yesPrice: number;
  closesAt: string | null;
}

/** Next unplayed replay: Asia first, then the newest snapshot; `skip` rotates past one the owner passed on. */
export function pickReplay(
  pool: readonly PaxReplayCandidate[],
  played: ReadonlySet<string>,
  skip: ReadonlySet<string> = new Set(),
): ReplayCard | null {
  const open = pool.filter((c) => !played.has(c.marketId));
  const fresh = open.filter((c) => !skip.has(c.marketId));
  const list = (fresh.length ? fresh : open).slice().sort((a, b) => {
    if (a.isAsiaFocused !== b.isAsiaFocused) return a.isAsiaFocused ? -1 : 1;
    if (a.snapshotDay !== b.snapshotDay) return a.snapshotDay < b.snapshotDay ? 1 : -1;
    return a.marketId < b.marketId ? -1 : 1;
  });
  const c = list[0];
  if (!c) return null;
  return {
    marketId: c.marketId,
    title: c.title,
    question: c.question,
    category: c.category,
    isAsiaFocused: c.isAsiaFocused,
    snapshotDay: c.snapshotDay,
    yesPrice: c.yesPrice,
    closesAt: c.closesAt,
  };
}

export class ReplayStore {
  private file: ReplayFile;

  constructor(private readonly path: string) {
    this.file = this.load();
  }

  plays(): ReplayPlay[] {
    return this.file.plays.slice();
  }

  playedIds(): Set<string> {
    return new Set(this.file.plays.map((p) => p.marketId));
  }

  /** One play per market: a revealed outcome can never be played again. */
  record(play: ReplayPlay): ReplayPlay | null {
    if (this.file.plays.some((p) => p.marketId === play.marketId)) return null;
    this.file.plays.unshift(play);
    this.file.plays = this.file.plays.slice(0, MAX_PLAYS);
    this.save();
    return play;
  }

  private load(): ReplayFile {
    if (!existsSync(this.path)) return { version: 1, plays: [] };
    try {
      const raw = JSON.parse(readFileSync(this.path, "utf8")) as Partial<ReplayFile>;
      const plays = Array.isArray(raw.plays)
        ? raw.plays.filter(
            (p): p is ReplayPlay =>
              Boolean(p) &&
              typeof p.marketId === "string" &&
              (p.side === "yes" || p.side === "no") &&
              (p.outcome === "YES" || p.outcome === "NO") &&
              typeof p.at === "string",
          )
        : [];
      return { version: 1, plays: plays.slice(0, MAX_PLAYS) };
    } catch {
      return { version: 1, plays: [] };
    }
  }

  private save(): void {
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 });
    const tmp = `${this.path}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.file, null, 2) + "\n", { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, this.path);
  }
}
