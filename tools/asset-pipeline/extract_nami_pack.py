#!/usr/bin/env python3
"""
NAMI Character Asset Extraction Pipeline (Open Character Format v1.0)

Extracts modular transparent PNG layers from the prototype asset sheet
(`assets/source/nami-asset-pack-v1.png`), removes baked checkerboard and
white card backgrounds, synthesizes rig-ready helpers (`face_clean.png`,
`leg_l.png`, `leg_r.png`), normalizes pivots/anchors against the Master
Reference silhouette, exports an engine-independent `.nami` directory
package at `assets/characters/nami-default/`, renders an assembled visual
preview, and produces an honest QA report.
"""

from __future__ import annotations

import hashlib
import json
import math
import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parents[2]
SOURCE_SHEET = REPO_ROOT / "assets" / "source" / "nami-asset-pack-v1.png"
CHAR_LICENSE = REPO_ROOT / "assets" / "CHARACTER-LICENSE.md"
OUT_DIR = REPO_ROOT / "assets" / "characters" / "nami-default"

CANVAS_W = 512
CANVAS_H = 1024


@dataclass
class ExtractedAsset:
    slot: str
    rel_path: str
    width: int
    height: int
    fg_pixels: int
    quality_flag: str
    notes: str = ""


def remove_baked_bg(
    crop_bgr: np.ndarray,
    *,
    sat_thresh: int = 24,
    val_thresh: int = 205,
    erode_halo: bool = True,
    remove_interior_bg: bool = False,
) -> np.ndarray:
    """
    Removes baked checkerboard/white card backgrounds using border-seeded
    flood-fill so white/light pixels INSIDE dark anime outlines (eyes,
    sneakers, white jacket, barcode stripes) are preserved intact.
    When `remove_interior_bg=True`, also removes neutral bright holes inside
    hair loops, headphone arches, or between pant legs.
    """
    h, w = crop_bgr.shape[:2]
    hsv = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2HSV)
    s = hsv[:, :, 1]
    v = hsv[:, :, 2]

    # Candidate background pixels: light neutral gray/white (checkerboard tiles ~225-255)
    bg_cand = (s <= sat_thresh) & (v >= val_thresh)

    # Pad by 1px with True so border flood-fill connects all exterior bg regions
    padded = np.pad(bg_cand.astype(np.uint8), 1, mode="constant", constant_values=1)
    ff_mask = np.zeros((h + 4, w + 4), np.uint8)
    cv2.floodFill(padded, ff_mask, (0, 0), 2)
    exterior_bg = padded[1:-1, 1:-1] == 2

    if remove_interior_bg:
        # Remove neutral bright enclosed regions (checkerboard inside hair curls / headphone arch / between legs)
        interior_cand = (s <= 18) & (v >= 216) & (~exterior_bg)
        num, labels, stats, _ = cv2.connectedComponentsWithStats(interior_cand.astype(np.uint8))
        for i in range(1, num):
            if stats[i, cv2.CC_STAT_AREA] >= 10:
                exterior_bg = exterior_bg | (labels == i)

    alpha = np.where(exterior_bg, 0, 255).astype(np.uint8)

    if erode_halo:
        # Softly clean 1px bright neutral fringe touching transparent exterior
        kernel = np.ones((3, 3), np.uint8)
        dilated_bg = cv2.dilate(exterior_bg.astype(np.uint8), kernel, iterations=1) > 0
        fringe = dilated_bg & (~exterior_bg) & (s <= sat_thresh + 10) & (v >= val_thresh - 12)
        alpha = np.where(fringe, 0, alpha).astype(np.uint8)

    rgba = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2BGRA)
    rgba[:, :, 3] = alpha
    return rgba


def trim_rgba(rgba: np.ndarray, pad: int = 4) -> np.ndarray:
    ys, xs = np.where(rgba[:, :, 3] > 16)
    if len(xs) == 0 or len(ys) == 0:
        return rgba
    x0 = max(0, int(xs.min()) - pad)
    y0 = max(0, int(ys.min()) - pad)
    x1 = min(rgba.shape[1], int(xs.max()) + 1 + pad)
    y1 = min(rgba.shape[0], int(ys.max()) + 1 + pad)
    return rgba[y0:y1, x0:x1]


def drop_bottom_text_band(rgba: np.ndarray, max_text_height: int = 20) -> np.ndarray:
    """
    Detects disconnected label text sitting near the bottom of an extracted
    slot and masks it out so filenames like `head_base.png` never leak into sprites.
    """
    h, w = rgba.shape[:2]
    if h <= max_text_height + 10:
        return rgba
    alpha_bin = (rgba[:, :, 3] > 20).astype(np.uint8)
    # Project alpha horizontally to find clean horizontal gap above text labels
    row_counts = alpha_bin.sum(axis=1)
    # Search upward from bottom for a zero/near-zero gap separating label from artwork
    for y in range(h - 4, max(int(h * 0.55), h - max_text_height - 14), -1):
        if row_counts[y] <= max(1, int(w * 0.015)):
            below = row_counts[y + 1 :].sum()
            above = row_counts[:y].sum()
            if below > 0 and above > below * 1.4:
                cleaned = rgba.copy()
                cleaned[y:, :, 3] = 0
                return trim_rgba(cleaned, pad=3)
    return rgba


def save_bgra_png(bgra: np.ndarray, dest: Path) -> tuple[int, int, int]:
    dest.parent.mkdir(parents=True, exist_ok=True)
    rgba = cv2.cvtColor(bgra, cv2.COLOR_BGRA2RGBA)
    Image.fromarray(rgba, mode="RGBA").save(dest, optimize=True)
    fg = int((bgra[:, :, 3] > 20).sum())
    return int(bgra.shape[1]), int(bgra.shape[0]), fg


