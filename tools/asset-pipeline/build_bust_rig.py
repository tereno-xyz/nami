#!/usr/bin/env python3
"""
NAMI 2D Anime Live2D-Style Bust Rig Extractor (v1.1 — Natural Anime Eyes & Bangs Layering)

Decomposes `assets/source/base_nami.png` (1254x1254) into faithful 2D layers (1024x1024 RGBA)
following Open Character Format v1.0:
  - torso.png               (hoodie, neck, shoulders, lower hair — transparent bg)
  - hair_back.png           (rear outer hair silhouette for Live2D parallax)
  - head.png                (full head with clean sclera & mouth for eye tracking)
  - bangs_front.png         (front hair strands over eye/brow zone so eyes/lids stay BEHIND bangs!)
  - iris_l.png / iris_r.png (original crimson anime irises with specular highlights)
  - eyes_closed.png         (natural closed sleeping/blink eyes painted onto real inpainted skin, behind bangs)
  - eyes_happy.png          (natural happy anime eyes painted onto real inpainted skin, behind bangs)
  - eyes_wink.png           (playful wink for Wave: left eye happy-closed, right eye open!)
  - mouth_neutral.png       (original delicate anime smile line)
  - preview-bust-qa.png     (4-panel QA: Neutral, Wave/Wink, Sleep, Smile/Cheer)
"""

from __future__ import annotations

import hashlib
import json
import math
import shutil
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parents[2]
SOURCE_IMG = REPO_ROOT / "assets" / "source" / "base_nami.png"
CHAR_LICENSE = REPO_ROOT / "assets" / "CHARACTER-LICENSE.md"
OUT_DIR = REPO_ROOT / "assets" / "characters" / "nami-bust-v1"
DASH_COPY_DIR = REPO_ROOT / "packages" / "dashboard" / "assets" / "characters" / "nami-bust-v1"

SIZE = 1024


def remove_cream_background(bgr: np.ndarray) -> np.ndarray:
    h, w = bgr.shape[:2]
    bg_color = np.median(
        np.vstack([bgr[0:20, 0:20].reshape(-1, 3), bgr[0:20, w - 20 : w].reshape(-1, 3)]),
        axis=0,
    ).astype(np.float32)

    dist = np.linalg.norm(bgr.astype(np.float32) - bg_color[None, None, :], axis=2)
    cand = (dist < 26.0).astype(np.uint8)

    padded = np.pad(cand, 1, mode="constant", constant_values=1)
    ff_mask = np.zeros((h + 4, w + 4), np.uint8)
    cv2.floodFill(padded, ff_mask, (0, 0), 2)
    exterior = padded[1:-1, 1:-1] == 2

    enclosed = (dist < 18.0) & (~exterior)
    core_keep = np.zeros((h, w), dtype=bool)
    core_keep[int(h * 0.24) : int(h * 0.49), int(w * 0.36) : int(w * 0.66)] = True
    core_keep[int(h * 0.68) : int(h * 0.90), int(w * 0.35) : int(w * 0.68)] = True
    enclosed = enclosed & (~core_keep)
    num, labels, stats, _ = cv2.connectedComponentsWithStats(enclosed.astype(np.uint8))
    for i in range(1, num):
        if stats[i, cv2.CC_STAT_AREA] >= 120:
            exterior = exterior | (labels == i)

    alpha = np.where(exterior, 0, 255).astype(np.uint8)
    dilated_ext = cv2.dilate(exterior.astype(np.uint8), np.ones((5, 5), np.uint8), iterations=1) > 0
    fringe = dilated_ext & (~exterior) & (dist < 52.0)
    soft_alpha = np.clip((dist - 14.0) / (52.0 - 14.0) * 255.0, 0, 255).astype(np.uint8)
    alpha = np.where(fringe, np.minimum(alpha, soft_alpha), alpha)

    out_bgr = bgr.copy().astype(np.float32)
    semi = (alpha > 0) & (alpha < 245)
    if semi.any():
        a_norm = np.clip(alpha[semi].astype(np.float32) / 255.0, 0.15, 1.0)[:, None]
        out_bgr[semi] = np.clip((out_bgr[semi] - bg_color[None, :] * (1.0 - a_norm)) / a_norm, 0, 255)

    return np.dstack([out_bgr.astype(np.uint8), alpha])


