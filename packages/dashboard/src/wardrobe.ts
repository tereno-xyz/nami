import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { dirname } from "node:path";
import type { ProgressClass, ProgressView } from "./progress.js";

/**
 * NAMI's wardrobe: looks she earns by working, and looks from the shop.
 * Cosmetic only: an item never changes verdicts, limits, approvals, XP or
 * Trust. Earned looks cannot be bought; shop looks cannot be earned. The rule
 * is "you can buy looks, never Trust".
 *
 * Shop looks are sold by Tereno (fixed prices; ids shared with
 * tereno src/lib/nami-shop/shop.ts) and unlocked here only when Tereno lists
 * them as owned by NAMI's wallet. listPriceUsd is a fallback for display;
 * the price charged is the one Tereno quotes and the owner confirms.
 *
 * The art is drawn in code by both rigs (apps/companion nami_wardrobe.gd and
 * the console's canvas rig), keyed by item id.
 */

export type WardrobeSlot = "outfit" | "dye" | "back" | "head" | "face" | "hair" | "chest" | "pet";
export type WardrobeRarity = "common" | "rare" | "epic";

export interface WardrobeItem {
  id: string;
  name: string;
  slot: WardrobeSlot;
  rarity: WardrobeRarity;
  blurb: string;
  unlock: { level?: number; classLevel?: { cls: ProgressClass; level: number }; streakDays?: number; shop?: true; zero?: true };
  /** Drawn by the Godot game only (apps/companion nami_gear.gd); the console's canvas rig skips it. */
  gameOnly?: true;
  /** Shop looks only. */
  listPriceUsd?: number;
}

