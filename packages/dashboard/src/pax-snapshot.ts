import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/**
 * R-Q2: the world is never empty because the PredictAsiaX feed blinked.
 *
 * Every good PredictAsiaX listing is saved locally. When a later listing comes back
 * with no PredictAsiaX quests, the last snapshot is served instead, each row marked
 * `snapshot: true` and the response carrying `snapshotAt`, so the Hub can label it
 * and the seal stays shut until a live price is back (R-S3).
 */

export const PAX_SNAPSHOT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ROWS = 64;

interface SnapshotRow {
  venue: string;
  kind: string;
}

interface SnapshotFile {
  version: 1;
  savedAt: string;
  rows: object[];
}

function isPaxQuest(r: SnapshotRow): boolean {
  return r.venue === "predictasiax" && r.kind === "prediction";
}

export function savePaxSnapshot(path: string, rows: readonly SnapshotRow[], now = new Date()): void {
  const pax = rows.filter(isPaxQuest).slice(0, MAX_ROWS);
  if (!pax.length) return;
  const file: SnapshotFile = { version: 1, savedAt: now.toISOString(), rows: pax };
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(file), { mode: 0o600 });
  renameSync(tmp, path);
  chmodSync(path, 0o600);
}

export function loadPaxSnapshot(path: string, now = new Date()): { savedAt: string; rows: SnapshotRow[] } | null {
  try {
    if (!existsSync(path)) return null;
    const raw = JSON.parse(readFileSync(path, "utf8")) as Partial<SnapshotFile>;
    const savedMs = Date.parse(String(raw.savedAt ?? ""));
    if (raw.version !== 1 || !Number.isFinite(savedMs) || !Array.isArray(raw.rows)) return null;
    if (now.getTime() - savedMs > PAX_SNAPSHOT_MAX_AGE_MS) return null;
    const rows = (raw.rows as unknown[]).filter((r): r is SnapshotRow => Boolean(r) && typeof r === "object" && isPaxQuest(r as SnapshotRow));
    return rows.length ? { savedAt: String(raw.savedAt), rows: rows.map((r) => ({ ...r, snapshot: true })) } : null;
  } catch {
    return null;
  }
}

/**
 * Saves a live listing that has PredictAsiaX quests; otherwise adds the last snapshot.
 * Rows from other venues pass through untouched.
 */
export function withPaxSnapshot<T extends SnapshotRow>(
  path: string,
  rows: readonly T[],
  now = new Date(),
): { rows: Array<T | SnapshotRow>; snapshotAt: string | null } {
  if (rows.some(isPaxQuest)) {
    try {
      savePaxSnapshot(path, rows, now);
    } catch {
      // A snapshot that cannot be written must never break the live listing.
    }
    return { rows: [...rows], snapshotAt: null };
  }
  const snap = loadPaxSnapshot(path, now);
  if (!snap) return { rows: [...rows], snapshotAt: null };
  return { rows: [...snap.rows, ...rows], snapshotAt: snap.savedAt };
}