def extract_slot(
    sheet: np.ndarray,
    box: tuple[int, int, int, int],
    *,
    sat_thresh: int = 24,
    val_thresh: int = 205,
    strip_text: bool = True,
    remove_interior_bg: bool = False,
) -> np.ndarray:
    x0, y0, x1, y1 = box
    crop = sheet[y0:y1, x0:x1]
    bgra = remove_baked_bg(
        crop,
        sat_thresh=sat_thresh,
        val_thresh=val_thresh,
        remove_interior_bg=remove_interior_bg,
    )
    if strip_text:
        bgra = drop_bottom_text_band(bgra)
    return trim_rgba(bgra, pad=3)


def make_clean_face(face_bgra: np.ndarray) -> np.ndarray:
    """
    Creates an eyeless `face_clean.png` by inpainting the eye/brow region
    with sampled skin tones so animated eyes/eyelids/brows render cleanly
    without baked eyes showing underneath.
    """
    h, w = face_bgra.shape[:2]
    bgr = face_bgra[:, :, :3].copy()
    alpha = face_bgra[:, :, 3].copy()

    # Sample clean skin tone from forehead / cheeks
    skin_samples = []
    for sy0, sy1, sx0, sx1 in [
        (int(h * 0.22), int(h * 0.34), int(w * 0.35), int(w * 0.65)),
        (int(h * 0.66), int(h * 0.76), int(w * 0.24), int(w * 0.38)),
        (int(h * 0.66), int(h * 0.76), int(w * 0.62), int(w * 0.76)),
    ]:
        patch = bgr[sy0:sy1, sx0:sx1]
        pa = alpha[sy0:sy1, sx0:sx1] > 200
        if pa.any():
            skin_samples.append(patch[pa])
    median_skin = (
        np.median(np.concatenate(skin_samples, axis=0), axis=0).astype(np.uint8)
        if skin_samples
        else np.array([218, 224, 246], dtype=np.uint8)
    )

    # Mask eye + brow + mouth zones inside opaque face interior
    mask = np.zeros((h, w), dtype=np.uint8)
    # Left & right eye/brow band
    cv2.rectangle(mask, (int(w * 0.14), int(h * 0.36)), (int(w * 0.45), int(h * 0.68)), 255, -1)
    cv2.rectangle(mask, (int(w * 0.55), int(h * 0.36)), (int(w * 0.86), int(h * 0.68)), 255, -1)
    # Subtle mouth band (keep nose dot)
    cv2.rectangle(mask, (int(w * 0.36), int(h * 0.76)), (int(w * 0.64), int(h * 0.90)), 255, -1)
    mask = np.where(alpha > 200, mask, 0).astype(np.uint8)

    inpainted = cv2.inpaint(bgr, mask, 5, cv2.INPAINT_TELEA)
    # Blend softly toward median cheek skin to remove residual dark eyelash bleed
    blur_mask = cv2.GaussianBlur(mask.astype(np.float32) / 255.0, (7, 7), 0)[:, :, None]
    skin_fill = np.full_like(inpainted, median_skin)
    blended = (inpainted * (1.0 - 0.55 * blur_mask) + skin_fill * (0.55 * blur_mask)).astype(np.uint8)

    out = face_bgra.copy()
    out[:, :, :3] = np.where(mask[:, :, None] > 0, blended, bgr)
    return out


