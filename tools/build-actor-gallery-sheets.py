#!/usr/bin/env python3
"""Assemble Blender actor-gallery captures into labeled review contact sheets."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

parser = argparse.ArgumentParser()
parser.add_argument("gallery", type=Path, help="directory produced by render-actor-gallery.py")
parser.add_argument("--rows", type=int, default=6)
args = parser.parse_args()
root = args.gallery
index = json.loads((root / "review-index.json").read_text())
font = ImageFont.load_default(size=18)
thumb_w, thumb_h, label_h, gap = 240, 240, 28, 8
views = ["front", "side", "rear", "three-quarter", "detail", "night"]

for group in ("pedestrians", "vehicles"):
    assets = [a for a in index["assets"] if a["group"] == group]
    for page, start in enumerate(range(0, len(assets), args.rows), 1):
        batch = assets[start:start + args.rows]
        width = len(views) * (thumb_w + gap) + gap
        height = len(batch) * (thumb_h + label_h + gap) + gap
        sheet = Image.new("RGB", (width, height), (31, 35, 40))
        draw = ImageDraw.Draw(sheet)
        for row, asset in enumerate(batch):
            y = gap + row * (thumb_h + label_h + gap)
            dims = " × ".join(f"{x:.2f}" for x in asset["dimensions"])
            draw.text((gap, y + 3), f"{asset['id']}  {dims} model units", font=font, fill=(245, 232, 180))
            y += label_h
            for col, view in enumerate(views):
                path = root / asset["id"] / asset["views"][view]
                with Image.open(path) as source:
                    tile = ImageOps.fit(source.convert("RGB"), (thumb_w, thumb_h), method=Image.Resampling.LANCZOS)
                x = gap + col * (thumb_w + gap)
                sheet.paste(tile, (x, y))
                draw.text((x + 4, y + 4), view, font=font, fill=(255, 255, 255))
        out = root / ("contact-%s-%02d.jpg" % (group, page))
        sheet.save(out, quality=88, optimize=True)
        print(out)

if any(a["group"] == "pedestrians" and a["walkFrames"] for a in index["assets"]):
    assets = [a for a in index["assets"] if a["group"] == "pedestrians"]
    for page, start in enumerate(range(0, len(assets), args.rows), 1):
        batch = assets[start:start + args.rows]
        width = 5 * (thumb_w + gap) + gap
        height = len(batch) * (thumb_h + label_h + gap) + gap
        sheet = Image.new("RGB", (width, height), (31, 35, 40))
        draw = ImageDraw.Draw(sheet)
        for row, asset in enumerate(batch):
            y = gap + row * (thumb_h + label_h + gap)
            draw.text((gap, y + 3), asset["id"] + " — walk clip", font=font, fill=(245, 232, 180))
            y += label_h
            for col, filename in enumerate(asset["walkFrames"]):
                with Image.open(root / asset["id"] / filename) as source:
                    tile = ImageOps.fit(source.convert("RGB"), (thumb_w, thumb_h), method=Image.Resampling.LANCZOS)
                sheet.paste(tile, (gap + col * (thumb_w + gap), y))
        out = root / ("walk-%02d.jpg" % page)
        sheet.save(out, quality=88, optimize=True)
        print(out)
