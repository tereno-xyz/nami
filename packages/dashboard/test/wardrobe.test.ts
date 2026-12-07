import assert from "node:assert/strict";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { buildProgress, type ProgressRecord } from "../src/progress.js";
import { meetsUnlock, WARDROBE_CATALOG, WardrobeStore } from "../src/wardrobe.js";

const record = (days: string[]): ProgressRecord => ({ version: 1, activeDays: days, flagged: {}, announcedLevel: 1 });
const today = new Date("2026-12-07T12:00:00Z");

describe("wardrobe", () => {
  it("unlocks by progress, keeps what was earned, and only lets unlocked items be worn", () => {
    const dir = mkdtempSync(join(tmpdir(), "nami-wardrobe-"));
    try {
      const path = join(dir, "wardrobe.json");
      const store = new WardrobeStore(path);
      const fresh = buildProgress([], record([]), today);
      const first = store.unlockFrom(fresh).map((i) => i.id);
      assert.deepEqual(first, ["pin-tereno"]);
      assert.equal(store.equipped().chest, "pin-tereno", "the starter pin is worn from day one");
      assert.deepEqual(store.unlockFrom(fresh), []);

      assert.deepEqual(store.equip("head", "ears-cat"), { ok: false, error: "That item is still locked." });
      assert.deepEqual(store.equip("face", "pin-tereno"), { ok: false, error: "That item does not fit this slot." });

      // Seven days on watch in a row: level 2 (175 XP) unlocks the star clip, the streak unlocks fox ears.
      const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"];
      const week = buildProgress([], record(days), today);
      const unlocked = store.unlockFrom(week).map((i) => i.id).sort();
      assert.deepEqual(unlocked, ["clip-star", "ears-fox"]);
      assert.deepEqual(store.equip("head", "ears-fox"), { ok: true });

      // A broken streak does not take the ears back.
      assert.deepEqual(store.unlockFrom(buildProgress([], record(["2026-12-01"]), today)), []);
      const reloaded = new WardrobeStore(path);
      assert.equal(reloaded.equipped().head, "ears-fox");
      assert.equal(reloaded.view(week).items.find((i) => i.id === "ears-fox")!.unlocked, true);
      assert.equal(statSync(path).mode & 0o777, 0o600);
      assert.deepEqual(store.equip("head", null), { ok: true });
      assert.equal(store.equipped().head, undefined);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("drops tampered records: unknown items and locked items cannot be worn", () => {
    const dir = mkdtempSync(join(tmpdir(), "nami-wardrobe-"));
    try {
      const path = join(dir, "wardrobe.json");
      writeFileSync(path, JSON.stringify({ version: 1, unlocked: ["pin-tereno", "crown-gold"], equipped: { head: "ears-cat", chest: "pin-tereno", pet: "crown-gold" } }));
      const store = new WardrobeStore(path);
      assert.deepEqual(store.equipped(), { chest: "pin-tereno" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("describes what each locked item needs", () => {
    const p = buildProgress([], record([]), today);
    const view = new WardrobeStore(join(tmpdir(), `nami-wd-${Date.now()}`, "w.json")).view(p);
    assert.equal(view.items.find((i) => i.id === "visor-sentinel")!.requirement, "Sentinel level 3");
    assert.equal(view.items.find((i) => i.id === "ears-fox")!.requirement, "7-day streak");
    assert.ok(WARDROBE_CATALOG.every((i) => typeof meetsUnlock(i, p) === "boolean"));
  });
});
