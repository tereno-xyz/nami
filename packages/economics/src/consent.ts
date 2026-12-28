import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Bump when the owner notice changes materially; owners must accept the new version. */
export const NAMI_NOTICE_VERSION = "2026-12-28.1";

export const NAMI_NOTICE_ACKS = [
  "not_advice",
  "may_be_wrong",
  "own_decisions",
  "jurisdiction",
  "adult",
] as const;

export type NamiNoticeAck = (typeof NAMI_NOTICE_ACKS)[number];

export const NAMI_NOTICE_ITEMS: ReadonlyArray<{ id: NamiNoticeAck; title: string; detail: string }> = [
  {
    id: "not_advice",
    title: "No advice",
    detail: "Nothing NAMI shows is investment, financial, legal or tax advice, or a recommendation to buy, sell or bet.",
  },
  {
    id: "may_be_wrong",
    title: "Checks can be wrong",
    detail: "Automated checks can miss risks or be out of date; a \"no red flags\" result is not a guarantee.",
  },
  {
    id: "own_decisions",
    title: "You decide",
    detail: "In practice mode NAMI opens and closes simulated trades by herself. Every paid check and signed quest submission needs your approval, and every real-money trade needs your own wallet's signature. You are responsible for any losses.",
  },
  {
    id: "jurisdiction",
    title: "Your country's rules",
    detail: "Crypto trading and some tokens are restricted in many places. You will only use NAMI where legal for you.",
  },
  {
    id: "adult",
    title: "Adults only",
    detail: "You are at least 18 (or the age of majority where you live).",
  },
];

export interface ConsentStatus {
  accepted: boolean;
  version: string;
  acceptedAt: string | null;
}

export function consentFilePath(homeDir: string): string {
  return join(homeDir, "consent.json");
}

export function readConsentStatus(homeDir: string): ConsentStatus {
  const file = consentFilePath(homeDir);
  try {
    if (existsSync(file)) {
      const c = JSON.parse(readFileSync(file, "utf8")) as {
        version?: string;
        acceptedAt?: string;
        acks?: unknown;
      };
      const acks = Array.isArray(c.acks) ? c.acks.map(String) : [];
      const hasAllAcks = NAMI_NOTICE_ACKS.every((a) => acks.includes(a));
      if (c.version === NAMI_NOTICE_VERSION && hasAllAcks) {
        return { accepted: true, version: NAMI_NOTICE_VERSION, acceptedAt: c.acceptedAt ?? null };
      }
    }
  } catch {
    // unreadable consent counts as not accepted
  }
  return { accepted: false, version: NAMI_NOTICE_VERSION, acceptedAt: null };
}

export function writeConsentRecord(
  homeDir: string,
  clientVersion: string,
  acks: readonly string[] = NAMI_NOTICE_ACKS,
): ConsentStatus {
  const missing = NAMI_NOTICE_ACKS.filter((a) => !acks.includes(a));
  if (missing.length > 0) {
    throw new Error(`Every item of the notice must be accepted (missing: ${missing.join(", ")}).`);
  }
  mkdirSync(homeDir, { recursive: true, mode: 0o700 });
  const acceptedAt = new Date().toISOString();
  const record = {
    version: NAMI_NOTICE_VERSION,
    acks: [...NAMI_NOTICE_ACKS],
    acceptedAt,
    client: clientVersion,
  };
  const file = consentFilePath(homeDir);
  const tmp = `${file}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  writeFileSync(tmp, JSON.stringify(record, null, 2) + "\n", { mode: 0o600 });
  chmodSync(tmp, 0o600);
  renameSync(tmp, file);
  return { accepted: true, version: NAMI_NOTICE_VERSION, acceptedAt };
}
