#!/usr/bin/env python3
"""
Optimizes a player-uploaded image into square 800x800 WebP, downloadable JPG,
320x320 thumbnail, and all 7 pre-generated visual variants for ROYAL PUZZLE.
Usage: python3 scripts/process-upload.py <input_path> <output_dir>
"""

import os
import sys
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

VARIANTS = ["original", "anime", "retro", "pixel", "watercolor", "oil", "dark_fantasy"]


def make_variant(img: Image.Image, variant: str) -> Image.Image:
    if variant == "original":
        return img
    if variant == "anime":
        smooth = img.filter(ImageFilter.MedianFilter(size=5))
        poster = ImageOps.posterize(smooth, 4)
        poster = ImageEnhance.Color(poster).enhance(1.45)
        poster = ImageEnhance.Contrast(poster).enhance(1.18)
        edges = img.convert("L").filter(ImageFilter.FIND_EDGES)
        edges = ImageOps.invert(edges).point(lambda p: 255 if p > 185 else int(p * 0.5))
        return Image.blend(poster, Image.composite(poster, edges.convert("RGB"), edges), 0.35)
    if variant == "retro":
        base = ImageEnhance.Color(img).enhance(0.85)
        base = ImageEnhance.Contrast(base).enhance(1.15)
        r, g, b = base.split()
        r = r.point(lambda p: min(255, int(p * 1.12 + 10)))
        g = g.point(lambda p: min(255, int(p * 1.02 + 4)))
        b = b.point(lambda p: int(p * 0.86 + 14))
        merged = Image.merge("RGB", (r, g, b))
        draw = ImageDraw.Draw(merged)
        w, h = merged.size
        for y in range(0, h, 4):
            draw.line([(0, y), (w, y)], fill=(24, 18, 22))
        return Image.blend(merged, base, 0.25)
    if variant == "pixel":
        small = img.resize((72, 72), Image.Resampling.BILINEAR)
        small = ImageEnhance.Color(small).enhance(1.2)
        small = small.quantize(colors=36, method=Image.Quantize.MEDIANCUT).convert("RGB")
        return small.resize(img.size, Image.Resampling.NEAREST)
    if variant == "watercolor":
        soft = img.filter(ImageFilter.MedianFilter(size=7)).filter(ImageFilter.SMOOTH_MORE)
        soft = ImageEnhance.Brightness(soft).enhance(1.08)
        soft = ImageEnhance.Color(soft).enhance(1.15)
        paper = Image.new("RGB", img.size, (246, 236, 214))
        return Image.blend(soft, paper, 0.14)
    if variant == "oil":
        oil = img.filter(ImageFilter.ModeFilter(size=5)).filter(ImageFilter.DETAIL)
        oil = ImageEnhance.Contrast(oil).enhance(1.22)
        oil = ImageEnhance.Color(oil).enhance(1.25)
        r, g, b = oil.split()
        r = r.point(lambda p: min(255, int(p * 1.06)))
        b = b.point(lambda p: int(p * 0.93))
        return Image.merge("RGB", (r, g, b))
    if variant == "dark_fantasy":
        df = ImageEnhance.Brightness(img).enhance(0.76)
        df = ImageEnhance.Contrast(df).enhance(1.38)
        df = ImageEnhance.Color(df).enhance(0.88)
        r, g, b = df.split()
        r = r.point(lambda p: min(255, int(p * 1.08)))
        g = g.point(lambda p: int(p * 0.92))
        b = b.point(lambda p: min(255, int(p * 1.04)))
        return Image.merge("RGB", (r, g, b))
    return img


def main():
    if len(sys.argv) != 3:
        sys.exit(2)
    src_path, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    im = Image.open(src_path).convert("RGB")
    base = ImageOps.fit(im, (800, 800), method=Image.Resampling.LANCZOS)

    thumb = base.resize((320, 320), Image.Resampling.LANCZOS)
    thumb.save(os.path.join(out_dir, "thumb.webp"), "WEBP", quality=82)
    base.save(os.path.join(out_dir, "original.jpg"), "JPEG", quality=92, optimize=True)

    for v in VARIANTS:
        v_img = make_variant(base, v)
        v_img.save(os.path.join(out_dir, f"{v}.webp"), "WEBP", quality=86 if v != "pixel" else 92)


if __name__ == "__main__":
    main()
