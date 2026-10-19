#!/usr/bin/env python3
"""Crop coaching-text regions out of drill sheets and upscale them for OCR."""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path("/workspace/public/drills")
DETECT = json.loads(Path("/tmp/pitch-detect.json").read_text())
OUT = Path("/tmp/note-crops")
OUT.mkdir(parents=True, exist_ok=True)
only = set(sys.argv[1:])
manifest = []


def green_fraction(image: Image.Image) -> float:
    rgb = np.asarray(image.convert("RGB"))
    red, green, blue = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    mask = (green > 140) & (green.astype(int) > red.astype(int) + 25) & (green.astype(int) > blue.astype(int) + 12)
    return float(mask.mean())


def save(image: Image.Image, slug: str, index: int) -> None:
    width, height = image.size
    if width < 40 or height < 28 or width * height < 2400:
        return
    if green_fraction(image) > 0.08:
        return
    rgb = np.asarray(image.convert("RGB")).copy()
    red, green, blue = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    underline = (red > 140) & (green < 90) & (blue < 90)
    rgb[underline] = (255, 255, 255)
    cleaned = Image.fromarray(rgb)
    scale = 2
    if max(width, height) * scale > 1800:
        scale = max(1, 1800 // max(width, height))
    if scale > 1:
        cleaned = cleaned.resize((width * scale, height * scale), Image.Resampling.LANCZOS)
    path = OUT / f"{slug}-{index}.png"
    cleaned.save(path)
    manifest.append({"slug": slug, "file": str(path)})


for folder in sorted(path for path in ROOT.iterdir() if path.is_dir()):
    slug = folder.name
    if only and slug not in only:
        continue
    pitch = DETECT.get(slug)
    sheets = sorted(path for path in folder.glob("*.png") if path.stem.isdigit())
    index = 0
    for sheet in sheets:
        image = Image.open(sheet).convert("RGB")
        width, height = image.size
        box = pitch.get("box") if pitch and pitch.get("file") == sheet.name else None
        if not box:
            save(image, slug, index)
            index += 1
            continue
        x0, y0, x1, y1 = [int(value) for value in box]
        regions = []
        if width - x1 > 70:
            regions.append(image.crop((min(width - 1, x1 + 4), 0, width, height)))
        if x0 > 70:
            regions.append(image.crop((0, 0, max(1, x0 - 4), height)))
        if height - y1 > 36:
            regions.append(image.crop((x0, min(height - 1, y1 + 2), x1, height)))
        if y0 > 36:
            regions.append(image.crop((x0, 0, x1, max(1, y0 - 2))))
        for region in regions:
            save(region, slug, index)
            index += 1

Path("/tmp/note-crops.json").write_text(json.dumps(manifest))
print(len(manifest))
