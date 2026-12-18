#!/usr/bin/env python3
"""
Fetches 8 iconic worldwide Public Domain (PD-Old-100) museum paintings via Wikipedia REST API,
smartly crops portraits, generates 320x320 thumbnails + 7 pre-generated visual variants,
and updates shared/src/galleryCatalog.ts and client/public/gallery/manifest.json.
"""

import io
import json
import os
import time
import urllib.request
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

WORKSPACE = "/home/ubuntu/ENIGMA ROYALE"
OUT_DIR = os.path.join(WORKSPACE, "client", "public", "gallery")
MANIFEST_PATH = os.path.join(OUT_DIR, "manifest.json")
SHARED_CATALOG = os.path.join(WORKSPACE, "shared", "src", "galleryCatalog.ts")
HEADERS = {"User-Agent": "RoyalPuzzleGame/1.0 (https://github.com/Harsh-singh-9326/Tilebound)"}

CLASSICS = [
    {
        "id": "mona_lisa_davinci",
        "wiki": "Mona_Lisa",
        "title": "Mona Lisa",
        "category": "Historical Art",
        "description": "Leonardo da Vinci's enigmatic Renaissance portrait (c. 1503–1519) held at the Louvre.",
        "tags": ["mona lisa", "da vinci", "renaissance", "portrait", "classic", "louvre"],
        "attribution": "Leonardo da Vinci (c. 1503–1519)",
        "license": "Public Domain (PD-Old-100)",
        "centering": (0.5, 0.25),
    },
    {
        "id": "king_louis_xiv_rigaud",
        "wiki": "Portrait_of_Louis_XIV",
        "title": "King Louis XIV (The Sun King)",
        "category": "Royalty",
        "description": "Hyacinthe Rigaud's iconic 1701 royal coronation portrait of King Louis XIV of France in ermine and gold.",
        "tags": ["king louis", "louis xiv", "sun king", "royalty", "france", "versailles", "portrait"],
        "attribution": "Hyacinthe Rigaud (1701)",
        "license": "Public Domain (PD-Old-100)",
        "centering": (0.5, 0.24),
    },
    {
        "id": "starry_night_vangogh",
        "wiki": "The_Starry_Night",
        "title": "The Starry Night",
        "category": "Historical Art",
        "description": "Vincent van Gogh's swirling nocturnal sky over Saint-Rémy-de-Provence (1889).",
        "tags": ["starry night", "van gogh", "night", "stars", "classic", "painting"],
        "attribution": "Vincent van Gogh (1889)",
        "license": "Public Domain (PD-Old-100)",
        "centering": (0.5, 0.5),
    },
    {
        "id": "girl_pearl_earring_vermeer",
        "wiki": "Girl_with_a_Pearl_Earring",
        "title": "Girl with a Pearl Earring",
        "category": "Historical Art",
        "description": "Johannes Vermeer's luminous Dutch Golden Age tronie portrait (c. 1665).",
        "tags": ["vermeer", "pearl earring", "portrait", "dutch", "classic"],
        "attribution": "Johannes Vermeer (c. 1665)",
        "license": "Public Domain (PD-Old-100)",
        "centering": (0.5, 0.35),
    },
    {
        "id": "napoleon_crossing_alps",
        "wiki": "Napoleon_Crossing_the_Alps",
        "title": "Napoleon Crossing the Alps",
        "category": "Royalty",
        "description": "Jacques-Louis David's dramatic 1801 equestrian portrait of Napoleon Bonaparte.",
        "tags": ["napoleon", "emperor", "horse", "alps", "royalty", "classic"],
        "attribution": "Jacques-Louis David (1801)",
        "license": "Public Domain (PD-Old-100)",
        "centering": (0.5, 0.32),
        "fallback_wiki": "Coronation_of_Napoleon",
    },
    {
        "id": "great_wave_hokusai",
        "wiki": "The_Great_Wave_off_Kanagawa",
        "title": "The Great Wave off Kanagawa",
        "category": "Nature",
        "description": "Katsushika Hokusai's celebrated Japanese woodblock print featuring Mount Fuji and towering waves (c. 1831).",
        "tags": ["great wave", "hokusai", "ocean", "japan", "nature", "classic"],
        "attribution": "Katsushika Hokusai (c. 1831)",
        "license": "Public Domain (PD-Old-100)",
        "centering": (0.45, 0.5),
    },
    {
        "id": "queen_elizabeth_armada",
        "wiki": "Armada_Portrait",
        "title": "Queen Elizabeth I (Armada Portrait)",
        "category": "Royalty",
        "description": "The opulent 1588 Tudor royal portrait of Queen Elizabeth I adorned in pearls and imperial crown.",
        "tags": ["queen elizabeth", "tudor", "royalty", "crown", "portrait", "classic"],
        "attribution": "English School (c. 1588)",
        "license": "Public Domain (PD-Old-100)",
        "centering": (0.5, 0.32),
    },
    {
        "id": "neuschwanstein_royal_castle",
        "wiki": "Neuschwanstein_Castle",
        "title": "Neuschwanstein Royal Castle",
        "category": "Castles",
        "description": "The iconic fairy-tale Bavarian palace of King Ludwig II nestled in the Alpine peaks.",
        "tags": ["castle", "neuschwanstein", "palace", "king ludwig", "bavaria", "architecture"],
        "attribution": "Wikimedia Commons Contributor",
        "license": "CC BY-SA / Public Archive",
        "centering": (0.5, 0.5),
    },
]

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


