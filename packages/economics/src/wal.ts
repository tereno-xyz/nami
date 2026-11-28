import { createHash, randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Address } from "viem";
import type { PendingPaymentEnvelope } from "./types.js";

/**
 * Crash-safe Write-Ahead Log (WAL) for signed x402 EIP-3009 payment envelopes.
 *
 * Per Tereno's `docs/X402-DIRECT-RELIABILITY.md`, an agent MUST persist the
 * signed PAYMENT-SIGNATURE before transmitting it and replay the exact same
 * signature on timeout / 503 recovery_pending — never signing a second transfer.
 * Files are written with 0600 permissions and signatures are never logged.
 */
export class PaymentWal {
  constructor(private readonly walDir: string) {
    mkdirSync(this.walDir, { recursive: true, mode: 0o700 });
  }

  private filePath(id: string): string {
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(id)) {
      throw new Error("Invalid WAL envelope id");
    }
    return join(this.walDir, `${id}.json`);
  }

  static hashBody(body?: string | null): string {
    return createHash("sha256").update(body ?? "").digest("hex");
  }

  recordPending(input: {
    method: "GET" | "POST";
    url: string;
    body?: string | null;
    wallet: Address;
    amountUsd: number;
    paymentSignatureHeader: string;
    priceValidUntil?: string;
  }): PendingPaymentEnvelope {
    const nowIso = new Date().toISOString();
    const envelope: PendingPaymentEnvelope = {
      id: randomUUID(),
      createdAt: nowIso,
      updatedAt: nowIso,
      method: input.method,
      url: input.url,
      bodyHash: PaymentWal.hashBody(input.body),
      wallet: input.wallet,
      amountUsd: input.amountUsd,
      paymentSignatureHeader: input.paymentSignatureHeader,
      priceValidUntil: input.priceValidUntil,
      status: "pending",
    };

    const target = this.filePath(envelope.id);
    writeFileSync(target, JSON.stringify(envelope, null, 2) + "\n", { mode: 0o600 });
    chmodSync(target, 0o600);
    return envelope;
  }

  markSettled(id: string, receiptId?: string): PendingPaymentEnvelope {
    const existing = this.get(id);
    if (!existing) throw new Error(`WAL envelope ${id} not found`);
    const updated: PendingPaymentEnvelope = {
      ...existing,
      status: "settled",
      receiptId,
      // Scrub signature after confirmed settlement to minimize secret lifetime on disk
      paymentSignatureHeader: "[SETTLED_SCRUBBED]",
      updatedAt: new Date().toISOString(),
    };
    const target = this.filePath(id);
    writeFileSync(target, JSON.stringify(updated, null, 2) + "\n", { mode: 0o600 });
    chmodSync(target, 0o600);
    return updated;
  }

  markAborted(id: string): PendingPaymentEnvelope {
    const existing = this.get(id);
    if (!existing) throw new Error(`WAL envelope ${id} not found`);
    const updated: PendingPaymentEnvelope = {
      ...existing,
      status: "aborted",
      paymentSignatureHeader: "[ABORTED_SCRUBBED]",
      updatedAt: new Date().toISOString(),
    };
    const target = this.filePath(id);
    writeFileSync(target, JSON.stringify(updated, null, 2) + "\n", { mode: 0o600 });
    chmodSync(target, 0o600);
    return updated;
  }

  get(id: string): PendingPaymentEnvelope | null {
    const target = this.filePath(id);
    if (!existsSync(target)) return null;
    return JSON.parse(readFileSync(target, "utf8")) as PendingPaymentEnvelope;
  }

  listPending(): PendingPaymentEnvelope[] {
    if (!existsSync(this.walDir)) return [];
    const results: PendingPaymentEnvelope[] = [];
    for (const file of readdirSync(this.walDir)) {
      if (!file.endsWith(".json")) continue;
      try {
        const record = JSON.parse(readFileSync(join(this.walDir, file), "utf8")) as PendingPaymentEnvelope;
        if (record.status === "pending") results.push(record);
      } catch {
        // Ignore malformed files
      }
    }
    return results.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
}