def detect_eye_geometry() -> dict:
    # Calibrated directly on 1024x1024 normalized base_nami.png
    left = {
        "cx": 451.0,
        "cy": 329.0,
        "irisW": 56,
        "irisH": 48,
        "eyeX0": 405,
        "eyeX1": 494,
        "eyeY0": 307,
        "eyeY1": 351,
        "eyeCx": 450.0,
        "eyeCy": 329.0,
        "eyeRx": 45.0,
        "eyeRy": 23.0,
        "angleDeg": 5.0,
    }
    right = {
        "cx": 591.0,
        "cy": 338.0,
        "irisW": 54,
        "irisH": 46,
        "eyeX0": 548,
        "eyeX1": 633,
        "eyeY0": 317,
        "eyeY1": 360,
        "eyeCx": 590.5,
        "eyeCy": 338.5,
        "eyeRx": 43.0,
        "eyeRy": 22.0,
        "angleDeg": 4.0,
    }
    return {"left": left, "right": right}


def extract_iris_sprite(bgr: np.ndarray, eye: dict, out_size: int = 96) -> np.ndarray:
    cx, cy = eye["cx"], eye["cy"]
    rx = max(14.0, eye["irisW"] * 0.52)
    ry = max(14.0, eye["irisH"] * 0.54)
    half = out_size // 2

    x0 = int(round(cx - half))
    y0 = int(round(cy - half))
    crop = bgr[max(0, y0) : y0 + out_size, max(0, x0) : x0 + out_size].copy()
    yy, xx = np.mgrid[0:out_size, 0:out_size]
    dx = (xx - half) / rx
    dy = (yy - half) / ry
    r2 = np.sqrt(dx * dx + dy * dy)
    alpha = np.clip((1.06 - r2) / 0.16 * 255.0, 0, 255).astype(np.uint8)
    return np.dstack([crop, alpha])


def extract_bangs_over_eyes(head_bgra: np.ndarray, eyes: dict) -> np.ndarray:
    """
    Extracts the dark anime bangs hanging down over the forehead/eye area
    connected directly to the upper hair crown (y < 290), so bangs naturally
    overlap eyelids and eyes WITHOUT grabbing the eye lashes themselves!
    """
    h, w = head_bgra.shape[:2]
    bgr = head_bgra[:, :, :3]
    alpha = head_bgra[:, :, 3]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)

    # Dark hair pixels (dark black/brown + vivid red highlights inside hair)
    b, g, r = bgr[:, :, 0].astype(int), bgr[:, :, 1].astype(int), bgr[:, :, 2].astype(int)
    is_dark_hair = (alpha > 120) & ((gray < 68) | ((r - b > 65) & (g < 85)))

    # Exclude the eye opening interiors so irises/lashes aren't treated as bangs
    eye_exclude = np.zeros((h, w), dtype=bool)
    for side in ("left", "right"):
        e = eyes[side]
        m = np.zeros((h, w), dtype=np.uint8)
        cv2.ellipse(m, (int(round(e["eyeCx"])), int(round(e["eyeCy"]))), (int(e["eyeRx"]) + 2, int(e["eyeRy"]) + 2), float(e["angleDeg"]), 0, 360, 255, -1)
        eye_exclude |= (m > 0)

    # Keep only hair connected to the top forehead crown (y < 292) inside the face/bangs zone
    hair_cand = (is_dark_hair & (~eye_exclude)).astype(np.uint8)
    hair_cand[375:, :] = 0
    hair_cand[:, :320] = 0
    hair_cand[:, 720:] = 0

    num, labels, stats, _ = cv2.connectedComponentsWithStats(hair_cand)
    bangs_mask = np.zeros((h, w), dtype=np.uint8)
    for i in range(1, num):
        # Must originate above the eyebrows (top y < 290) to be true bangs, not lashes/brows!
        if stats[i, cv2.CC_STAT_TOP] < 290 and stats[i, cv2.CC_STAT_AREA] > 80:
            bangs_mask[labels == i] = 255

    # Soften 1px alpha edge for seamless anti-aliasing over skin/eyelids
    bangs_alpha = cv2.GaussianBlur(bangs_mask, (3, 3), 0)
    out = head_bgra.copy()
    out[:, :, 3] = np.minimum(alpha, bangs_alpha)
    return out