def fetch_wiki_image(wiki_slug: str, fallback_slug: str | None = None) -> Image.Image:
    for slug in [s for s in (wiki_slug, fallback_slug) if s]:
        meta_url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{slug}"
        req = urllib.request.Request(meta_url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        candidates = []
        orig_url = data.get("originalimage", {}).get("source")
        thumb_url = data.get("thumbnail", {}).get("source")
        if thumb_url and "/thumb/" in thumb_url:
            parts = thumb_url.rsplit("/", 1)
            tail = parts[1]
            if "px-" in tail:
                candidates.append(parts[0] + "/960px-" + tail.split("px-", 1)[1])
        if orig_url:
            candidates.append(orig_url)
        if thumb_url:
            candidates.append(thumb_url)

        for img_url in candidates:
            try:
                req2 = urllib.request.Request(img_url, headers=HEADERS)
                with urllib.request.urlopen(req2, timeout=25) as resp2:
                    raw = resp2.read()
                return Image.open(io.BytesIO(raw)).convert("RGB")
            except Exception:
                continue
    raise RuntimeError(f"Could not fetch image for {wiki_slug}")


with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
    manifest = json.load(f)

existing_ids = {m["id"] for m in manifest}
added = []

for item in CLASSICS:
    art_id = item["id"]
    if art_id in existing_ids:
        print(f"Skipping existing {art_id}")
        continue
    try:
        im = fetch_wiki_image(item["wiki"], item.get("fallback_wiki"))
        base = ImageOps.fit(im, (800, 800), method=Image.Resampling.LANCZOS, centering=item["centering"])

        art_dir = os.path.join(OUT_DIR, art_id)
        os.makedirs(art_dir, exist_ok=True)

        thumb = base.resize((320, 320), Image.Resampling.LANCZOS)
        thumb.save(os.path.join(art_dir, "thumb.webp"), "WEBP", quality=82)
        base.save(os.path.join(art_dir, "original.jpg"), "JPEG", quality=90, optimize=True)

        variant_urls = {}
        for v in VARIANTS:
            v_img = make_variant(base, v)
            v_img.save(os.path.join(art_dir, f"{v}.webp"), "WEBP", quality=84 if v != "pixel" else 90)
            variant_urls[v] = f"/gallery/{art_id}/{v}.webp"

        entry = {
            "id": art_id,
            "title": item["title"],
            "category": item["category"],
            "description": item["description"],
            "tags": item["tags"],
            "attribution": item["attribution"],
            "license": item["license"],
            "thumbnailUrl": f"/gallery/{art_id}/thumb.webp",
            "downloadUrl": f"/gallery/{art_id}/original.jpg",
            "variants": variant_urls,
            "isCustom": False,
        }
        manifest.append(entry)
        added.append(art_id)
        print(f"Added classic masterpiece: {item['title']} ({art_id})")
        time.sleep(0.35)
    except Exception as exc:
        print(f"WARN failed {art_id}: {exc}")

with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2)

# Rewrite shared/src/galleryCatalog.ts cleanly keeping all categories
ts_content = (
    "// Auto-generated curated artwork catalog for ROYAL PUZZLE\n"
    "import type { ArtworkItem, ArtworkCategory } from './types.js';\n\n"
    "export const ARTWORK_CATEGORIES: ArtworkCategory[] = [\n"
    "  'Fantasy',\n"
    "  'Castles',\n"
    "  'Royalty',\n"
    "  'Dragons',\n"
    "  'Magical Potions',\n"
    "  'Fantasy Creatures',\n"
    "  'Enchanted Forests',\n"
    "  'Medieval Worlds',\n"
    "  'Anime',\n"
    "  'Historical Art',\n"
    "  'Nature',\n"
    "  'Animals',\n"
    "  'Architecture',\n"
    "  'Retro',\n"
    "  'Pixel Art',\n"
    "  'Mystery',\n"
    "  'Abstract Art',\n"
    "];\n\n"
    f"export const CURATED_ARTWORK: ArtworkItem[] = {json.dumps(manifest, indent=2)};\n"
)

# Normalize retro_kingdom_keep category if needed
ts_content = ts_content.replace('"category": "Retro Pixel Art"', '"category": "Pixel Art"')

with open(SHARED_CATALOG, "w", encoding="utf-8") as f:
    f.write(ts_content)

print(f"\nDone! Added {len(added)} masterpieces. Total curated artworks: {len(manifest)}.")