def split_pants_to_legs(pants_bgra: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    h, w = pants_bgra.shape[:2]
    mid = w // 2
    overlap = max(4, int(w * 0.06))
    leg_l = trim_rgba(pants_bgra[:, : min(w, mid + overlap)], pad=3)
    leg_r = trim_rgba(pants_bgra[:, max(0, mid - overlap) :], pad=3)
    return leg_l, leg_r


def quality_assessment(slot: str, w: int, h: int, fg: int) -> tuple[str, str]:
    min_dim = min(w, h)
    if fg < 40:
        return "needs_replacement", "Very small foreground area; replace with dedicated high-res sprite."
    if min_dim < 48:
        return "prototype_low_res", f"Low resolution ({w}x{h}px) from compact sheet; usable for rig validation, replace with >=256px asset in M10."
    if min_dim < 110:
        return "prototype_ok", f"Prototype resolution ({w}x{h}px); works well for Skeleton2D validation, upgrade to >=512px for production."
    return "good_prototype", f"Clean prototype layer ({w}x{h}px)."


def build_grid_boxes(
    panel: tuple[int, int, int, int],
    cols: int,
    rows: int,
    names: list[str],
) -> list[tuple[str, tuple[int, int, int, int]]]:
    x0, y0, x1, y1 = panel
    cw = (x1 - x0) / cols
    rh = (y1 - y0) / rows
    out: list[tuple[str, tuple[int, int, int, int]]] = []
    for idx, name in enumerate(names):
        r = idx // cols
        c = idx % cols
        bx0 = int(round(x0 + c * cw))
        by0 = int(round(y0 + r * rh))
        bx1 = int(round(x0 + (c + 1) * cw))
        by1 = int(round(y0 + (r + 1) * rh))
        out.append((name, (bx0, by0, bx1, by1)))
    return out


def render_assembled_preview(out_dir: Path, master_ref: np.ndarray) -> Path:
    """
    Composites the extracted modular layers into a full-body prototype
    character on a 512x1024 canvas and renders a side-by-side comparison
    against the Master Reference from `boneca.png`.
    """
    canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))

    def paste_centered(rel_path: str, cx: int, cy: int, target_h: int, flip_x: bool = False) -> None:
        p = out_dir / rel_path
        if not p.exists():
            return
        im = Image.open(p).convert("RGBA")
        if im.height <= 0 or im.width <= 0:
            return
        scale = target_h / float(im.height)
        nw = max(1, int(round(im.width * scale)))
        nh = max(1, int(round(target_h)))
        im = im.resize((nw, nh), Image.Resampling.LANCZOS)
        if flip_x:
            im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        canvas.alpha_composite(im, (int(cx - nw / 2), int(cy - nh / 2)))

    # Layer order (back to front) matching character.json Z-order
    cx = CANVAS_W // 2
    paste_centered("textures/hair/hair_back.png", cx, 265, 290)
    paste_centered("textures/clothes/shoes_l.png", cx - 44, 922, 108)
    paste_centered("textures/clothes/shoes_r.png", cx + 44, 922, 108)
    paste_centered("textures/clothes/pants.png", cx, 692, 415)
    paste_centered("textures/hands/hand_relax_l.png", cx - 104, 520, 92)
    paste_centered("textures/hands/hand_relax_r.png", cx + 104, 520, 92)
    paste_centered("textures/arms/arm_upper_l.png", cx - 88, 398, 225)
    paste_centered("textures/arms/arm_upper_r.png", cx + 88, 398, 225)
    paste_centered("textures/body/torso_front.png", cx, 404, 240)
    paste_centered("textures/head/neck.png", cx, 282, 56)
    paste_centered("textures/head/ears_l.png", cx - 58, 212, 34)
    paste_centered("textures/head/ears_r.png", cx + 58, 212, 34)
    paste_centered("textures/head/face_clean.png", cx, 206, 134)
    # Eyes + mouth composited independently over clean face!
    paste_centered("textures/eyes/eye_white_l.png", cx - 25, 210, 16)
    paste_centered("textures/eyes/eye_white_r.png", cx + 25, 210, 16)
    paste_centered("textures/eyes/iris_l.png", cx - 25, 210, 22)
    paste_centered("textures/eyes/iris_r.png", cx + 25, 210, 22)
    paste_centered("textures/eyes/eyelid_up.png", cx - 25, 202, 10)
    paste_centered("textures/eyes/eyelid_up.png", cx + 25, 202, 10, flip_x=True)
    paste_centered("textures/eyes/brow_l.png", cx - 25, 190, 8)
    paste_centered("textures/eyes/brow_r.png", cx + 25, 190, 8)
    paste_centered("textures/mouth/mouth_smile.png", cx, 240, 12)
    paste_centered("textures/hair/hair_front.png", cx, 178, 148)
    paste_centered("textures/hair/hair_side_l.png", cx - 64, 286, 200)
    paste_centered("textures/hair/hair_side_r.png", cx + 64, 286, 200)
    paste_centered("textures/accessories/headphone.png", cx, 172, 126)

    # Save standalone transparent preview
    canvas.save(out_dir / "preview.png", optimize=True)

    # Side-by-side QA comparison card (Master Reference vs Assembled Modular Rig)
    comp = Image.new("RGBA", (CANVAS_W * 2 + 48, CANVAS_H + 64), (16, 18, 22, 255))
    draw = ImageDraw.Draw(comp)
    # Checkerboard behind assembled figure so alpha cleanliness is immediately visible
    for y in range(48, CANVAS_H + 48, 16):
        for x in range(CANVAS_W + 32, CANVAS_W * 2 + 32, 16):
            c = (32, 35, 42, 255) if ((x // 16 + y // 16) % 2 == 0) else (24, 26, 32, 255)
            draw.rectangle([x, y, min(x + 15, CANVAS_W * 2 + 31), min(y + 15, CANVAS_H + 47)], fill=c)

    ref_rgba = Image.fromarray(cv2.cvtColor(master_ref, cv2.COLOR_BGRA2RGBA), mode="RGBA")
    ref_scale = 880 / float(max(1, ref_rgba.height))
    ref_resized = ref_rgba.resize(
        (int(round(ref_rgba.width * ref_scale)), int(round(ref_rgba.height * ref_scale))),
        Image.Resampling.LANCZOS,
    )
    comp.alpha_composite(ref_resized, ((CANVAS_W - ref_resized.width) // 2 + 16, 92))
    comp.alpha_composite(canvas, (CANVAS_W + 32, 48))

    draw.text((28, 16), "MASTER REFERENCE (boneca.png)", fill=(235, 238, 245, 255))
    draw.text((CANVAS_W + 44, 16), "ASSEMBLED MODULAR LAYERS (Open Character Format v1.0)", fill=(255, 92, 66, 255))

    preview_path = out_dir / "preview-assembled.png"
    comp.save(preview_path, optimize=True)
    return preview_path


def write_declarative_specs(out_dir: Path, assets: list[ExtractedAsset]) -> None:
    # 1. rig.json — engine-independent Skeleton2D bone hierarchy & normalized pivots
    rig = {
        "schemaVersion": "1.0.0",
        "rigVersion": "nami-rig-v1",
        "coordinateSpace": {"width": CANVAS_W, "height": CANVAS_H, "origin": "top-left"},
        "bones": [
            {"id": "Root", "parent": None, "position": [256, 960], "rotationDeg": 0, "length": 0},
            {"id": "Hip", "parent": "Root", "position": [0, -455], "rotationDeg": 0, "length": 40},
            {"id": "Torso", "parent": "Hip", "position": [0, -110], "rotationDeg": 0, "length": 160},
            {"id": "Neck", "parent": "Torso", "position": [0, -118], "rotationDeg": 0, "length": 34},
            {"id": "Head", "parent": "Neck", "position": [0, -68], "rotationDeg": 0, "length": 110},
            {"id": "HairBack", "parent": "Head", "position": [0, 38], "rotationDeg": 0, "length": 180, "physics": {"damping": 0.14, "stiffness": 0.22, "maxSwingDeg": 10}},
            {"id": "HairSideL", "parent": "Head", "position": [-58, 56], "rotationDeg": 0, "length": 140, "physics": {"damping": 0.12, "stiffness": 0.25, "maxSwingDeg": 12}},
            {"id": "HairSideR", "parent": "Head", "position": [58, 56], "rotationDeg": 0, "length": 140, "physics": {"damping": 0.12, "stiffness": 0.25, "maxSwingDeg": 12}},
            {"id": "ShoulderL", "parent": "Torso", "position": [-64, -84], "rotationDeg": 12, "length": 44},
            {"id": "ArmUpperL", "parent": "ShoulderL", "position": [-14, 10], "rotationDeg": 8, "length": 105},
            {"id": "ArmLowerL", "parent": "ArmUpperL", "position": [-8, 96], "rotationDeg": 4, "length": 92},
            {"id": "HandL", "parent": "ArmLowerL", "position": [-4, 84], "rotationDeg": 0, "length": 54},
            {"id": "ShoulderR", "parent": "Torso", "position": [64, -84], "rotationDeg": -12, "length": 44},
            {"id": "ArmUpperR", "parent": "ShoulderR", "position": [14, 10], "rotationDeg": -8, "length": 105},
            {"id": "ArmLowerR", "parent": "ArmUpperR", "position": [8, 96], "rotationDeg": -4, "length": 92},
            {"id": "HandR", "parent": "ArmLowerR", "position": [4, 84], "rotationDeg": 0, "length": 54},
            {"id": "LegL", "parent": "Hip", "position": [-42, 24], "rotationDeg": 0, "length": 360},
            {"id": "FootL", "parent": "LegL", "position": [-2, 350], "rotationDeg": 0, "length": 70},
            {"id": "LegR", "parent": "Hip", "position": [42, 24], "rotationDeg": 0, "length": 360},
            {"id": "FootR", "parent": "LegR", "position": [2, 350], "rotationDeg": 0, "length": 70},
        ],
        "attachmentPoints": {
            "head_top": {"bone": "Head", "offset": [0, -56]},
            "eyes_center": {"bone": "Head", "offset": [0, -4]},
            "mouth_center": {"bone": "Head", "offset": [0, 34]},
            "headphones": {"bone": "Head", "offset": [0, -28]},
            "chest_badge": {"bone": "Torso", "offset": [0, -34]},
            "hand_left": {"bone": "HandL", "offset": [0, 24]},
            "hand_right": {"bone": "HandR", "offset": [0, 24]},
        },
        "eyeTracking": {
            "maxOffsetPx": {"x": 5.5, "y": 3.5},
            "headFollowDeg": 7.0,
            "smoothing": 0.14,
        },
    }
    (out_dir / "rig.json").write_text(json.dumps(rig, indent=2) + "\n", encoding="utf-8")

    # 2. character.json — modular Z-order layers, independent of texture resolution
    layers = [
        {"id": "rear_hair", "bone": "HairBack", "zIndex": 10, "texture": "textures/hair/hair_back.png", "targetHeight": 290, "anchor": [0.5, 0.2], "offset": [0, 62]},
        {"id": "shoes_l", "bone": "FootL", "zIndex": 20, "texture": "textures/clothes/shoes_l.png", "targetHeight": 108, "anchor": [0.5, 0.5], "offset": [0, 42]},
        {"id": "shoes_r", "bone": "FootR", "zIndex": 21, "texture": "textures/clothes/shoes_r.png", "targetHeight": 108, "anchor": [0.5, 0.5], "offset": [0, 42]},
        {"id": "leg_l", "bone": "LegL", "zIndex": 25, "texture": "textures/clothes/leg_l.png", "targetHeight": 415, "anchor": [0.5, 0.08], "offset": [4, -18]},
        {"id": "leg_r", "bone": "LegR", "zIndex": 26, "texture": "textures/clothes/leg_r.png", "targetHeight": 415, "anchor": [0.5, 0.08], "offset": [-4, -18]},
        {"id": "hand_l", "bone": "HandL", "zIndex": 30, "texture": "textures/hands/hand_relax_l.png", "targetHeight": 92, "anchor": [0.5, 0.18], "offset": [0, 12]},
        {"id": "hand_r", "bone": "HandR", "zIndex": 31, "texture": "textures/hands/hand_relax_r.png", "targetHeight": 92, "anchor": [0.5, 0.18], "offset": [0, 12]},
        {"id": "arm_upper_l", "bone": "ArmUpperL", "zIndex": 34, "texture": "textures/arms/arm_upper_l.png", "targetHeight": 225, "anchor": [0.5, 0.12], "offset": [-4, 4]},
        {"id": "arm_upper_r", "bone": "ArmUpperR", "zIndex": 35, "texture": "textures/arms/arm_upper_r.png", "targetHeight": 225, "anchor": [0.5, 0.12], "offset": [4, 4]},
        {"id": "torso", "bone": "Torso", "zIndex": 40, "texture": "textures/body/torso_front.png", "targetHeight": 240, "anchor": [0.5, 0.5], "offset": [0, 8]},
        {"id": "neck", "bone": "Neck", "zIndex": 45, "texture": "textures/head/neck.png", "targetHeight": 56, "anchor": [0.5, 0.5], "offset": [0, 4]},
        {"id": "ear_l", "bone": "Head", "zIndex": 48, "texture": "textures/head/ears_l.png", "targetHeight": 34, "anchor": [0.5, 0.5], "offset": [-58, 6]},
        {"id": "ear_r", "bone": "Head", "zIndex": 49, "texture": "textures/head/ears_r.png", "targetHeight": 34, "anchor": [0.5, 0.5], "offset": [58, 6]},
        {"id": "face", "bone": "Head", "zIndex": 50, "texture": "textures/head/face_clean.png", "targetHeight": 134, "anchor": [0.5, 0.5], "offset": [0, 0]},
        {"id": "eye_white_l", "bone": "Head", "zIndex": 55, "texture": "textures/eyes/eye_white_l.png", "targetHeight": 16, "anchor": [0.5, 0.5], "offset": [-25, 4]},
        {"id": "eye_white_r", "bone": "Head", "zIndex": 56, "texture": "textures/eyes/eye_white_r.png", "targetHeight": 16, "anchor": [0.5, 0.5], "offset": [25, 4]},
        {"id": "pupil_l", "bone": "Head", "zIndex": 58, "texture": "textures/eyes/iris_l.png", "targetHeight": 22, "anchor": [0.5, 0.5], "offset": [-25, 4], "eyeTrack": True},
        {"id": "pupil_r", "bone": "Head", "zIndex": 59, "texture": "textures/eyes/iris_r.png", "targetHeight": 22, "anchor": [0.5, 0.5], "offset": [25, 4], "eyeTrack": True},
        {"id": "eyelid_l", "bone": "Head", "zIndex": 62, "texture": "textures/eyes/eyelid_up.png", "targetHeight": 10, "anchor": [0.5, 0.5], "offset": [-25, -4]},
        {"id": "eyelid_r", "bone": "Head", "zIndex": 63, "texture": "textures/eyes/eyelid_up.png", "targetHeight": 10, "anchor": [0.5, 0.5], "offset": [25, -4], "flipX": True},
        {"id": "brow_l", "bone": "Head", "zIndex": 65, "texture": "textures/eyes/brow_l.png", "targetHeight": 8, "anchor": [0.5, 0.5], "offset": [-25, -16]},
        {"id": "brow_r", "bone": "Head", "zIndex": 66, "texture": "textures/eyes/brow_r.png", "targetHeight": 8, "anchor": [0.5, 0.5], "offset": [25, -16]},
        {"id": "mouth", "bone": "Head", "zIndex": 68, "texture": "textures/mouth/mouth_neutral.png", "targetHeight": 14, "anchor": [0.5, 0.5], "offset": [0, 36]},
        {"id": "front_hair", "bone": "Head", "zIndex": 75, "texture": "textures/hair/hair_front.png", "targetHeight": 152, "anchor": [0.5, 0.5], "offset": [0, -20]},
        {"id": "side_hair_l", "bone": "HairSideL", "zIndex": 76, "texture": "textures/hair/hair_side_l.png", "targetHeight": 200, "anchor": [0.5, 0.1], "offset": [-6, -2]},
        {"id": "side_hair_r", "bone": "HairSideR", "zIndex": 77, "texture": "textures/hair/hair_side_r.png", "targetHeight": 200, "anchor": [0.5, 0.1], "offset": [6, -2]},
        {"id": "headphones", "bone": "Head", "zIndex": 85, "texture": "textures/accessories/headphone.png", "targetHeight": 128, "anchor": [0.5, 0.5], "offset": [0, -28]},
    ]
    character = {
        "schemaVersion": "1.0.0",
        "id": "nami-default",
        "name": "NAMI",
        "tagline": "Independent by nature. Collective by design. Powered by Tereno.",
        "rigVersion": "nami-rig-v1",
        "defaultOutfit": "default_hoodie",
        "defaultExpression": "neutral",
        "layers": layers,
    }
    (out_dir / "character.json").write_text(json.dumps(character, indent=2) + "\n", encoding="utf-8")

    # 3. expressions/*.json
    expressions = {
        "neutral": {"mouth": "textures/mouth/mouth_neutral.png", "eyelidScaleY": 1.0, "browOffsetY": 0.0, "pupilScale": 1.0},
        "happy": {"mouth": "textures/mouth/mouth_grin.png", "eyelidScaleY": 1.4, "browOffsetY": -2.5, "pupilScale": 1.05},
        "smile": {"mouth": "textures/mouth/mouth_smile.png", "eyelidScaleY": 1.0, "browOffsetY": -1.5, "pupilScale": 1.02},
        "excited": {"mouth": "textures/mouth/mouth_open.png", "eyelidScaleY": 0.9, "browOffsetY": -3.0, "pupilScale": 1.08},
        "surprised": {"mouth": "textures/mouth/mouth_surprise.png", "eyelidScaleY": 0.85, "browOffsetY": -4.0, "pupilScale": 0.9},
        "thinking": {"mouth": "textures/mouth/mouth_m.png", "eyelidScaleY": 1.2, "browOffsetY": 1.0, "pupilScale": 0.98},
        "confident": {"mouth": "textures/mouth/mouth_smile.png", "eyelidScaleY": 1.15, "browOffsetY": -1.0, "pupilScale": 1.0},
        "risk_alert": {"mouth": "textures/mouth/mouth_sad.png", "eyelidScaleY": 1.35, "browOffsetY": 3.0, "pupilScale": 0.88},
        "confused": {"mouth": "textures/mouth/mouth_o.png", "eyelidScaleY": 1.1, "browOffsetY": 1.8, "pupilScale": 0.95},
        "sleep": {"mouth": "textures/mouth/mouth_closed.png", "eyelidScaleY": 2.6, "browOffsetY": 2.0, "pupilScale": 0.0},
    }
    expr_dir = out_dir / "expressions"
    expr_dir.mkdir(parents=True, exist_ok=True)
    for name, data in expressions.items():
        (expr_dir / f"{name}.json").write_text(json.dumps({"id": name, **data}, indent=2) + "\n", encoding="utf-8")

    # 4. animations/*.json (declarative animation clips; no executable code)
    animations = {
        "idle": {"loop": True, "durationSec": 3.6, "breathAmpPx": 3.2, "headTiltDeg": 2.2, "expression": "neutral"},
        "greeting": {"loop": False, "durationSec": 2.0, "rightArmWaveDeg": [-120, -142, -112, -138, 0], "handR": "textures/hands/hand_wave.png", "expression": "smile"},
        "listening": {"loop": True, "durationSec": 2.0, "headTiltDeg": 6.5, "breathAmpPx": 2.2, "expression": "confident"},
        "thinking": {"loop": True, "durationSec": 2.6, "headTiltDeg": -7.0, "breathAmpPx": 2.0, "expression": "thinking"},
        "investigating": {"loop": True, "durationSec": 1.8, "headTiltDeg": -4.0, "breathAmpPx": 3.0, "expression": "confident"},
        "speaking": {"loop": True, "durationSec": 0.8, "visemes": ["mouth_a", "mouth_e", "mouth_o", "mouth_talk", "mouth_smile"], "expression": "smile"},
        "victory": {"loop": False, "durationSec": 2.4, "bouncePx": 16, "handR": "textures/hands/hand_v.png", "expression": "happy"},
        "quest_completed": {"loop": False, "durationSec": 2.6, "bouncePx": 18, "handR": "textures/hands/hand_v.png", "expression": "excited"},
        "credit_earned": {"loop": False, "durationSec": 2.2, "bouncePx": 12, "handR": "textures/hands/hand_ok.png", "expression": "happy"},
        "risk_detected": {"loop": False, "durationSec": 2.4, "headShakeDeg": 8.0, "handR": "textures/hands/hand_point.png", "expression": "risk_alert"},
        "confused": {"loop": False, "durationSec": 2.0, "headTiltDeg": 12.0, "expression": "confused"},
        "sleeping": {"loop": True, "durationSec": 4.8, "breathAmpPx": 4.5, "headNodDeg": 8.0, "expression": "sleep"},
        "offline": {"loop": True, "durationSec": 5.0, "breathAmpPx": 1.2, "desaturate": 0.55, "expression": "sleep"},
    }
    anim_dir = out_dir / "animations"
    anim_dir.mkdir(parents=True, exist_ok=True)
    for name, data in animations.items():
        (anim_dir / f"{name}.json").write_text(json.dumps({"id": name, **data}, indent=2) + "\n", encoding="utf-8")

    # 5. wardrobe/*.json & accessories/*.json
    wardrobe_dir = out_dir / "wardrobe"
    wardrobe_dir.mkdir(parents=True, exist_ok=True)
    outfits = [
        ("default_hoodie", "Tereno Street Hoodie (Default)", "textures/body/torso_front.png", "textures/clothes/pants.png", None),
        ("techwear", "NAMI Techwear Shell", "textures/wardrobe/techwear.png", None, "Prototype full-body preview extracted from panel 11"),
        ("jacket", "Cyber White Jacket", "textures/wardrobe/jacket.png", None, "Prototype full-body preview extracted from panel 11"),
        ("casual", "Tereno Casual Tee", "textures/wardrobe/casual.png", None, "Prototype full-body preview extracted from panel 11"),
        ("raincoat", "Base Raincoat", "textures/wardrobe/raincoat.png", None, "Prototype full-body preview extracted from panel 11"),
        ("formal", "Analyst Trench", "textures/wardrobe/formal.png", None, "Prototype full-body preview extracted from panel 11"),
    ]
    for oid, label, torso_tex, pants_tex, note in outfits:
        payload: dict[str, Any] = {
            "id": oid,
            "name": label,
            "rigVersion": "nami-rig-v1",
            "category": "outfit",
            "layerOverrides": {"torso": torso_tex},
        }
        if pants_tex:
            payload["layerOverrides"]["pants"] = pants_tex
        if note:
            payload["note"] = note
        (wardrobe_dir / f"{oid}.json").write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")

    acc_dir = out_dir / "accessories"
    acc_dir.mkdir(parents=True, exist_ok=True)
    for aid, label, tex, slot in [
        ("headphones", "Red NAMI Headphones", "textures/accessories/headphone.png", "headphones"),
        ("barcode_patch", "Tereno Barcode Patch", "textures/accessories/barcode.png", "chest_badge"),
        ("logo_nami", "NAMI Badge", "textures/accessories/logo_nami.png", "chest_badge"),
    ]:
        (acc_dir / f"{aid}.json").write_text(
            json.dumps({"id": aid, "name": label, "rigVersion": "nami-rig-v1", "attachmentPoint": slot, "texture": tex}, indent=2) + "\n",
            encoding="utf-8",
        )

    # Copy LICENSE
    if CHAR_LICENSE.exists():
        shutil.copy2(CHAR_LICENSE, out_dir / "LICENSE")

    # 6. manifest.json with SHA-256 inventory of every declarative file
    checksums: dict[str, str] = {}
    for p in sorted(out_dir.rglob("*")):
        if p.is_file() and p.name != "manifest.json":
            rel = p.relative_to(out_dir).as_posix()
            checksums[rel] = hashlib.sha256(p.read_bytes()).hexdigest()

    manifest = {
        "format": "nami-character-package",
        "formatVersion": "1.0.0",
        "packageId": "tereno-xyz/nami-default",
        "name": "NAMI (Default Prototype v1.0)",
        "version": "0.1.0",
        "rigVersion": "nami-rig-v1",
        "creator": {"name": "Tereno / Project NAMI", "url": "https://www.tereno.xyz"},
        "license": "CC-BY-NC-SA-4.0",
        "containsExecutableCode": False,
        "entry": {
            "character": "character.json",
            "rig": "rig.json",
            "preview": "preview.png",
        },
        "fileCount": len(checksums),
        "checksumsSha256": checksums,
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


def write_qa_report(out_dir: Path, assets: list[ExtractedAsset]) -> Path:
    low_res = [a for a in assets if a.quality_flag in ("prototype_low_res", "needs_replacement")]
    proto_ok = [a for a in assets if a.quality_flag == "prototype_ok"]
    good = [a for a in assets if a.quality_flag == "good_prototype"]

    lines = [
        "# NAMI Asset Pack v1.0 — Extraction & Visual QA Report",
        "",
        f"- **Source sheet:** `assets/source/nami-asset-pack-v1.png` (`1199 x 1312` px)",
        f"- **Output package:** `assets/characters/nami-default/` (Open Character Format `v1.0.0`, `rigVersion: nami-rig-v1`)",
        f"- **Total layers extracted / synthesized:** **{len(assets)}**",
        f"- **Summary:** {len(good)} good prototype · {len(proto_ok)} prototype OK · {len(low_res)} low-res / priority replacement for M10",
        "",
        "## Priority Replacements for Production Artwork (Milestone 10)",
        "",
        "Because the reference sheet packs 14 panels into `1199x1312`, smaller facial/hand sprites are suitable for validating `Skeleton2D` + `Polygon2D`, blinking, eye tracking, and viseme swaps, but should be replaced with dedicated high-res PNGs (`>=256px` facial parts, `>=512px` torso/hair/legs) without touching the rig:",
        "",
        "1. **Eyes (`eye_white_*`, `iris_*`, `pupil`, `eyelid_*`, `lash_*`, `brow_*`):** extracted at ~20–45px; replace with crisp vector/256px layers for sharp eye-tracking and smooth blink eyelids.",
        "2. **Mouth Visemes (15 shapes):** extracted at ~35–55px; upgrade to clean 256px alpha sprites for M10 audio lip-sync.",
        "3. **Hands (10 gestures):** extracted at ~40–65px; upgrade to 256px hand sprites with consistent wrist pivot alignment.",
        "4. **Clean Eyeless Face (`face_clean.png`):** synthesized via OpenCV inpainting over `face_base.png`; replace with an artist-drawn eyeless base head in M10.",
        "5. **Wardrobe Variations (`techwear`, `jacket`, `casual`, `raincoat`, `formal`):** panel 11 depicts full-body outfit thumbnails rather than separated torso/sleeve/pant layers; split into per-bone garments for full wardrobe swapping in M11.",
        "",
        "## Extracted Layer Inventory",
        "",
        "| Slot | File | Dimensions | Foreground px | QA Status | Notes |",
        "| :--- | :--- | :--- | ---: | :--- | :--- |",
    ]
    for a in assets:
        lines.append(f"| `{a.slot}` | `{a.rel_path}` | `{a.width}x{a.height}` | {a.fg_pixels} | `{a.quality_flag}` | {a.notes} |")

    qa_path = out_dir / "qa-report.md"
    qa_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return qa_path


def main() -> None:
    if not SOURCE_SHEET.exists():
        raise FileNotFoundError(f"Source sheet not found: {SOURCE_SHEET}")

    sheet = cv2.imread(str(SOURCE_SHEET), cv2.IMREAD_COLOR)
    if sheet is None:
        raise RuntimeError(f"Failed to load {SOURCE_SHEET}")

    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    assets: list[ExtractedAsset] = []

    def record_slot(slot: str, rel_path: str, bgra: np.ndarray, extra_note: str = "") -> None:
        w, h, fg = save_bgra_png(bgra, OUT_DIR / rel_path)
        flag, note = quality_assessment(slot, w, h, fg)
        assets.append(ExtractedAsset(slot=slot, rel_path=rel_path, width=w, height=h, fg_pixels=fg, quality_flag=flag, notes=extra_note or note))

    # Master Reference (left column, used for visual QA comparison)
    master_ref = extract_slot(sheet, (4, 86, 222, 728), sat_thresh=22, val_thresh=215, strip_text=False)
    save_bgra_png(master_ref, OUT_DIR / "textures/reference/master_ref.png")

    # 01. CABEÇA (BASE) — panel (232, 130, 588, 282)
    head_slots = [
        ("head_base", "textures/head/head_base.png", (236, 134, 336, 258)),
        ("face_base", "textures/head/face_base.png", (336, 134, 438, 258)),
        ("ears_l", "textures/head/ears_l.png", (442, 160, 480, 232)),
        ("ears_r", "textures/head/ears_r.png", (482, 160, 522, 232)),
        ("neck", "textures/head/neck.png", (524, 152, 586, 258)),
    ]
    face_base_bgra: np.ndarray | None = None
    for slot, rel, box in head_slots:
        bgra = extract_slot(sheet, box, sat_thresh=24, val_thresh=212)
        if slot == "face_base":
            face_base_bgra = bgra
        record_slot(slot, rel, bgra)

    if face_base_bgra is not None:
        face_clean = make_clean_face(face_base_bgra)
        record_slot(
            "face_clean",
            "textures/head/face_clean.png",
            face_clean,
            "OpenCV-inpainted eyeless face for independent eye/eyelid/brow animation; replace with hand-drawn base in M10.",
        )

    # 02. CABELOS (EM CAMADAS) — panel (604, 126, 1188, 284)
    hair_slots = [
        ("hair_back", "textures/hair/hair_back.png", (608, 128, 738, 256)),
        ("hair_mid", "textures/hair/hair_mid.png", (738, 128, 860, 256)),
        ("hair_front", "textures/hair/hair_front.png", (864, 128, 976, 252)),
        ("hair_side_l", "textures/hair/hair_side_l.png", (982, 128, 1082, 256)),
        ("hair_side_r", "textures/hair/hair_side_r.png", (1084, 128, 1184, 256)),
    ]
    for slot, rel, box in hair_slots:
        record_slot(slot, rel, extract_slot(sheet, box, sat_thresh=24, val_thresh=208, remove_interior_bg=True))

    # 03. OLHOS (COMPONENTES) — panel (242, 326, 512, 542)
    eye_slots = [
        ("eye_white_l", "textures/eyes/eye_white_l.png", (248, 336, 306, 378)),
        ("eye_white_r", "textures/eyes/eye_white_r.png", (308, 336, 366, 378)),
        ("iris_l", "textures/eyes/iris_l.png", (368, 332, 412, 382)),
        ("iris_r", "textures/eyes/iris_r.png", (412, 332, 454, 382)),
        ("pupil", "textures/eyes/pupil.png", (456, 340, 508, 378)),
        ("eyelid_up", "textures/eyes/eyelid_up.png", (248, 404, 312, 444)),
        ("eyelid_down", "textures/eyes/eyelid_down.png", (312, 404, 374, 444)),
        ("lash_l", "textures/eyes/lash_l.png", (376, 400, 442, 444)),
        ("lash_r", "textures/eyes/lash_r.png", (442, 400, 508, 444)),
        ("brow_l", "textures/eyes/brow_l.png", (278, 474, 366, 514)),
        ("brow_r", "textures/eyes/brow_r.png", (376, 474, 466, 514)),
    ]
    for slot, rel, box in eye_slots:
        record_slot(slot, rel, extract_slot(sheet, box, sat_thresh=22, val_thresh=216))

    # 04. BOCAS (EXPRESSÕES / VISEMAS) — 5x3 grid inside (530, 326, 840, 542)
    mouth_names = [
        "mouth_neutral", "mouth_smile", "mouth_open", "mouth_o", "mouth_e",
        "mouth_a", "mouth_i", "mouth_u", "mouth_fv", "mouth_m",
        "mouth_sad", "mouth_surprise", "mouth_grin", "mouth_talk", "mouth_closed",
    ]
    for name, (x0, y0, x1, y1) in build_grid_boxes((530, 330, 840, 538), 5, 3, mouth_names):
        # Leave bottom 24px of each cell out so the filename label never leaks into the mouth sprite
        record_slot(name, f"textures/mouth/{name}.png", extract_slot(sheet, (x0 + 2, y0 + 2, x1 - 2, y1 - 24), sat_thresh=22, val_thresh=216, strip_text=True))

    # 06. MÃOS (GESTOS PRINCIPAIS) — 5x2 grid inside (234, 590, 540, 770)
    hand_names = [
        "hand_relax_l", "hand_relax_r", "hand_open", "hand_point", "hand_v",
        "hand_fist", "hand_hold", "hand_wave", "hand_ok", "hand_rock",
    ]
    for name, (x0, y0, x1, y1) in build_grid_boxes((234, 592, 542, 768), 5, 2, hand_names):
        record_slot(name, f"textures/hands/{name}.png", extract_slot(sheet, (x0 + 2, y0 + 2, x1 - 2, y1 - 16), sat_thresh=24, val_thresh=212, strip_text=False))

    # 07. BRAÇOS (SEGMENTOS) — panel (556, 592, 796, 770)
    arm_slots = [
        ("arm_upper_l", "textures/arms/arm_upper_l.png", (556, 592, 622, 742)),
        ("arm_upper_r", "textures/arms/arm_upper_r.png", (622, 592, 686, 742)),
        ("arm_lower_l", "textures/arms/arm_lower_l.png", (686, 608, 742, 742)),
        ("arm_lower_r", "textures/arms/arm_lower_r.png", (742, 608, 796, 742)),
    ]
    for slot, rel, box in arm_slots:
        record_slot(slot, rel, extract_slot(sheet, box, sat_thresh=24, val_thresh=208, strip_text=False))

    # 05(08). CORPO / TORSO — panel (810, 592, 1190, 770)
    torso_slots = [
        ("torso_front", "textures/body/torso_front.png", (812, 592, 926, 742)),
        ("torso_back", "textures/body/torso_back.png", (926, 592, 1044, 742)),
        ("torso_side_l", "textures/body/torso_side_l.png", (1044, 592, 1118, 742)),
        ("torso_side_r", "textures/body/torso_side_r.png", (1118, 592, 1190, 742)),
    ]
    for slot, rel, box in torso_slots:
        record_slot(slot, rel, extract_slot(sheet, box, sat_thresh=24, val_thresh=208, strip_text=False))

    # 09. PERNAS E CALÇADOS — panel (18, 818, 394, 968)
    leg_slots = [
        ("pants", "textures/clothes/pants.png", (24, 818, 108, 940), True),
        ("pants_side", "textures/clothes/pants_side.png", (112, 818, 184, 940), True),
        ("pants_back", "textures/clothes/pants_back.png", (186, 818, 266, 940), True),
        ("shoes_l", "textures/clothes/shoes_l.png", (272, 862, 334, 926), False),
        ("shoes_r", "textures/clothes/shoes_r.png", (334, 862, 394, 926), False),
    ]
    pants_bgra: np.ndarray | None = None
    for slot, rel, box, rem_int in leg_slots:
        bgra = extract_slot(sheet, box, sat_thresh=22, val_thresh=212, strip_text=True, remove_interior_bg=rem_int)
        if slot == "pants":
            pants_bgra = bgra
        record_slot(slot, rel, bgra)

    if pants_bgra is not None:
        leg_l, leg_r = split_pants_to_legs(pants_bgra)
        record_slot("leg_l", "textures/clothes/leg_l.png", leg_l, "Split symmetrically from pants.png for independent Leg_L bone deformation.")
        record_slot("leg_r", "textures/clothes/leg_r.png", leg_r, "Split symmetrically from pants.png for independent Leg_R bone deformation.")

    # 10. ACESSÓRIOS (BASE) — panel (412, 822, 776, 968)
    acc_slots = [
        ("headphone", "textures/accessories/headphone.png", (416, 822, 512, 902), True),
        ("strap", "textures/accessories/strap.png", (516, 826, 566, 904), True),
        ("zipper", "textures/accessories/zipper.png", (570, 822, 622, 904), False),
        ("barcode", "textures/accessories/barcode.png", (626, 836, 716, 892), False),
        ("logo_nami", "textures/accessories/logo_nami.png", (636, 926, 710, 950), False),
        ("pocket", "textures/accessories/pocket.png", (718, 832, 774, 904), False),
    ]
    for slot, rel, box, rem_int in acc_slots:
        record_slot(slot, rel, extract_slot(sheet, box, sat_thresh=22, val_thresh=215, strip_text=True, remove_interior_bg=rem_int))

    # 11. VARIAÇÕES DE ROUPAS (EXEMPLOS P/ LOJA) — panel (794, 822, 1188, 968)
    wardrobe_names = ["techwear", "jacket", "casual", "raincoat", "formal"]
    for name, (x0, y0, x1, y1) in build_grid_boxes((794, 822, 1188, 944), 5, 1, wardrobe_names):
        record_slot(
            f"outfit_{name}",
            f"textures/wardrobe/{name}.png",
            extract_slot(sheet, (x0 + 2, y0 + 2, x1 - 2, y1), sat_thresh=22, val_thresh=212, strip_text=False),
            "Wardrobe thumbnail extracted from panel 11 (prototype preview; split per-bone layers in M11).",
        )

    # Render assembled preview & write declarative OCF v1.0 specs + QA report
    preview_path = render_assembled_preview(OUT_DIR, master_ref)
    write_declarative_specs(OUT_DIR, assets)
    qa_path = write_qa_report(OUT_DIR, assets)

    print(f"Extracted {len(assets)} assets into {OUT_DIR}")
    print(f"Assembled preview: {preview_path}")
    print(f"QA report: {qa_path}")


if __name__ == "__main__":
    main()
