#!/usr/bin/env python3
"""Generate crisp Open Graph (1200x630), Apple Touch Icon (180x180), and PWA Icon (512x512) for ROYAL PUZZLE."""
import os
from PIL import Image, ImageDraw, ImageFont, ImageOps

WORKSPACE = "/home/ubuntu/ENIGMA ROYALE"
PUB = os.path.join(WORKSPACE, "client", "public")
CROWN_ART = os.path.join(PUB, "gallery", "royal_crown_chamber", "original.jpg")
CASTLE_ART = os.path.join(PUB, "gallery", "obsidian_citadel", "original.jpg")
DRAGON_ART = os.path.join(PUB, "gallery", "emerald_wyrm", "original.jpg")

# 1. Open Graph 1200x630 Preview Image
og = Image.new("RGB", (1200, 630), (24, 15, 22))
d = ImageDraw.Draw(og)

# Rich burgundy royal gradient banner
for y in range(630):
    t = y / 630
    r = int(88 * (1 - t) + 22 * t)
    g = int(22 * (1 - t) + 16 * t)
    b = int(39 * (1 - t) + 26 * t)
    d.line([(0, y), (1200, y)], fill=(r, g, b))

# Double antique gold frame
d.rectangle([16, 16, 1184, 614], outline=(214, 164, 71), width=6)
d.rectangle([28, 28, 1172, 602], outline=(142, 100, 33), width=3)

# Right side: Showcase 3x3 sliding puzzle preview with actual royal crown art
art1 = ImageOps.fit(Image.open(CROWN_ART).convert("RGB"), (440, 440))
px, py = 700, 95
d.rectangle([px - 10, py - 10, px + 450, py + 450], fill=(42, 24, 14), outline=(245, 211, 126), width=5)
og.paste(art1, (px, py))
# Subtle sliding puzzle grid lines + one empty tile in bottom-right
cell = 440 // 3
for i in range(1, 3):
    d.line([(px + i * cell, py), (px + i * cell, py + 440)], fill=(20, 12, 10), width=4)
    d.line([(px, py + i * cell), (px + 440, py + i * cell)], fill=(20, 12, 10), width=4)
d.rectangle([px + 2 * cell + 2, py + 2 * cell + 2, px + 440, py + 440], fill=(16, 12, 18), outline=(214, 164, 71), width=2)

# Left side: Two mini gallery thumbnails + retro title block
thumb_castle = ImageOps.fit(Image.open(CASTLE_ART).convert("RGB"), (120, 120))
thumb_dragon = ImageOps.fit(Image.open(DRAGON_ART).convert("RGB"), (120, 120))
og.paste(thumb_castle, (72, 430))
d.rectangle([70, 428, 194, 552], outline=(214, 164, 71), width=3)
og.paste(thumb_dragon, (214, 430))
d.rectangle([212, 428, 336, 552], outline=(214, 164, 71), width=3)

# Load system serif/bold font or default fallback
font_big = font_med = font_sm = None
for fp in [
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
]:
    if os.path.exists(fp):
        font_big = ImageFont.truetype(fp, 66)
        font_med = ImageFont.truetype(fp, 28)
        font_sm = ImageFont.truetype(fp, 22)
        break
if font_big is None:
    font_big = font_med = font_sm = ImageFont.load_default()

d.text((72, 86), "16-BIT FANTASY SLIDING PUZZLE", fill=(245, 211, 126), font=font_sm)
d.text((70, 128), "ROYAL", fill=(248, 224, 148), font=font_big)
d.text((70, 202), "PUZZLE", fill=(248, 224, 148), font=font_big)
d.text((72, 296), "Free Online 3x3 to 6x6 Picture Puzzles", fill=(239, 226, 196), font=font_med)
d.text((72, 338), "Adventure Map  •  Daily Seal  •  1v1 & 2v2 Battles", fill=(214, 186, 140), font=font_sm)
d.text((360, 476), "Play Free in Browser\nNo Account Required", fill=(245, 211, 126), font=font_sm)

og.save(os.path.join(PUB, "og-royal-puzzle.jpg"), "JPEG", quality=90, optimize=True)

# 2. App Icons (180x180 & 512x512)
icon_base = ImageOps.fit(Image.open(CROWN_ART).convert("RGB"), (512, 512))
idraw = ImageDraw.Draw(icon_base)
idraw.rectangle([0, 0, 511, 511], outline=(214, 164, 71), width=20)
icon_base.save(os.path.join(PUB, "icon-512.png"), "PNG", optimize=True)
icon_base.resize((180, 180), Image.Resampling.LANCZOS).save(
    os.path.join(PUB, "apple-touch-icon.png"), "PNG", optimize=True
)
print("Generated og-royal-puzzle.jpg, icon-512.png, apple-touch-icon.png")