def draw_tapered_anime_lash(
    canvas_bgra: np.ndarray,
    eye: dict,
    *,
    mode: str,
    side: str,
) -> None:
    """
    Draws a crisp Japanese anime tapered eyelid stroke (thick center, sharp
    tapered outer wing + delicate crease line + subtle warm shadow underneath)
    matching the exact ink color and line weight of `base_nami.png`.
    """
    cx, cy = eye["eyeCx"], eye["eyeCy"]
    rx = eye["eyeRx"] * 0.94
    angle = math.radians(eye["angleDeg"])
    cos_a, sin_a = math.cos(angle), math.sin(angle)
    sign_outer = -1.0 if side == "left" else 1.0  # outer eye wing side

    def to_pt(lx: float, ly: float) -> tuple[float, float]:
        return (cx + lx * cos_a - ly * sin_a, cy + lx * sin_a + ly * cos_a)

    # Sample 48 points along the bezier curve
    steps = 48
    pts_main: list[tuple[float, float]] = []
    pts_crease: list[tuple[float, float]] = []
    pts_shadow: list[tuple[float, float]] = []

    for i in range(steps + 1):
        t = i / float(steps)
        # x goes from inner corner (-sign_outer) to outer corner (+sign_outer)
        u = (t - 0.5) * 2.0  # -1..+1
        lx = u * rx
        if mode == "happy":
            # Joyful upward anime arch ◠ (higher smooth peak, slight cute dip at outer tail)
            ly = 6.0 - 19.0 * (1.0 - u * u) + (2.5 if u * sign_outer > 0.65 else 0.0)
            ly_crease = ly - 11.0
            ly_shadow = ly + 4.0
        else:
            # Serene closed/sleeping curve ‿ (relaxed gentle downward bow + delicate upturned outer wing)
            wing = -6.0 * max(0.0, (u * sign_outer - 0.55) / 0.45) ** 1.6
            ly = -3.0 + 13.5 * (1.0 - u * u) + wing
            ly_crease = ly - 13.5 + 3.0 * (u * u)
            ly_shadow = ly + 4.5

        pts_main.append(to_pt(lx, ly))
        pts_crease.append(to_pt(lx, ly_crease))
        pts_shadow.append(to_pt(lx, ly_shadow))

    # Draw at 2x supersampled layer for razor-sharp anti-aliased anime linework
    h, w = canvas_bgra.shape[:2]
    ss = 2
    overlay = np.zeros((h * ss, w * ss, 4), dtype=np.uint8)

    # 1. Soft warm eyelid shadow beneath the lash (gives authentic anime depth)
    for i in range(steps):
        t = i / float(steps)
        w_taper = math.sin(t * math.pi)
        p0 = (int(round(pts_shadow[i][0] * ss)), int(round(pts_shadow[i][1] * ss)))
        p1 = (int(round(pts_shadow[i + 1][0] * ss)), int(round(pts_shadow[i + 1][1] * ss)))
        thick = max(2, int(round((2.0 + 5.0 * w_taper) * ss)))
        cv2.line(overlay, p0, p1, (148, 152, 212, 72), thick, cv2.LINE_AA)

    # 2. Delicate thin upper eyelid fold/crease (very subtle brown-ink line)
    for i in range(6, steps - 5):
        p0 = (int(round(pts_crease[i][0] * ss)), int(round(pts_crease[i][1] * ss)))
        p1 = (int(round(pts_crease[i + 1][0] * ss)), int(round(pts_crease[i + 1][1] * ss)))
        cv2.line(overlay, p0, p1, (64, 62, 108, 125), 2, cv2.LINE_AA)

    # 3. Main tapered black-brown anime lash (thick in middle & outer third, sharp tips!)
    ink_bgr = (24, 18, 22, 255)
    for i in range(steps):
        t = i / float(steps)
        u = (t - 0.5) * 2.0
        # Thicker near outer-center like real anime eyelashes
        outer_boost = 1.0 + 0.35 * max(0.0, u * sign_outer)
        w_taper = (math.sin(t * math.pi) ** 0.75) * outer_boost
        max_w = 5.4 if mode == "happy" else 4.8
        thick = max(1, int(round((1.1 + max_w * w_taper) * ss)))
        p0 = (int(round(pts_main[i][0] * ss)), int(round(pts_main[i][1] * ss)))
        p1 = (int(round(pts_main[i + 1][0] * ss)), int(round(pts_main[i + 1][1] * ss)))
        cv2.line(overlay, p0, p1, ink_bgr, thick, cv2.LINE_AA)

    # 4. Tiny delicate outer lash flick (2 fine strokes at outer wing)
    outer_idx = 4 if sign_outer < 0 else steps - 4
    ox, oy = pts_main[outer_idx]
    flick1 = to_pt((rx * 1.04) * sign_outer, (-6.0 if mode == "closed" else 1.0))
    cv2.line(
        overlay,
        (int(round(ox * ss)), int(round(oy * ss))),
        (int(round(flick1[0] * ss)), int(round(flick1[1] * ss))),
        ink_bgr,
        3,
        cv2.LINE_AA,
    )

    down = cv2.resize(overlay, (w, h), interpolation=cv2.INTER_AREA)
    # Alpha composite onto canvas_bgra
    a_src = down[:, :, 3:4].astype(np.float32) / 255.0
    a_dst = canvas_bgra[:, :, 3:4].astype(np.float32) / 255.0
    out_a = a_src + a_dst * (1.0 - a_src)
    safe_a = np.maximum(out_a, 1e-5)
    out_rgb = (down[:, :, :3].astype(np.float32) * a_src + canvas_bgra[:, :, :3].astype(np.float32) * a_dst * (1.0 - a_src)) / safe_a
    canvas_bgra[:, :, :3] = np.clip(out_rgb, 0, 255).astype(np.uint8)
    canvas_bgra[:, :, 3:4] = np.clip(out_a * 255.0, 0, 255).astype(np.uint8)


