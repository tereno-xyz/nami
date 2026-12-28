# NAMI: the game

One Godot build with two faces. `/play` runs the game (`--game`); the console embeds the companion.
`?title=1` is the login backdrop. The login form itself stays native HTML, so password managers,
wallets and Google sign-in keep working.

## The job
NAMI helps one person make better calls in prediction markets and earn from verified work.
Each screen has one next action.

| Loop | Steps | What it pays |
| --- | --- | --- |
| Predict | Scout, Check, Call, Seal | discipline XP and a record of how sure you were |
| Work | Pick, Read, Sign | Tereno credit, Worker XP, Trust |
| Style | Earn, Try on, Wear | looks only |

The loops feed each other: free checks run out, a contract earns credit for more.

## Rules of the design
- XP rewards checking first and staying inside limits. It never rewards size or frequency.
- No loot boxes, no countdown pressure, no paid power. Looks never change a check, a limit or Trust.
- A failed check says NO VERDICT. The practice call stays possible and is logged as unchecked.
- A DANGER verdict cannot be sealed.
- Holding the seal button is the owner's approval. The client compares the parked order with the one
  shown and asks again if anything differs. Paid checks and signatures always get their own card.

## Wardrobe
Slots: outfit, dye, back (artifacts), head, face, hair, chest, pet (partners).
A look lives in four places with the same id: `scripts/nami_gear.gd` (drawing),
`scripts/game/catalog.gd` (name), `packages/dashboard/src/wardrobe.ts` (unlock rule), and, for shop
items only, Tereno `shop.ts`. `wardrobe.test.ts` fails if the catalog and the server disagree.
Cloth and hair colours come from `art/nami-bust-v1/dye_mask.png` and `shaders/nami_look.gdshader`.

## NAMI Zero
`GET /api/zero` reads the owner's NamiCards on Base (read-only). Any card unlocks Protocol Zero and
the Core crown; they come off when the last card leaves the wallet. If the chain cannot be read,
nothing changes. The wallet comes from the NAMI Cloud login, or `NAMI_OWNER_WALLET` locally.

## Check your changes
- `godot --path . -- --offline --lookbook <dir>` renders the outfits.
- `godot --path . scenes/game.tscn -- --screen predict --do seal --shot out.png` renders one screen.
- `./export-web.sh` builds the web version into the dashboard.
