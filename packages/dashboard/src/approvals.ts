import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";

/**
 * Owner approval queue ("Needs you").
 *
 * Anything that spends USDC, signs with a wallet, or opens a trade is parked
 * here first. Only the local owner (127.0.0.1 dashboard) can approve; an
 * approval executes the exact payload that was shown, once, and expires.
 */

export type ApprovalKind = "paid_check" | "quest_submit" | "paper_order";
export type ApprovalStatus = "pending" | "approved" | "rejected" | "expired" | "executed" | "failed";

export interface ApprovalRecord {
  id: string;
  kind: ApprovalKind;
  title: string;
  detail: string;
  /** Maximum USDC this action can spend (0 for credit-only or practice actions). */
  amountUsd: number;
  /** Practice size for paper orders (never real money). */
  practiceUsd?: number;
  createdAt: string;
  expiresAt: string;
  status: ApprovalStatus;
  decidedAt?: string;
  payload: Record<string, unknown>;
  result?: unknown;
  error?: string;
}

const TTL_MS = 15 * 60_000;
const KEEP = 40;

export class ApprovalQueue {
  private items: ApprovalRecord[] = [];

  constructor(private readonly filePath: string) {
    if (existsSync(filePath)) {
      try {
        const raw = JSON.parse(readFileSync(filePath, "utf8")) as { items?: ApprovalRecord[] };
        if (Array.isArray(raw.items)) {
          this.items = raw.items.filter((i) => i && typeof i.id === "string" && /^[0-9a-f-]{36}$/i.test(i.id));
        }
      } catch {
        this.items = [];
      }
    }
    this.expire();
  }

  private save(): void {
    mkdirSync(dirname(this.filePath), { recursive: true, mode: 0o700 });
    const tmp = `${this.filePath}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
    writeFileSync(tmp, JSON.stringify({ version: 1, items: this.items.slice(0, KEEP) }, null, 2) + "\n", { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, this.filePath);
  }

  private expire(): void {
    const now = Date.now();
    let changed = false;
    for (const it of this.items) {
      if (it.status === "pending" && Date.parse(it.expiresAt) <= now) {
        it.status = "expired";
        changed = true;
      }
    }
    if (changed) this.save();
  }

  create(input: Omit<ApprovalRecord, "id" | "createdAt" | "expiresAt" | "status">): ApprovalRecord {
    const now = Date.now();
    const rec: ApprovalRecord = {
      ...input,
      id: randomUUID(),
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + TTL_MS).toISOString(),
      status: "pending",
    };
    this.items.unshift(rec);
    this.items = this.items.slice(0, KEEP);
    this.save();
    return rec;
  }

  list(): { pending: ApprovalRecord[]; recent: ApprovalRecord[] } {
    this.expire();
    const strip = (r: ApprovalRecord) => ({ ...r, payload: { ...r.payload } });
    return {
      pending: this.items.filter((i) => i.status === "pending").map(strip),
      recent: this.items.filter((i) => i.status !== "pending").slice(0, 12).map(strip),
    };
  }

  /** Atomically claims a pending approval for a decision; returns null if it is gone, decided or expired. */
  take(id: string, decision: "approve" | "reject"): ApprovalRecord | null {
    this.expire();
    const rec = this.items.find((i) => i.id === id);
    if (!rec || rec.status !== "pending") return null;
    rec.status = decision === "approve" ? "approved" : "rejected";
    rec.decidedAt = new Date().toISOString();
    this.save();
    return rec;
  }

  finish(id: string, outcome: { ok: true; result: unknown } | { ok: false; error: string }): ApprovalRecord | null {
    const rec = this.items.find((i) => i.id === id);
    if (!rec) return null;
    if (outcome.ok) {
      rec.status = "executed";
      rec.result = outcome.result;
    } else {
      rec.status = "failed";
      rec.error = outcome.error;
    }
    this.save();
    return rec;
  }
}
