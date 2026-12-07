#!/usr/bin/env python3
"""Build the art folder of the Godot companion (apps/companion) from nami-bust-v1.

What it does:
  1. Copies the nami-bust-v1 layers and rig.json into apps/companion/art/nami-bust-v1/.
  2. Paints `neck_underlay.png`: neck skin extended upward under the jaw, and
     writes it next to the source textures too, for the console's canvas rig.

Why the underlay exists: `torso.png` is empty under the chin (the face was cut
out of it). When the head turns, any gap between the jaw and the torso showed
the background, which read as a broken neck. The underlay is drawn below the
torso and the head, so a turning head always has skin behind its jaw.

Usage (from the repo root):
  tools/asset-pipeline/.venv/bin/python tools/asset-pipeline/build_godot_companion_assets.py
"""
from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets" / "characters" / "nami-bust-v1"
DST = ROOT / "apps" / "companion" / "art" / "nami-bust-v1"
# The console's canvas rig (Light motion) uses the underlay too.
CONSOLE_TEXTURES = [
    SRC / "textures",
    ROOT / "packages" / "dashboard" / "assets" / "characters" / "nami-bust-v1" / "textures",
]

LAYERS = [
    "hair_back", "torso", "head", "bangs_front", "iris_l", "iris_r",
    "eyes_closed", "eyes_happy", "eyes_wink", "mouth_neutral",
]

# Area under the jaw that the underlay covers (texture px, 1024 canvas).
NECK_X0, NECK_X1 = 452, 590
NECK_TOP = 380          # well above the jaw: hidden by the face when at rest
SEARCH_Y0, SEARCH_Y1 = 400, 560
FALLBACK_SKIN = (236, 170, 150)


def is_skin(rgb: np.ndarray) -> bool:
    r, g, b = (int(v) for v in rgb[:3])
    return r > 150 and r > g + 25 and g > b - 10


def neck_skin_color(arr: np.ndarray) -> np.ndarray:
    """Median skin tone of the visible neck in the torso layer."""
    region = arr[SEARCH_Y0:SEARCH_Y1, NECK_X0:NECK_X1]
    px = region[region[..., 3] > 235][:, :3]
    skin = np.array([c for c in px if is_skin(c)])
    if len(skin) < 50:
        return np.array(FALLBACK_SKIN, dtype=np.float64)
    return np.median(skin, axis=0)


def build_underlay(torso: Image.Image) -> Image.Image:
    arr = np.asarray(torso.convert("RGBA"))
    color = neck_skin_color(arr)
    out = np.zeros_like(arr)
    for x in range(NECK_X0, NECK_X1):
        top = SEARCH_Y1
        for y in range(SEARCH_Y0, SEARCH_Y1):
            if arr[y, x, 3] > 235:
                top = y
                break
        # Fill down to a little below the torso's first solid row, so the two
        # layers overlap instead of touching edge to edge.
        out[NECK_TOP : min(top + 6, 1024), x, :3] = color.astype(np.uint8)
        out[NECK_TOP : min(top + 6, 1024), x, 3] = 255

    underlay = Image.fromarray(out, "RGBA")
    # Soft trapezoid mask so the sides never show past the neck outline.
    mask = Image.new("L", underlay.size, 0)
    ImageDraw.Draw(mask).polygon(
        [(NECK_X0 + 14, NECK_TOP), (NECK_X1 - 14, NECK_TOP), (NECK_X1 - 4, 540), (NECK_X0 + 4, 540)],
        fill=255,
    )
    mask = mask.filter(ImageFilter.GaussianBlur(3))
    alpha = np.minimum(np.asarray(underlay.getchannel("A")), np.asarray(mask))
    # Shade: the neck is darker right under the jaw, like the original art.
    rgb = np.asarray(underlay.convert("RGB")).astype(np.float64)
    ys = np.arange(1024, dtype=np.float64)[:, None]
    shade = np.clip((ys - NECK_TOP) / (500 - NECK_TOP), 0, 1)  # 0 at top, 1 lower
    factor = 0.78 + 0.22 * shade
    rgb = np.clip(rgb * factor[..., None], 0, 255).astype(np.uint8)
    result = Image.fromarray(rgb, "RGB").convert("RGBA")
    result.putalpha(Image.fromarray(alpha.astype(np.uint8), "L"))
    return result


def register_in_manifest(manifest_path: Path, rel: str) -> None:
    """Keep the character package manifest's checksums in step with the new layer."""
    if not manifest_path.exists():
        return
    manifest = json.loads(manifest_path.read_text())
    sums = manifest.setdefault("checksumsSha256", {})
    sums[rel] = hashlib.sha256((manifest_path.parent / rel).read_bytes()).hexdigest()
    manifest["checksumsSha256"] = dict(sorted(sums.items()))
    manifest["fileCount"] = len(manifest["checksumsSha256"])
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")


def main() -> None:
    DST.mkdir(parents=True, exist_ok=True)
    for name in LAYERS:
        shutil.copyfile(SRC / "textures" / f"{name}.png", DST / f"{name}.png")
    shutil.copyfile(SRC / "rig.json", DST / "rig.json")
    shutil.copyfile(SRC / "LICENSE", DST / "LICENSE")
    underlay = build_underlay(Image.open(SRC / "textures" / "torso.png"))
    underlay.save(DST / "neck_underlay.png")
    for folder in CONSOLE_TEXTURES:
        underlay.save(folder / "neck_underlay.png")
        register_in_manifest(folder.parent / "manifest.json", "textures/neck_underlay.png")
    print(f"wrote {len(LAYERS) + 1} layers to {DST.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
