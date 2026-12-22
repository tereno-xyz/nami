import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { buildProgress, type ProgressRecord } from "../src/progress.js";
import { isShopItem, meetsUnlock, WARDROBE_CATALOG, WardrobeStore } from "../src/wardrobe.js";
import { ZeroLink } from "../src/zero.js";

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
      assert.deepEqual(first, ["pin-tereno", "fit-signal", "dye-ember"], "every NAMI starts with her hoodie, her red and the pin");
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

  it("NAMI Zero looks follow the cards: on while held, taken off when sold", () => {
    const dir = mkdtempSync(join(tmpdir(), "nami-wardrobe-"));
    try {
      const store = new WardrobeStore(join(dir, "wardrobe.json"));
      assert.equal(store.syncZero(false), false);
      assert.deepEqual(store.equip("outfit", "fit-zero"), { ok: false, error: "That item is still locked." });
      assert.equal(store.syncZero(true), true);
      assert.equal(store.syncZero(true), false, "nothing changes the second time");
      assert.deepEqual(store.equip("outfit", "fit-zero"), { ok: true });
      assert.equal(store.syncZero(false), true);
      assert.equal(store.equipped().outfit, undefined);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("the game and the server agree on every look", () => {
    const gd = readFileSync(new URL("../../../../apps/companion/scripts/game/catalog.gd", import.meta.url), "utf8");
    const game = [...gd.matchAll(/"([a-z]+-[a-z]+)": \["([a-z]+)"/g)].map((m) => `${m[1]}:${m[2]}`).sort();
    assert.deepEqual(game, WARDROBE_CATALOG.map((i) => `${i.id}:${i.slot}`).sort());
  });

  it("reads an unreachable chain as unknown, never as no cards", async () => {
    const wallet = "0x9e4e7de8172a7f513365ae3131fa3da7bff40410" as const;
    let fail = true;
    const link = new ZeroLink("http://rpc.invalid", async () => {
      if (fail) throw new Error("down");
      return [{ tokenId: "12", editionId: 1, serial: 7 }];
    });
    assert.equal((await link.view(null, 0)).status, "no_wallet");
    assert.equal((await link.view(wallet, 0)).status, "unreadable");
    fail = false;
    assert.equal((await link.view(wallet, 61_000)).owned.length, 1);
  });

  it("describes what each locked item needs", () => {
    const p = buildProgress([], record([]), today);
    const view = new WardrobeStore(join(tmpdir(), `nami-wd-${Date.now()}`, "w.json")).view(p);
    assert.equal(view.items.find((i) => i.id === "visor-sentinel")!.requirement, "Sentinel level 3");
    assert.equal(view.items.find((i) => i.id === "ears-fox")!.requirement, "7-day streak");
    assert.ok(WARDROBE_CATALOG.every((i) => typeof meetsUnlock(i, p) === "boolean"));
  });
  it("never unlocks shop looks by progress; only Tereno's ownership list does", () => {
    const dir = mkdtempSync(join(tmpdir(), "nami-wardrobe-"));
    try {
      const store = new WardrobeStore(join(dir, "wardrobe.json"));
      const maxed = buildProgress([], record(Array.from({ length: 400 }, (_, k) => new Date(Date.UTC(2025, 10, 1 + k)).toISOString().slice(0, 10))), today);
      const shopIds = WARDROBE_CATALOG.filter(isShopItem).map((i) => i.id);
      assert.ok(shopIds.length >= 4);
      for (const id of shopIds) assert.equal(meetsUnlock(WARDROBE_CATALOG.find((i) => i.id === id)!, maxed), false);
      const earned = store.unlockFrom(maxed).map((i) => i.id);
      assert.ok(earned.every((id) => !shopIds.includes(id)));
      assert.equal(store.equip("pet", "pet-kit").ok, false, "not bought yet");

      const granted = store.grantOwned(["pet-kit", "ears-cat", "made-up"]).map((i) => i.id);
      assert.deepEqual(granted, ["pet-kit"], "only shop looks can be granted, and only known ones");
      assert.deepEqual(store.grantOwned(["pet-kit"]), [], "granting twice is a no-op");
      assert.equal(store.equip("pet", "pet-kit").ok, true);

      const view = store.view(maxed, new Map([["scarf-winter", { priceUsd: 1.25, priceBrl: 6.9 }]]));
      const scarf = view.items.find((i) => i.id === "scarf-winter")!;
      assert.equal(scarf.source, "shop");
      assert.equal(scarf.priceUsd, 1.25, "Tereno's quote wins over the list price");
      assert.equal(scarf.priceBrl, 6.9);
      assert.equal(view.items.find((i) => i.id === "clip-base")!.priceUsd, 0.5, "list price as fallback");
      assert.equal(view.items.find((i) => i.id === "ears-cat")!.source, "earned");
      assert.equal(view.items.find((i) => i.id === "ears-cat")!.priceUsd, undefined, "earned looks have no price");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