def build_natural_eye_overlay(
    head_orig_bgra: np.ndarray,
    bangs_bgra: np.ndarray,
    eyes: dict,
    *,
    left_mode: str | None,
    right_mode: str | None,
) -> np.ndarray:
    """
    Creates a transparent 1024x1024 eye-expression overlay using REAL inpainted
    skin sampled from `head_orig_bgra` right around each eye (preserving blush,
    skin gradients, and shading), draws crisp tapered anime lashes, and composites
    `bangs_bgra` cleanly OVER the result so front hair strands ALWAYS fall in front!
    """
    h, w = head_orig_bgra.shape[:2]
    bgr = head_orig_bgra[:, :, :3].copy()

    # Build tight inpaint mask covering ONLY the active eye(s) to replace
    inpaint_mask = np.zeros((h, w), dtype=np.uint8)
    feather_mask = np.zeros((h, w), dtype=np.float32)

    for side, mode in (("left", left_mode), ("right", right_mode)):
        if mode is None:
            continue
        e = eyes[side]
        cx, cy = int(round(e["eyeCx"])), int(round(e["eyeCy"]))
        rx, ry = int(round(e["eyeRx"] + 10)), int(round(e["eyeRy"] + 11))
        ang = float(e["angleDeg"])
        cv2.ellipse(inpaint_mask, (cx, cy - 2), (rx, ry), ang, 0, 360, 255, -1)

        m = np.zeros((h, w), dtype=np.uint8)
        cv2.ellipse(m, (cx, cy - 2), (rx + 1, ry + 1), ang, 0, 360, 255, -1)
        m_blur = cv2.GaussianBlur(m.astype(np.float32) / 255.0, (19, 19), 0)
        feather_mask = np.maximum(feather_mask, m_blur)

    # Sample PURE warm cheek/nose-bridge skin strictly below the bangs (zero hair pixels!)
    skin_patch = bgr[366:396, 495:545].reshape(-1, 3)
    # Keep only warm bright skin pixels (R > 210, G > 165, B > 140)
    valid_skin = skin_patch[(skin_patch[:, 2] > 210) & (skin_patch[:, 1] > 165) & (skin_patch[:, 0] > 140)]
    skin_bot = (
        np.median(valid_skin, axis=0).astype(np.float32)
        if len(valid_skin) > 20
        else np.array([186.0, 205.0, 251.0], dtype=np.float32)
    )
    skin_top = np.clip(skin_bot * np.array([1.03, 1.03, 1.01], dtype=np.float32), 0, 255)
    yy_all = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    t_skin = np.clip((yy_all - 0.29) / 0.09, 0.0, 1.0)
    ideal_skin = np.broadcast_to(
        skin_top[None, None, :] * (1.0 - t_skin[:, :, None]) + skin_bot[None, None, :] * t_skin[:, :, None],
        (h, w, 3),
    )

    # Pre-fill dark eye/lash/bang pixels inside the mask with ideal skin before subtle TELEA smoothing
    bgr_for_inpaint = bgr.copy()
    bgr_for_inpaint[inpaint_mask > 0] = ideal_skin[inpaint_mask > 0].astype(np.uint8)
    inpainted = cv2.inpaint(bgr_for_inpaint, cv2.erode(inpaint_mask, np.ones((5, 5), np.uint8)), 7, cv2.INPAINT_TELEA)
    smooth_skin = cv2.GaussianBlur(inpainted, (15, 15), 0)
    inner_soft = cv2.GaussianBlur(inpaint_mask.astype(np.float32) / 255.0, (15, 15), 0)[:, :, None]
    clean_skin = np.clip(
        smooth_skin * (1.0 - 0.55 * inner_soft) + ideal_skin * (0.55 * inner_soft),
        0,
        255,
    ).astype(np.uint8)

    overlay = np.zeros((h, w, 4), dtype=np.uint8)
    overlay[:, :, :3] = clean_skin
    overlay[:, :, 3] = np.clip(feather_mask * 255.0, 0, 255).astype(np.uint8)

    # Draw crisp tapered anime lashes on each replaced eye
    for side, mode in (("left", left_mode), ("right", right_mode)):
        if mode is not None:
            draw_tapered_anime_lash(overlay, eyes[side], mode=mode, side=side)

    # Re-apply bangs_bgra strictly ON TOP where overlay has alpha, so front hair always stays in front!
    b_a = (bangs_bgra[:, :, 3:4].astype(np.float32) / 255.0) * (overlay[:, :, 3:4].astype(np.float32) / 255.0)
    overlay[:, :, :3] = np.clip(
        bangs_bgra[:, :, :3].astype(np.float32) * b_a + overlay[:, :, :3].astype(np.float32) * (1.0 - b_a),
        0,
        255,
    ).astype(np.uint8)

    return overlay


