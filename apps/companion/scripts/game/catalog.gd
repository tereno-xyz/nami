class_name Catalog
extends RefCounted
## Names and slots of every look, in tile order. Unlock rules live on the
## server (packages/dashboard/src/wardrobe.ts); ids must match.

const SLOTS := [["outfit", "OUTFIT", "衣装"], ["dye", "HAIR", ""], ["head", "HEAD", ""], ["face", "FACE", ""], ["back", "ARTIFACT", ""], ["pet", "PARTNER", ""], ["chest", "CHARM", ""], ["hair", "CLIP", ""]]
const ITEMS := {
	"fit-signal": ["outfit", "Street Signal"], "fit-ronin": ["outfit", "Night Ronin"], "fit-redsun": ["outfit", "Red Sun Haori"],
	"fit-idol": ["outfit", "Midnight Idol"], "fit-oni": ["outfit", "Gilded Oni"], "fit-zero": ["outfit", "Protocol Zero"],
	"dye-ember": ["dye", "Ember"], "dye-sakura": ["dye", "Sakura"], "dye-glacier": ["dye", "Glacier"], "dye-ultra": ["dye", "Ultraviolet"], "dye-gold": ["dye", "Gold leaf"], "dye-venom": ["dye", "Venom"],
	"ears-cat": ["head", "Cat ears"], "ears-fox": ["head", "Fox ears"], "horns-oni": ["head", "Oni horns"], "mask-kitsune": ["head", "Kitsune mask"], "halo-signal": ["head", "Signal halo"], "crown-core": ["head", "Core crown"],
	"visor-sentinel": ["face", "Sentinel visor"], "glasses-holo": ["face", "Holo glasses"],
	"art-redsun": ["back", "Red sun"], "art-katana": ["back", "Twin katana"], "art-talismans": ["back", "Talismans"], "art-wings": ["back", "Signal wings"],
	"pet-miojo": ["pet", "Miojo"], "pet-energy": ["pet", "Energy"], "pet-byte": ["pet", "Byte"], "pet-kit": ["pet", "Kit the fox"],
	"pin-tereno": ["chest", "Tereno pin"], "scarf-winter": ["chest", "Winter scarf"], "clip-star": ["hair", "Star clip"], "clip-base": ["hair", "Base charm"],
}
## Part of the 1024 art canvas a tile shows for each slot.
const FOCUS := {"outfit": Rect2(90, 500, 874, 524), "dye": Rect2(260, 0, 534, 500), "head": Rect2(250, -130, 554, 420), "face": Rect2(350, 230, 354, 200), "back": Rect2(-120, -260, 1290, 1180), "pet": Rect2(790, 690, 300, 340), "chest": Rect2(330, 500, 400, 330), "hair": Rect2(300, 100, 454, 240)}