export const WARDROBE_CATALOG: readonly WardrobeItem[] = [
  { id: "pin-tereno", name: "Tereno pin", slot: "chest", rarity: "common", blurb: "Starter pin. Every NAMI gets one.", unlock: { level: 1 } },
  { id: "clip-star", name: "Star clip", slot: "hair", rarity: "common", blurb: "For her first level up.", unlock: { level: 2 } },
  { id: "ears-cat", name: "Cat ears", slot: "head", rarity: "rare", blurb: "Hears a rug pull coming.", unlock: { level: 3 } },
  { id: "ears-fox", name: "Fox ears", slot: "head", rarity: "rare", blurb: "Seven days on watch in a row.", unlock: { streakDays: 7 } },
  { id: "pet-byte", name: "Byte", slot: "pet", rarity: "epic", blurb: "A tiny drone that keeps her company.", unlock: { level: 4 } },
  { id: "visor-sentinel", name: "Sentinel visor", slot: "face", rarity: "epic", blurb: "For a Sentinel who has seen a few traps.", unlock: { classLevel: { cls: "sentinel", level: 3 } } },
  // Game looks. Same ids as apps/companion scripts/nami_gear.gd and scripts/game/catalog.gd.
  { id: "fit-signal", name: "Street Signal", slot: "outfit", rarity: "common", blurb: "The hoodie she woke up in.", unlock: { level: 1 }, gameOnly: true },
  { id: "dye-ember", name: "Ember", slot: "dye", rarity: "common", blurb: "Her own red.", unlock: { level: 1 }, gameOnly: true },
  { id: "dye-sakura", name: "Sakura", slot: "dye", rarity: "common", blurb: "Spring, on a night shift.", unlock: { level: 3 }, gameOnly: true },
  { id: "fit-redsun", name: "Red Sun Haori", slot: "outfit", rarity: "rare", blurb: "Waves, gold trim, and a knot that holds.", unlock: { level: 3 }, gameOnly: true },
  { id: "pet-miojo", name: "Miojo", slot: "pet", rarity: "rare", blurb: "Three minutes, tops.", unlock: { level: 3 }, gameOnly: true },
  { id: "dye-glacier", name: "Glacier", slot: "dye", rarity: "common", blurb: "Cold read.", unlock: { level: 4 }, gameOnly: true },
  { id: "dye-venom", name: "Venom", slot: "dye", rarity: "rare", blurb: "For those who read the small print.", unlock: { classLevel: { cls: "sentinel", level: 2 } }, gameOnly: true },
  { id: "art-talismans", name: "Talismans", slot: "back", rarity: "rare", blurb: "Seven seals, one per rule.", unlock: { classLevel: { cls: "sentinel", level: 2 } }, gameOnly: true },
  { id: "mask-kitsune", name: "Kitsune mask", slot: "head", rarity: "rare", blurb: "Worn sideways, for luck she does not need.", unlock: { classLevel: { cls: "worker", level: 2 } }, gameOnly: true },
  { id: "pet-energy", name: "Energy", slot: "pet", rarity: "rare", blurb: "Fully charged.", unlock: { classLevel: { cls: "worker", level: 3 } }, gameOnly: true },
  { id: "fit-ronin", name: "Night Ronin", slot: "outfit", rarity: "rare", blurb: "Armor for people who check first.", unlock: { classLevel: { cls: "bodyguard", level: 3 } }, gameOnly: true },
  { id: "art-katana", name: "Twin katana", slot: "back", rarity: "epic", blurb: "One for the rules, one for the exit.", unlock: { classLevel: { cls: "bodyguard", level: 4 } }, gameOnly: true },
  { id: "halo-signal", name: "Signal halo", slot: "head", rarity: "epic", blurb: "The network, listening back.", unlock: { classLevel: { cls: "sentinel", level: 4 } }, gameOnly: true },
  { id: "horns-oni", name: "Oni horns", slot: "head", rarity: "epic", blurb: "Only the patient grow them.", unlock: { level: 5 }, gameOnly: true },
  { id: "dye-ultra", name: "Ultraviolet", slot: "dye", rarity: "rare", blurb: "Fourteen days on watch.", unlock: { streakDays: 14 }, gameOnly: true },
  { id: "fit-idol", name: "Midnight Idol", slot: "outfit", rarity: "epic", blurb: "Fourteen nights, no encore missed.", unlock: { streakDays: 14 }, gameOnly: true },
  { id: "art-redsun", name: "Red sun", slot: "back", rarity: "epic", blurb: "It rises behind her.", unlock: { level: 6 }, gameOnly: true },
  { id: "dye-gold", name: "Gold leaf", slot: "dye", rarity: "epic", blurb: "Earned, strand by strand.", unlock: { level: 7 }, gameOnly: true },
  { id: "fit-oni", name: "Gilded Oni", slot: "outfit", rarity: "epic", blurb: "Fur, brocade and a mask that bites.", unlock: { level: 8 }, gameOnly: true },
  { id: "art-wings", name: "Signal wings", slot: "back", rarity: "epic", blurb: "Twelve blades of light.", unlock: { level: 10 }, gameOnly: true },
  { id: "fit-zero", name: "Protocol Zero", slot: "outfit", rarity: "epic", blurb: "For those who hold a NAMI Zero card.", unlock: { zero: true }, gameOnly: true },
  { id: "crown-core", name: "Core crown", slot: "head", rarity: "epic", blurb: "Seven shards of THE CORE.", unlock: { zero: true }, gameOnly: true },
  // Shop looks (Season 1). Same ids as Tereno's catalog.
  { id: "clip-base", name: "Base charm", slot: "hair", rarity: "common", blurb: "A small blue charm for her hair.", unlock: { shop: true }, listPriceUsd: 0.5 },
  { id: "scarf-winter", name: "Winter scarf", slot: "chest", rarity: "common", blurb: "For long night watches.", unlock: { shop: true }, listPriceUsd: 0.99 },
  { id: "glasses-holo", name: "Holo glasses", slot: "face", rarity: "rare", blurb: "Scan lines run while she checks.", unlock: { shop: true }, listPriceUsd: 1.99 },
  { id: "pet-kit", name: "Kit the fox", slot: "pet", rarity: "rare", blurb: "Perks his ears when she finds a trap.", unlock: { shop: true }, listPriceUsd: 2.99 },
];

