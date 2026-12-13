#!/usr/bin/env python3
"""Image helpers for the product-photos skill (.claude/skills/product-photos/).

Needs Pillow only. Nothing here calls a network service or Shopify: it works on
files already downloaded by `node scripts/product-photos.mjs fetch`.

  fidelity  --before a.jpg --after b.jpg [--mask cutout.png] [--ignore x,y,w,h ...]
            Did the edit keep the picture (or, with --mask, the product) the same?
            Prints JSON and exits 1 when it did not.
  dupes     <dir>                 Near-duplicate photos in a folder (JSON pairs).
  hero      --cutout rgba.png --out hero.png
            Product cutout centred on the 2560 x 2560 white hero canvas.
  place     --cutout rgba.png --out canvas.png --size 3200x2400 [--scale 0.6]
            [--cx 0.5] [--cy 0.62] [--background '#FFFFFF']
            Cutout placed on a canvas, plus <out>.mask.png, ready for a
            background-generation model and for `fidelity --mask` afterwards.
  sheet     --out sheet.jpg before1:after1 [before2:after2 ...]
            Before / after review sheet. A lone path makes a contact-sheet cell.
"""

import argparse
import json
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageStat

HERO_SIZE = 2560
HERO_FILL = 0.84  # share of the canvas the product's longer side takes up
BLOCK = 32  # px, at the source resolution

# Calibrated on the 2026-12 bench pilot. A Topaz 4x upscale of an 800 x 533 JPEG
# scored mean 2.2, block 4, colour 1.5, saturation 1.1. The same result with a
# leg painted wider scored block 125; brightened 8% scored mean 13 and colour
# 14; with saturation raised 35% scored saturation 9.6. Grain-level changes
# (a board's grain redrawn in place) are below what this check can see: that
# is what the owner's before / after review is for.
MAX_MEAN_DIFF = 6.0
MAX_BLOCK_DIFF = 16.0
MAX_COLOR_SHIFT = 6.0
MAX_SATURATION_SHIFT = 6.0


def flatten(image, background=(255, 255, 255)):
    """RGB copy of an image, with any transparency laid over a background."""
    if image.mode in ("RGBA", "LA", "P"):
        rgba = image.convert("RGBA")
        canvas = Image.new("RGBA", rgba.size, background + (255,))
        canvas.alpha_composite(rgba)
        return canvas.convert("RGB")
    return image.convert("RGB")


def parse_boxes(values, size):
    """--ignore boxes given as fractions x,y,w,h of the image -> pixel boxes."""
    boxes = []
    for value in values or []:
        x, y, w, h = (float(part) for part in value.split(","))
        if not (0 <= x < 1 and 0 <= y < 1 and 0 < w <= 1 and 0 < h <= 1):
            raise SystemExit(f"--ignore {value}: use fractions between 0 and 1")
        boxes.append(
            (
                int(x * size[0]),
                int(y * size[1]),
                min(size[0], int((x + w) * size[0]) + 1),
                min(size[1], int((y + h) * size[1]) + 1),
            )
        )
    return boxes