def clean_sclera_and_mouth(head_bgra: np.ndarray, eyes: dict, mouth_center: tuple[float, float]) -> tuple[np.ndarray, np.ndarray]:
    out = head_bgra.copy()
    bgr = out[:, :, :3].copy()
    h, w = bgr.shape[:2]

    mcx, mcy = int(round(mouth_center[0])), int(round(mouth_center[1]))
    mw, mh = 96, 48
    m_crop = bgr[mcy - mh // 2 : mcy + mh // 2, mcx - mw // 2 : mcx + mw // 2].copy()
    skin_patch = bgr[mcy - 22 : mcy - 10, mcx - 24 : mcx + 24]
    skin_bgr = np.median(skin_patch.reshape(-1, 3), axis=0).astype(np.float32)
    m_dist = np.linalg.norm(m_crop.astype(np.float32) - skin_bgr[None, None, :], axis=2)
    m_alpha = np.clip((m_dist - 16.0) / 36.0 * 255.0, 0, 255).astype(np.uint8)
    yy, xx = np.mgrid[0:mh, 0:mw]
    oval = (((xx - mw / 2) / (mw * 0.42)) ** 2 + ((yy - mh / 2) / (mh * 0.36)) ** 2) <= 1.0
    m_alpha = np.where(oval, m_alpha, 0).astype(np.uint8)
    mouth_neutral = np.dstack([m_crop, m_alpha])

    m_mask = np.zeros((h, w), dtype=np.uint8)
    cv2.ellipse(m_mask, (mcx, mcy), (30, 10), 0, 0, 360, 255, -1)
    bgr = cv2.inpaint(bgr, m_mask, 5, cv2.INPAINT_TELEA)

    for side in ("left", "right"):
        e = eyes[side]
        icx, icy = int(round(e["cx"])), int(round(e["cy"]))
        rx = int(round(e["irisW"] * 0.56))
        ry = int(round(e["irisH"] * 0.56))

        s_mask = np.zeros((h, w), dtype=np.uint8)
        cv2.ellipse(
            s_mask,
            (int(round(e["eyeCx"])), int(round(e["eyeCy"]))),
            (int(e["eyeRx"]) - 2, int(e["eyeRy"]) - 2),
            float(e.get("angleDeg", 0.0)),
            0,
            360,
            255,
            -1,
        )
        iris_erase = np.zeros((h, w), dtype=np.uint8)
        cv2.ellipse(iris_erase, (icx, icy), (rx, ry), 0, 0, 360, 255, -1)
        iris_erase = cv2.bitwise_and(iris_erase, s_mask)

        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        top_lash_band = np.zeros((h, w), dtype=bool)
        top_lash_band[e["eyeY0"] - 4 : e["eyeY0"] + 11, e["eyeX0"] - 4 : e["eyeX1"] + 4] = True
        lash_keep = top_lash_band & (gray < 52)
        iris_erase = np.where(lash_keep, 0, iris_erase).astype(np.uint8)

        yy_e, xx_e = np.where(iris_erase > 0)
        if len(yy_e) > 0:
            y_min, y_max = e["eyeY0"], max(e["eyeY0"] + 1, e["eyeY1"])
            t = np.clip((yy_e - y_min) / float(y_max - y_min), 0.0, 1.0)
            top_c = np.array([204.0, 198.0, 218.0])
            bot_c = np.array([245.0, 246.0, 252.0])
            grad_c = (top_c[None, :] * (1.0 - t[:, None]) + bot_c[None, :] * t[:, None]).astype(np.uint8)
            bgr[yy_e, xx_e] = grad_c
            blur_k = cv2.GaussianBlur(bgr, (5, 5), 0)
            edge = cv2.dilate(iris_erase, np.ones((3, 3), np.uint8)) - cv2.erode(iris_erase, np.ones((3, 3), np.uint8))
            bgr = np.where(edge[:, :, None] > 0, blur_k, bgr)

    out[:, :, :3] = bgr
    return out, mouth_neutral


def split_bust_layers(full_bgra: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    h, w = full_bgra.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    seam_y = 456.0 + 36.0 * np.exp(-(((xx - 512.0) / 95.0) ** 2))
    head_soft_y = np.clip((seam_y - yy) / 18.0 + 0.5, 0.0, 1.0)
    head_soft_x = np.clip((295.0 - np.abs(xx - 512.0)) / 42.0 + 0.5, 0.0, 1.0)
    head_mask = np.clip(head_soft_y * head_soft_x, 0.0, 1.0)

    torso_mask = np.clip((yy - (seam_y - 28.0)) / 24.0 + 0.5, 0.0, 1.0)
    torso_core_dist = ((xx - 512.0) / 295.0) ** 2 + ((yy - 780.0) / 340.0) ** 2
    outer_hair_mask = np.clip((torso_core_dist - 0.72) / 0.28, 0.0, 1.0) * np.clip((yy - 260.0) / 80.0, 0.0, 1.0)

    def apply_mask(src: np.ndarray, m: np.ndarray) -> np.ndarray:
        res = src.copy()
        res[:, :, 3] = np.clip(src[:, :, 3].astype(np.float32) * m, 0, 255).astype(np.uint8)
        return res

    return apply_mask(full_bgra, outer_hair_mask), apply_mask(full_bgra, torso_mask), apply_mask(full_bgra, head_mask)


def save_png(bgra: np.ndarray, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    rgba = cv2.cvtColor(bgra, cv2.COLOR_BGRA2RGBA)
    Image.fromarray(rgba, mode="RGBA").save(path, optimize=True)


def render_qa_sheet(out_dir: Path, eyes: dict, mouth_center: tuple[float, float]) -> Path:
    torso = Image.open(out_dir / "textures/torso.png").convert("RGBA")
    head = Image.open(out_dir / "textures/head.png").convert("RGBA")
    bangs = Image.open(out_dir / "textures/bangs_front.png").convert("RGBA")
    iris_l = Image.open(out_dir / "textures/iris_l.png").convert("RGBA")
    iris_r = Image.open(out_dir / "textures/iris_r.png").convert("RGBA")
    eyes_closed = Image.open(out_dir / "textures/eyes_closed.png").convert("RGBA")
    eyes_happy = Image.open(out_dir / "textures/eyes_happy.png").convert("RGBA")
    eyes_wink = Image.open(out_dir / "textures/eyes_wink.png").convert("RGBA")
    mouth_n = Image.open(out_dir / "textures/mouth_neutral.png").convert("RGBA")

    def place_irises(layer: Image.Image, sides: tuple[str, ...], dx: int = 0, dy: int = 0) -> None:
        for side in sides:
            e = eyes[side]
            iris_im = iris_l if side == "left" else iris_r
            mask = Image.new("L", (SIZE, SIZE), 0)
            ImageDraw.Draw(mask).ellipse(
                [e["eyeCx"] - e["eyeRx"], e["eyeCy"] - e["eyeRy"], e["eyeCx"] + e["eyeRx"], e["eyeCy"] + e["eyeRy"]],
                fill=255,
            )
            placed = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
            placed.alpha_composite(iris_im, (int(round(e["cx"] + dx - iris_im.width / 2)), int(round(e["cy"] + dy - iris_im.height / 2))))
            clipped = Image.composite(placed, Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0)), mask)
            layer.alpha_composite(clipped)

    def compose(mode: str) -> Image.Image:
        frame = Image.new("RGBA", (SIZE, SIZE), (251, 240, 225, 255))
        frame.alpha_composite(torso)
        head_layer = head.copy()
        mcx, mcy = int(round(mouth_center[0])), int(round(mouth_center[1]))

        if mode == "neutral":
            place_irises(head_layer, ("left", "right"))
            head_layer.alpha_composite(bangs)
            head_layer.alpha_composite(mouth_n, (mcx - mouth_n.width // 2, mcy - mouth_n.height // 2))
        elif mode == "wink":
            place_irises(head_layer, ("right",), dx=-5, dy=-2)
            head_layer.alpha_composite(eyes_wink)
            head_layer.alpha_composite(bangs)
            hd = ImageDraw.Draw(head_layer)
            hd.chord([mcx - 16, mcy - 6, mcx + 16, mcy + 14], start=0, end=180, fill=(214, 118, 122, 255), outline=(58, 30, 34, 255), width=2)
            head_layer = head_layer.rotate(-3.5, resample=Image.Resampling.BICUBIC, center=(513, 483))
        elif mode == "sleep":
            head_layer.alpha_composite(eyes_closed)
            head_layer.alpha_composite(bangs)
            head_layer.alpha_composite(mouth_n, (mcx - mouth_n.width // 2, mcy - mouth_n.height // 2))
            head_layer = head_layer.rotate(3.5, resample=Image.Resampling.BICUBIC, center=(513, 483))
        elif mode == "happy":
            head_layer.alpha_composite(eyes_happy)
            head_layer.alpha_composite(bangs)
            hd = ImageDraw.Draw(head_layer)
            hd.chord([mcx - 18, mcy - 7, mcx + 18, mcy + 16], start=0, end=180, fill=(214, 118, 122, 255), outline=(58, 30, 34, 255), width=2)

        frame.alpha_composite(head_layer)
        return frame.resize((512, 512), Image.Resampling.LANCZOS)

    sheet = Image.new("RGBA", (1048, 1080), (14, 14, 16, 255))
    panels = [
        ("1. NEUTRAL (IDLE)", compose("neutral"), 8, 36),
        ("2. WAVE / WINK", compose("wink"), 528, 36),
        ("3. SLEEP / BLINK (NATURAL LASHES)", compose("sleep"), 8, 560),
        ("4. SMILE / CHEER (HAPPY ANIME EYES)", compose("happy"), 528, 560),
    ]
    draw = ImageDraw.Draw(sheet)
    for label, im, x, y in panels:
        draw.text((x + 6, y - 22), label, fill=(247, 245, 240, 255))
        sheet.alpha_composite(im, (x, y))

    qa_img = out_dir / "preview-bust-qa.png"
    sheet.save(qa_img, optimize=True)
    return qa_img


def main() -> None:
    if not SOURCE_IMG.exists():
        raise FileNotFoundError(f"Missing source artwork: {SOURCE_IMG}")

    raw = cv2.imread(str(SOURCE_IMG), cv2.IMREAD_COLOR)
    resized = cv2.resize(raw, (SIZE, SIZE), interpolation=cv2.INTER_AREA)

    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    full_bgra = remove_cream_background(resized)
    eyes = detect_eye_geometry()

    scale = SIZE / 1254.0
    mouth_center = (round(642.6 * scale, 1), round(523.1 * scale, 1))
    chin_pivot = (round(628.8 * scale, 1), round(592.0 * scale, 1))

    iris_l = extract_iris_sprite(resized, eyes["left"], 96)
    iris_r = extract_iris_sprite(resized, eyes["right"], 96)

    hair_back, torso, head_raw = split_bust_layers(full_bgra)
    bangs_front = extract_bangs_over_eyes(head_raw, eyes)

    # Generate natural anime eye overlays using REAL inpainted skin + tapered lashes + bangs in front!
    eyes_closed = build_natural_eye_overlay(head_raw, bangs_front, eyes, left_mode="closed", right_mode="closed")
    eyes_happy = build_natural_eye_overlay(head_raw, bangs_front, eyes, left_mode="happy", right_mode="happy")
    eyes_wink = build_natural_eye_overlay(head_raw, bangs_front, eyes, left_mode="happy", right_mode=None)

    head_clean, mouth_neutral = clean_sclera_and_mouth(head_raw, eyes, mouth_center)

    save_png(full_bgra, OUT_DIR / "preview.png")
    save_png(hair_back, OUT_DIR / "textures/hair_back.png")
    save_png(torso, OUT_DIR / "textures/torso.png")
    save_png(head_clean, OUT_DIR / "textures/head.png")
    save_png(bangs_front, OUT_DIR / "textures/bangs_front.png")
    save_png(iris_l, OUT_DIR / "textures/iris_l.png")
    save_png(iris_r, OUT_DIR / "textures/iris_r.png")
    save_png(eyes_closed, OUT_DIR / "textures/eyes_closed.png")
    save_png(eyes_happy, OUT_DIR / "textures/eyes_happy.png")
    save_png(eyes_wink, OUT_DIR / "textures/eyes_wink.png")
    save_png(mouth_neutral, OUT_DIR / "textures/mouth_neutral.png")

    rig = {
        "schemaVersion": "1.0.0",
        "rigVersion": "nami-bust-2d-v1",
        "style": "2d-anime-bust",
        "canvasSize": SIZE,
        "backdropHex": "#FBF0E1",
        "headPivot": [chin_pivot[0], chin_pivot[1]],
        "eyes": eyes,
        "mouth": {"cx": mouth_center[0], "cy": mouth_center[1]},
        "textures": {
            "hairBack": "textures/hair_back.png",
            "torso": "textures/torso.png",
            "head": "textures/head.png",
            "bangsFront": "textures/bangs_front.png",
            "irisL": "textures/iris_l.png",
            "irisR": "textures/iris_r.png",
            "eyesClosed": "textures/eyes_closed.png",
            "eyesHappy": "textures/eyes_happy.png",
            "eyesWink": "textures/eyes_wink.png",
            "mouthNeutral": "textures/mouth_neutral.png",
            "preview": "preview.png",
        },
    }
    (OUT_DIR / "rig.json").write_text(json.dumps(rig, indent=2) + "\n", encoding="utf-8")

    character = {
        "schemaVersion": "1.0.0",
        "id": "nami-bust-v1",
        "name": "NAMI",
        "rigVersion": "nami-bust-2d-v1",
        "style": "2d-anime-bust",
        "layers": [
            {"id": "hair_back", "texture": "textures/hair_back.png", "zIndex": 10},
            {"id": "torso", "texture": "textures/torso.png", "zIndex": 20},
            {"id": "head", "texture": "textures/head.png", "zIndex": 30},
            {"id": "iris_l", "texture": "textures/iris_l.png", "zIndex": 40},
            {"id": "iris_r", "texture": "textures/iris_r.png", "zIndex": 41},
            {"id": "eyes_closed", "texture": "textures/eyes_closed.png", "zIndex": 45},
            {"id": "eyes_happy", "texture": "textures/eyes_happy.png", "zIndex": 46},
            {"id": "eyes_wink", "texture": "textures/eyes_wink.png", "zIndex": 47},
            {"id": "bangs_front", "texture": "textures/bangs_front.png", "zIndex": 49},
            {"id": "mouth_neutral", "texture": "textures/mouth_neutral.png", "zIndex": 50},
        ],
    }
    (OUT_DIR / "character.json").write_text(json.dumps(character, indent=2) + "\n", encoding="utf-8")

    if CHAR_LICENSE.exists():
        shutil.copy2(CHAR_LICENSE, OUT_DIR / "LICENSE")

    qa_img = render_qa_sheet(OUT_DIR, eyes, mouth_center)

    checksums = {}
    for p in sorted(OUT_DIR.rglob("*")):
        if p.is_file() and p.name != "manifest.json":
            checksums[p.relative_to(OUT_DIR).as_posix()] = hashlib.sha256(p.read_bytes()).hexdigest()

    manifest = {
        "format": "nami-character-package",
        "formatVersion": "1.0.0",
        "packageId": "tereno-xyz/nami-bust-v1",
        "name": "NAMI 2D Anime Bust v1.1",
        "version": "0.1.1",
        "rigVersion": "nami-bust-2d-v1",
        "license": "CC-BY-NC-SA-4.0",
        "containsExecutableCode": False,
        "entry": {"character": "character.json", "rig": "rig.json", "preview": "preview.png"},
        "fileCount": len(checksums),
        "checksumsSha256": checksums,
    }
    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    if DASH_COPY_DIR.exists():
        shutil.rmtree(DASH_COPY_DIR)
    shutil.copytree(OUT_DIR, DASH_COPY_DIR)

    print(f"Built upgraded 2D Anime Bust Rig v1.1 at {OUT_DIR}")
    print(f"QA preview: {qa_img}")


if __name__ == "__main__":
    main()
