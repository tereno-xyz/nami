# NAMI Companion (Godot 4.3)

The living 2D rig for NAMI's bust, driven by real agent events.

## Why the neck no longer breaks

The old canvas rig (`packages/dashboard/src/ui.ts`) moved solid layers past each
other: the head slid up to 9 px while the torso followed 18 %, the head had its
own bob and breath, and it turned around the chin. The gap under the jaw showed
the background, so the head and neck split.

This rig follows four rules:

1. **Only bones move.** `Chest → Neck → Head → HairBack` in one `Skeleton2D`.
2. **Meshes bend.** Head, hair, torso and a painted neck underlay are `Polygon2D`
   grids skinned to the bones. Below the jawline, the head mesh is weighted to
   the chest, so the neck stays attached to the torso while the face turns.
3. **One breath.** Only the chest breathes; the head and hair inherit it.
4. **Springs, clamped.** A turn is split 40 % neck / 60 % head, clamped to ±6°.

## Run

```bash
cd apps/companion
godot --path .                      # connects to a running NAMI (~/.nami/companion.ws.json)
godot --path . -- --offline         # no server, for art and motion work
```

Keys: `1` calm · `2` working · `3` alert · `4` waiting · `5` happy · `6` sleep · `W` wave · `T` talk.
Looks: `O` and `P` try earned looks, `L` tries the Season 1 shop looks, `0` takes everything off.
Wardrobe art is drawn in code in `scripts/nami_wardrobe.gd` and must stay in step with
`drawWardrobeItem` in `packages/dashboard/src/ui.ts` (same texture-space shapes).
She follows the cursor.

## Visual regression sheet

```bash
xvfb-run -a godot --path . --rendering-driver opengl3 --resolution 520x640 -- --offline --capture /tmp/nami-cap
```

Writes 10 poses and 4 frames of a fast turn (`swing_*.png`). Check the neck in every frame before merging motion changes.

## Events

Desktop: authenticates on `/ws/companion` with the token in `$NAMI_HOME/companion.token`
(local socket only; the companion has no keys). Web export: the console page pushes events:

```js
window.addEventListener('nami-companion-ready', () => {
  window.namiCompanion.push(JSON.stringify(event)); // same shape as /ws/companion
  window.namiCompanion.look(x, y);                  // -1..1
});
```

## Art

`art/nami-bust-v1/` is generated. Rebuild it after changing the source layers:

```bash
tools/asset-pipeline/.venv/bin/python tools/asset-pipeline/build_godot_companion_assets.py
```

## In the web console (Full motion)

```bash
apps/companion/export-web.sh
```

Exports a single-threaded web build to `packages/dashboard/assets/companion-web/`
(git-ignored), served at `/companion-web/` from a fixed file list, with a CSP that
allows WebAssembly but not `eval`, and framing only by the console.

Settings → Motion offers three levels, saved in the browser:

| Level | What runs |
| :--- | :--- |
| Full | This Godot rig in a same-origin iframe. The console sends it the pose it computes (`{type: "pose", mood, expression, gesture, talkSeconds}`) and the cursor (`look`). |
| Light | The console's canvas rig, which follows the same rules: bone chain, one breath, jaw split, `neck_underlay.png`. |
| Still | One calm pose per mood. Default when the OS asks for reduced motion. |

If the export is missing or fails to start within 20 s, the console stays on Light.

The web template needs only `web_nothreads_release.zip` in
`~/.local/share/godot/export_templates/4.3.stable/`.

## Next

- Bone slots for wardrobe items and pets (Wardrobe tab).
- Re-cut source art with the neck painted on the torso layer, to retire the generated underlay.
- A smaller custom web template (2D only), to cut the ~8 MB gzip engine download.