export function isShopItem(item: WardrobeItem): boolean {
  return item.unlock.shop === true;
}

const SLOTS: readonly WardrobeSlot[] = ["outfit", "dye", "back", "head", "face", "hair", "chest", "pet"];

export interface WardrobeRecord {
  version: 1;
  unlocked: string[];
  equipped: Partial<Record<WardrobeSlot, string>>;
}

export interface WardrobeItemView extends WardrobeItem {
  unlocked: boolean;
  equipped: boolean;
  requirement: string;
  /** 0..100 toward the unlock, for locked items. */
  progressPct: number;
  /** "earned" or "shop". */
  source: "earned" | "shop";
  /** Shop looks: the price to show (Tereno's quote when known). */
  priceUsd?: number;
  priceBrl?: number;
}

export interface WardrobeView {
  items: WardrobeItemView[];
  equipped: Partial<Record<WardrobeSlot, string>>;
  slots: readonly WardrobeSlot[];
}

const CLASS_NAMES: Record<ProgressClass, string> = { sentinel: "Sentinel", bodyguard: "Bodyguard", worker: "Worker" };

function requirementText(item: WardrobeItem): string {
  const u = item.unlock;
  if (u.level) return u.level <= 1 ? "Starter" : `Level ${u.level}`;
  if (u.classLevel) return `${CLASS_NAMES[u.classLevel.cls]} level ${u.classLevel.level}`;
  if (u.streakDays) return `${u.streakDays}-day streak`;
  if (u.shop) return "Shop";
  if (u.zero) return "Hold a NAMI Zero card";
  return "Special";
}

function progressToward(item: WardrobeItem, p: ProgressView): number {
  const u = item.unlock;
  const pct = (have: number, need: number) => Math.max(0, Math.min(100, Math.round((have / need) * 100)));
  if (u.level) return pct(p.level, u.level);
  if (u.classLevel) return pct(p.classes.find((c) => c.id === u.classLevel!.cls)?.level ?? 1, u.classLevel.level);
  if (u.streakDays) return pct(p.streakDays, u.streakDays);
  return 0;
}

export function meetsUnlock(item: WardrobeItem, p: ProgressView): boolean {
  const u = item.unlock;
  // Shop looks are never earned by progress.
  if (u.shop || u.zero) return false;
  if (u.level && p.level < u.level) return false;
  if (u.classLevel && (p.classes.find((c) => c.id === u.classLevel!.cls)?.level ?? 1) < u.classLevel.level) return false;
  if (u.streakDays && p.streakDays < u.streakDays) return false;
  return true;
}

export class WardrobeStore {
  private record: WardrobeRecord;

  constructor(private readonly path: string) {
    this.record = this.load();
  }

  /** Unlocks what the progress now allows. Earned items stay earned. Returns the new ones. */
  unlockFrom(p: ProgressView): WardrobeItem[] {
    const fresh = WARDROBE_CATALOG.filter((i) => !this.record.unlocked.includes(i.id) && meetsUnlock(i, p));
    if (fresh.length === 0) return [];
    this.record.unlocked.push(...fresh.map((i) => i.id));
    // The starter pin is worn from day one.
    if (fresh.some((i) => i.id === "pin-tereno") && !this.record.equipped.chest) this.record.equipped.chest = "pin-tereno";
    this.save();
    return fresh;
  }

  /** Unlocks shop looks Tereno lists as owned by NAMI's wallet. Returns the new ones. */
  grantOwned(itemIds: readonly string[]): WardrobeItem[] {
    const owned = new Set(itemIds);
    const fresh = WARDROBE_CATALOG.filter((i) => isShopItem(i) && owned.has(i.id) && !this.record.unlocked.includes(i.id));
    if (fresh.length === 0) return [];
    this.record.unlocked.push(...fresh.map((i) => i.id));
    this.save();
    return fresh;
  }

