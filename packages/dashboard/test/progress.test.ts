import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { LedgerEntry } from "@tereno/nami-economics";
import { buildProgress, levelForXp, ProgressStore, streakFrom, XP_RULES, xpForLevel } from "../src/progress.js";

const check = (at: string): LedgerEntry => ({
  type: "capability_spend",
  at,
  capabilityId: "token.launch.guard",
  subject: "0x1111111111111111111111111111111111111111",
  cacheStatus: "hit",
  rail: "credit",
  listPriceUsd: 0.01,
  netPaidUsd: 0.01,
  creditAppliedUsd: 0,
});

describe("XP and levels", () => {
  it("uses a growing level curve", () => {
    assert.deepEqual([1, 2, 3, 4, 5].map(xpForLevel), [0, 100, 300, 600, 1000]);
    assert.equal(levelForXp(0), 1);
    assert.equal(levelForXp(99), 1);
    assert.equal(levelForXp(100), 2);
    assert.equal(levelForXp(1000), 5);
  });

  it("counts only real work, and spending more never levels faster", () => {
    const entries: LedgerEntry[] = [];
    for (let i = 0; i < 25; i++) entries.push(check(`2026-12-07T10:${String(i).padStart(2, "0")}:00Z`));
    entries.push({ type: "credit_earned", at: "2026-12-07T11:00:00Z", source: "quest_day_zero", amountUsd: 0.02 });
    entries.push({ type: "credit_earned", at: "2026-12-07T11:05:00Z", source: "reuse_dividend", amountUsd: 0.002 });
    entries.push({ type: "llm_spend", at: "2026-12-07T11:06:00Z", provider: "x", model: "y", inputTokens: 1, outputTokens: 1, estimatedCostUsd: 0.01 });
    const record = {
      version: 1 as const,
      activeDays: ["2026-12-06", "2026-12-07"],
      flagged: {
        "0x2222222222222222222222222222222222222222": { at: "2026-12-07T09:00:00Z", verdict: "block" as const },
        "0x3333333333333333333333333333333333333333": { at: "2026-12-07T09:00:00Z", verdict: "review" as const },
      },
      announcedLevel: 1,
    };
    const p = buildProgress(entries, record, new Date("2026-12-07T12:00:00Z"));
    const bodyguard = p.classes.find((c) => c.id === "bodyguard")!;
    assert.equal(bodyguard.xp, XP_RULES.checkDailyLimit * XP_RULES.checkRun, "only the first checks of a day earn XP");
    assert.equal(p.classes.find((c) => c.id === "worker")!.xp, XP_RULES.questVerified + XP_RULES.reuseDividend);
    assert.equal(p.classes.find((c) => c.id === "sentinel")!.xp, XP_RULES.launchFlaggedBlock + XP_RULES.launchFlaggedReview);
    assert.equal(p.xp, 100 + 25 + 20 + 2 * XP_RULES.dayOnWatch);
    assert.equal(p.level, 2);
    assert.equal(p.mainClass, "bodyguard");
    assert.equal(p.streakDays, 2);
    assert.equal(p.lines.reduce((a, l) => a + l.xp, 0), p.xp);
  });

  it("keeps a streak through the current day and breaks it after a missed day", () => {
    assert.equal(streakFrom(["2026-12-05", "2026-12-06"], "2026-12-07"), 2);
    assert.equal(streakFrom(["2026-12-04", "2026-12-06", "2026-12-07"], "2026-12-07"), 2);
    assert.equal(streakFrom(["2026-12-04"], "2026-12-07"), 0);
  });

  it("stores its record privately, dedupes findings, and announces each level once", () => {
    const dir = mkdtempSync(join(tmpdir(), "nami-progress-"));
    try {
      const path = join(dir, "progress.json");
      const store = new ProgressStore(path);
      assert.equal(store.markActive(new Date("2026-12-07T10:00:00Z")), true);
      assert.equal(store.markActive(new Date("2026-12-07T20:00:00Z")), false);
      const launch = { subject: "0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", verdict: "block" };
      assert.equal(store.recordFlagged([launch, { subject: "not-an-address", verdict: "block" }, { subject: "0x" + "b".repeat(40), verdict: "allow" }]), true);
      assert.equal(store.recordFlagged([launch]), false);
      assert.equal(Object.keys(store.get().flagged).length, 1);
      assert.equal(store.takeLevelUp(1), null);
      assert.equal(store.takeLevelUp(2), 2);
      assert.equal(store.takeLevelUp(2), null);
      assert.equal(statSync(path).mode & 0o777, 0o600);
      const reloaded = new ProgressStore(path);
      assert.equal(reloaded.get().announcedLevel, 2);
      assert.deepEqual(reloaded.get().activeDays, ["2026-12-07"]);
      assert.ok(readFileSync(path, "utf8").includes("0xaaaaaaaa"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