def fidelity(before_path, after_path, mask_path=None, ignore=None):
    before = flatten(Image.open(before_path))
    after = flatten(Image.open(after_path))
    ratio_before = before.width / before.height
    ratio_after = after.width / after.height
    if abs(ratio_before - ratio_after) / ratio_before > 0.01:
        return {
            "pass": False,
            "reason": "aspect ratio changed, so the picture was cropped or stretched",
            "before": list(before.size),
            "after": list(after.size),
        }
    size = before.size
    after = after.resize(size, Image.LANCZOS)
    # A light blur on both sides forgives sharpening and denoising, which an
    # upscale is meant to do, but not a redrawn leg or a moved edge.
    blur = ImageFilter.GaussianBlur(1.5)
    diff = ImageChops.difference(before.filter(blur), after.filter(blur)).convert("L")

    # Weight: 255 where the comparison counts, 0 where it does not.
    weight = Image.new("L", size, 255)
    if mask_path:
        mask = Image.open(mask_path)
        mask = mask.getchannel("A") if "A" in mask.getbands() else mask.convert("L")
        # Shrink the mask a little: the cut edge blends with the new background.
        weight = (
            mask.resize(size, Image.LANCZOS)
            .point(lambda v: 255 if v > 200 else 0)
            .filter(ImageFilter.MinFilter(5))
        )
    boxes = parse_boxes(ignore, size)
    draw = ImageDraw.Draw(weight)
    for box in boxes:
        draw.rectangle(box, fill=0)
    counted = ImageStat.Stat(weight).mean[0] / 255
    if counted < 0.01:
        return {"pass": False, "reason": "nothing left to compare after mask and ignore"}

    mean_diff = ImageStat.Stat(diff, weight).mean[0]

    grid = (max(1, size[0] // BLOCK), max(1, size[1] // BLOCK))
    masked = ImageChops.multiply(diff, weight)
    block_sum = masked.resize(grid, Image.BOX)
    block_weight = weight.resize(grid, Image.BOX)
    worst = 0.0
    worst_at = None
    sums = block_sum.load()
    weights = block_weight.load()
    for gy in range(grid[1]):
        for gx in range(grid[0]):
            share = weights[gx, gy] / 255
            if share < 0.5:  # mostly outside the compared area
                continue
            value = sums[gx, gy] / share
            if value > worst:
                worst = value
                worst_at = [
                    round((gx + 0.5) / grid[0], 3),
                    round((gy + 0.5) / grid[1], 3),
                ]

    mean_before = ImageStat.Stat(before, weight).mean
    mean_after = ImageStat.Stat(after, weight).mean
    color_shift = max(abs(a - b) for a, b in zip(mean_before, mean_after))
    saturation_shift = abs(
        ImageStat.Stat(before.convert("HSV").getchannel("S"), weight).mean[0]
        - ImageStat.Stat(after.convert("HSV").getchannel("S"), weight).mean[0]
    )

    reasons = []
    if mean_diff > MAX_MEAN_DIFF:
        reasons.append(f"overall difference {mean_diff:.1f} > {MAX_MEAN_DIFF}")
    if worst > MAX_BLOCK_DIFF:
        reasons.append(
            f"local difference {worst:.1f} > {MAX_BLOCK_DIFF} at {worst_at} (x, y as fractions)"
        )
    if color_shift > MAX_COLOR_SHIFT:
        reasons.append(f"colour shift {color_shift:.1f} > {MAX_COLOR_SHIFT}")
    if saturation_shift > MAX_SATURATION_SHIFT:
        reasons.append(
            f"saturation shift {saturation_shift:.1f} > {MAX_SATURATION_SHIFT}"
        )
    return {
        "pass": not reasons,
        "reason": "; ".join(reasons) or None,
        "meanDiff": round(mean_diff, 2),
        "maxBlockDiff": round(worst, 2),
        "maxBlockAt": worst_at,
        "colorShift": round(color_shift, 2),
        "saturationShift": round(saturation_shift, 2),
        "comparedShare": round(counted, 3),
        "scope": "product" if mask_path else "image",
        "ignored": len(boxes),
        "before": list(size),
        "after": list(Image.open(after_path).size),
    }


def dhash(path, hash_size=16):
    image = flatten(Image.open(path)).convert("L").resize(
        (hash_size + 1, hash_size), Image.LANCZOS
    )
    pixels = image.load()
    bits = 0
    for y in range(hash_size):
        for x in range(hash_size):
            bits = (bits << 1) | (1 if pixels[x, y] > pixels[x + 1, y] else 0)
    return bits


def dupes(folder, threshold=40):
    """Pairs of photos whose 256-bit difference hashes are within `threshold`."""
    files = sorted(
        p
        for p in Path(folder).iterdir()
        if p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp")
    )
    hashes = [(p, dhash(p)) for p in files]
    pairs = []
    for i, (a, ha) in enumerate(hashes):
        for b, hb in hashes[i + 1 :]:
            distance = bin(ha ^ hb).count("1")
            if distance <= threshold:
                pairs.append({"a": a.name, "b": b.name, "distance": distance})
    return pairs


def parse_color(value):
    value = value.lstrip("#")
    if len(value) != 6:
        raise SystemExit("--background takes a colour such as '#FFFFFF'")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))


def load_cutout(path):
    cutout = Image.open(path).convert("RGBA")
    box = cutout.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    if not box:
        raise SystemExit(f"{path}: the cutout is fully transparent")
    full = cutout.width * cutout.height
    if (box[2] - box[0]) * (box[3] - box[1]) == full and cutout.getchannel(
        "A"
    ).getextrema()[0] == 255:
        raise SystemExit(f"{path}: no transparency, so this is not a cutout")
    return cutout.crop(box)