  /**
   * NAMI Zero looks follow the cards: on while the owner holds one, off (and
   * taken off) once they do not. Call it only with a successful chain read.
   */
  syncZero(holdsCard: boolean): boolean {
    const ids = WARDROBE_CATALOG.filter((i) => i.unlock.zero).map((i) => i.id);
    const has = ids.every((id) => this.record.unlocked.includes(id));
    const any = ids.some((id) => this.record.unlocked.includes(id));
    if (holdsCard ? has : !any) return false;
    this.record.unlocked = this.record.unlocked.filter((id) => !ids.includes(id));
    if (holdsCard) this.record.unlocked.push(...ids);
    else for (const slot of SLOTS) if (ids.includes(this.record.equipped[slot] ?? "")) delete this.record.equipped[slot];
    this.save();
    return true;
  }

  /** Puts an unlocked item on, or clears a slot when itemId is null. */
  equip(slot: WardrobeSlot, itemId: string | null): { ok: true } | { ok: false; error: string } {
    if (!SLOTS.includes(slot)) return { ok: false, error: "Unknown slot." };
    if (itemId === null) {
      delete this.record.equipped[slot];
      this.save();
      return { ok: true };
    }
    const item = WARDROBE_CATALOG.find((i) => i.id === itemId);
    if (!item || item.slot !== slot) return { ok: false, error: "That item does not fit this slot." };
    if (!this.record.unlocked.includes(item.id)) return { ok: false, error: "That item is still locked." };
    this.record.equipped[slot] = item.id;
    this.save();
    return { ok: true };
  }

  equipped(): Partial<Record<WardrobeSlot, string>> {
    return { ...this.record.equipped };
  }

  view(p: ProgressView, quotes: ReadonlyMap<string, { priceUsd: number; priceBrl: number }> = new Map()): WardrobeView {
    return {
      slots: SLOTS,
      equipped: this.equipped(),
      items: WARDROBE_CATALOG.map((i) => {
        const unlocked = this.record.unlocked.includes(i.id);
        const quote = quotes.get(i.id);
        return {
          ...i,
          unlocked,
          equipped: this.record.equipped[i.slot] === i.id,
          requirement: requirementText(i),
          progressPct: unlocked ? 100 : progressToward(i, p),
          source: isShopItem(i) ? "shop" as const : "earned" as const,
          ...(isShopItem(i) ? { priceUsd: quote?.priceUsd ?? i.listPriceUsd, ...(quote ? { priceBrl: quote.priceBrl } : {}) } : {}),
        };
      }),
    };
  }

  private load(): WardrobeRecord {
    const empty: WardrobeRecord = { version: 1, unlocked: [], equipped: {} };
    if (!existsSync(this.path)) return empty;
    try {
      const raw = JSON.parse(readFileSync(this.path, "utf8")) as Partial<WardrobeRecord>;
      const known = new Set(WARDROBE_CATALOG.map((i) => i.id));
      const unlocked = Array.isArray(raw.unlocked) ? raw.unlocked.filter((id): id is string => typeof id === "string" && known.has(id)) : [];
      const equipped: WardrobeRecord["equipped"] = {};
      for (const slot of SLOTS) {
        const id = raw.equipped?.[slot];
        const item = WARDROBE_CATALOG.find((i) => i.id === id);
        if (item && item.slot === slot && unlocked.includes(item.id)) equipped[slot] = item.id;
      }
      return { version: 1, unlocked: [...new Set(unlocked)], equipped };
    } catch {
      return empty;
    }
  }

  private save(): void {
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 });
    const tmp = `${this.path}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.record, null, 2) + "\n", { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, this.path);
  }
}
