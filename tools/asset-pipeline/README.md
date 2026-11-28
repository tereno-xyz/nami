# NAMI Character Asset Extraction Pipeline

Python pipeline (`Pillow` + `OpenCV` + `NumPy`) that extracts prototype character layers from `assets/source/nami-asset-pack-v1.png` (`boneca.png`), removes baked checkerboard/white backgrounds, generates clean RGBA layers (including an inpainted `face_clean.png` and split legs `leg_l.png`/`leg_r.png`), computes pivot points and rig anchors, writes an Open Character Format (`v1.0`) package under `assets/characters/nami-default/`, and generates both an assembled visual preview (`preview-assembled.png`) and an honest QA report (`qa-report.md`).

## Usage

```bash
cd tools/asset-pipeline
uv venv .venv
uv pip install --python .venv/bin/python -r requirements.txt
.venv/bin/python extract_nami_pack.py
```

The generated rig (`rig.json`) is strictly independent of texture resolution: replacing any extracted PNG with higher-resolution production artwork preserves anchors, bone hierarchy, and animations without rebuilding the Godot scene.