def place(cutout_path, out_path, size, scale, cx, cy, background):
    """Put a cutout on a canvas. Returns the product's box on that canvas."""
    cutout = load_cutout(cutout_path)
    factor = min(size[0] * scale / cutout.width, size[1] * scale / cutout.height)
    target = (max(1, round(cutout.width * factor)), max(1, round(cutout.height * factor)))
    upscaled = factor > 1.0
    cutout = cutout.resize(target, Image.LANCZOS)
    left = round(size[0] * cx - target[0] / 2)
    top = round(size[1] * cy - target[1] / 2)
    left = max(0, min(size[0] - target[0], left))
    top = max(0, min(size[1] - target[1], top))
    canvas = Image.new("RGBA", size, background + (255,))
    canvas.alpha_composite(cutout, (left, top))
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.convert("RGB").save(out_path)
    mask = Image.new("L", size, 0)
    mask.paste(cutout.getchannel("A"), (left, top))
    mask_path = out_path.with_suffix(".mask.png")
    mask.save(mask_path)
    return {
        "out": str(out_path),
        "mask": str(mask_path),
        "size": list(size),
        "productBox": [left, top, left + target[0], top + target[1]],
        "enlarged": upscaled,
        "enlargedBy": round(factor, 2) if upscaled else None,
    }


def label(draw, xy, text):
    box = draw.textbbox(xy, text)
    draw.rectangle((box[0] - 4, box[1] - 3, box[2] + 4, box[3] + 3), fill="white")
    draw.text(xy, text, fill="black")


def sheet(pairs, out_path, cell=900, columns=4):
    rows = []
    if all(":" not in pair for pair in pairs):
        # A contact sheet: lone images, laid out in a grid.
        cell = min(cell, 600)
        cells = []
        for path in pairs:
            image = flatten(Image.open(path))
            original = image.size
            image.thumbnail((cell, cell), Image.LANCZOS)
            label(
                ImageDraw.Draw(image),
                (8, 6),
                f"{Path(path).name}  {original[0]} x {original[1]}",
            )
            cells.append(image)
        rows = [cells[i : i + columns] for i in range(0, len(cells), columns)]
        pairs = []
    for pair in pairs:
        paths = pair.split(":")
        if len(paths) > 2:
            raise SystemExit(f"{pair}: use before:after, or one path")
        cells = []
        for index, path in enumerate(paths):
            image = flatten(Image.open(path))
            original = image.size
            image.thumbnail((cell, cell), Image.LANCZOS)
            tag = "" if len(paths) == 1 else ("BEFORE  " if index == 0 else "AFTER  ")
            label(
                ImageDraw.Draw(image),
                (8, 6),
                f"{tag}{Path(path).name}  {original[0]} x {original[1]}",
            )
            cells.append(image)
        rows.append(cells)
    gap = 16
    columns = max(len(r) for r in rows)
    width = columns * cell + (columns + 1) * gap
    height = sum(max(c.height for c in r) + gap for r in rows) + gap
    page = Image.new("RGB", (width, height), "white")
    y = gap
    for cells in rows:
        for index, image in enumerate(cells):
            page.paste(image, (gap + index * (cell + gap), y))
        y += max(c.height for c in cells) + gap
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    page.save(out_path, quality=88)
    return {"out": str(out_path), "rows": len(rows), "size": list(page.size)}


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    commands = parser.add_subparsers(dest="command", required=True)

    p = commands.add_parser("fidelity")
    p.add_argument("--before", required=True)
    p.add_argument("--after", required=True)
    p.add_argument("--mask")
    p.add_argument("--ignore", action="append")

    p = commands.add_parser("dupes")
    p.add_argument("folder")
    p.add_argument("--threshold", type=int, default=40)

    p = commands.add_parser("hero")
    p.add_argument("--cutout", required=True)
    p.add_argument("--out", required=True)

    p = commands.add_parser("place")
    p.add_argument("--cutout", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--size", required=True, help="WIDTHxHEIGHT in pixels")
    p.add_argument("--scale", type=float, default=0.6)
    p.add_argument("--cx", type=float, default=0.5)
    p.add_argument("--cy", type=float, default=0.62)
    p.add_argument("--background", default="#FFFFFF")

    p = commands.add_parser("sheet")
    p.add_argument("--out", required=True)
    p.add_argument("--cell", type=int, default=900)
    p.add_argument("pairs", nargs="+")

    args = parser.parse_args(argv)
    if args.command == "fidelity":
        result = fidelity(args.before, args.after, args.mask, args.ignore)
        print(json.dumps(result, indent=2))
        return 0 if result["pass"] else 1
    if args.command == "dupes":
        result = dupes(args.folder, args.threshold)
    elif args.command == "hero":
        result = place(
            args.cutout,
            args.out,
            (HERO_SIZE, HERO_SIZE),
            HERO_FILL,
            0.5,
            0.5,
            (255, 255, 255),
        )
    elif args.command == "place":
        try:
            width, height = (int(v) for v in args.size.lower().split("x"))
        except ValueError:
            raise SystemExit("--size takes WIDTHxHEIGHT, e.g. 3200x2400") from None
        result = place(
            args.cutout,
            args.out,
            (width, height),
            args.scale,
            args.cx,
            args.cy,
            parse_color(args.background),
        )
    else:
        result = sheet(args.pairs, args.out, args.cell)
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
