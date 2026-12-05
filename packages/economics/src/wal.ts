import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  closeSync,
  constants as fsConstants,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeSync,
} from "node:fs";
import { join } from "node:path";
import type { Address } from "viem";
import type { PendingPaymentEnvelope } from "./types.js";

function atomicWritePrivateJson(target: string, data: unknown): void {
  const tmpPath = `${target}.${process.pid}.${randomBytes(8).toString("hex")}.tmp`;
  const flags =
    fsConstants.O_WRONLY |
    fsConstants.O_CREAT |
    fsConstants.O_EXCL |
    (typeof fsConstants.O_NOFOLLOW === "number" ? fsConstants.O_NOFOLLOW : 0);
  let fd: number | null = null;
  try {
    fd = openSync(tmpPath, flags, 0o600);
    writeSync(fd, JSON.stringify(data, null, 2) + "\n", 0, "utf8");
    fsyncSync(fd);
    closeSync(fd);
    fd = null;
    renameSync(tmpPath, target);
  } catch (err) {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // ignore close error
      }
    }
    try {
      unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

/**
 * Crash-safe Write-Ahead Log (WAL) for signed x402 EIP-3009 payment envelopes.
 *
 * Per Tereno's `docs/X402-DIRECT-RELIABILITY.md`, an agent MUST persist the
 * signed PAYMENT-SIGNATURE before transmitting it and replay the exact same
 * signature on timeout / 503 recovery_pending — never signing a second transfer.
 * Files are written atomically with 0600 permissions and signatures are never logged.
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
    atomicWritePrivateJson(target, envelope);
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
    atomicWritePrivateJson(target, updated);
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
    atomicWritePrivateJson(target, updated);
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
