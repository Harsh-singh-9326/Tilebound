#!/usr/bin/env python3
"""
Generate optimized gallery assets, thumbnails, and 7 pre-generated visual variants
for ROYAL PUZZLE from curated high-resolution artwork + procedural 16-bit/celestial illustrations.
"""

import glob
import json
import math
import os
import random
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

WORKSPACE = "/home/ubuntu/ENIGMA ROYALE"
BRAIN_DIR = "/home/ubuntu/.gemini/antigravity-cli/brain/1cf6ad31-3444-4231-b2ff-ef1a21c92234"
OUT_DIR = os.path.join(WORKSPACE, "client", "public", "gallery")
SHARED_CATALOG = os.path.join(WORKSPACE, "shared", "src", "galleryCatalog.ts")

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(os.path.dirname(SHARED_CATALOG), exist_ok=True)

CATALOG = [
    {
        "id": "royal_crown_chamber",
        "title": "The Sovereign's Velvet Crown",
        "category": "Royalty",
        "description": "A ruby-inlaid royal crown resting atop crimson velvet in the candlelit keep.",
        "tags": ["crown", "velvet", "throne", "gold", "relic"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "generated",
    },
    {
        "id": "elixir_of_sovereigns",
        "title": "Elixir of the Crimson Alchemist",
        "category": "Magical Potions",
        "description": "Luminous crystal vials of ruby, sapphire, and molten gold on an ancient apothecary shelf.",
        "tags": ["potion", "alchemy", "grimoire", "magic", "vials"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "generated",
    },
    {
        "id": "obsidian_citadel",
        "title": "Citadel of the Moonlit Spire",
        "category": "Castles",
        "description": "A soaring gothic fortress overlooking a misty moat under a golden eclipse moon.",
        "tags": ["castle", "fortress", "bridge", "moon", "gothic"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "generated",
    },
    {
        "id": "emerald_wyrm",
        "title": "Wyrm of the Gilded Vault",
        "category": "Dragons",
        "description": "An ancient emerald dragon guarding chalices, crystals, and sapphire chests in a stone vault.",
        "tags": ["dragon", "treasure", "vault", "emerald", "gold"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "generated",
    },
    {
        "id": "enchanted_glade",
        "title": "Sanctuary of the Golden Stag",
        "category": "Enchanted Forests",
        "description": "Amber glass lanterns hanging over a twilight royal garden and firefly-lit mirror pond.",
        "tags": ["forest", "lanterns", "stag", "pond", "twilight"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "generated",
    },
    {
        "id": "crimson_phoenix",
        "title": "Phoenix of the Obsidian Brazier",
        "category": "Fantasy Creatures",
        "description": "A radiant crimson phoenix rising in golden flame from an antique bronze palace brazier.",
        "tags": ["phoenix", "fire", "creature", "courtyard", "mythic"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "generated",
    },
    {
        "id": "arcadian_knight",
        "title": "The Masked Royal Strategist",
        "category": "Medieval Worlds",
        "description": "A cloaked royal strategist poised over a grand marble chessboard beneath heraldic banners.",
        "tags": ["knight", "chess", "strategist", "medieval", "cloak"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "generated",
    },
    {
        "id": "imperial_owl",
        "title": "Sentinel of the Royal Archive",
        "category": "Animals",
        "description": "A snowy owl wearing a golden key pendant perched atop leather tomes in the royal library.",
        "tags": ["owl", "library", "key", "books", "globe"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "generated",
    },
    {
        "id": "renaissance_masquerade",
        "title": "Masquerade of Velvet & Gold",
        "category": "Historical Art",
        "description": "An opulent Renaissance masquerade beneath crystal chandeliers and crimson drapes.",
        "tags": ["renaissance", "masquerade", "ballroom", "classical", "painting"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "generated",
    },
    {
        "id": "floating_sanctum",
        "title": "Sanctum of the Forgotten Keys",
        "category": "Architecture",
        "description": "A sky-borne palace linked by golden suspension bridges above sunlit twilight clouds.",
        "tags": ["palace", "sky", "bridges", "waterfall", "architecture"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "generated",
    },
    {
        "id": "alchemist_conservatory",
        "title": "Midnight Botanical Conservatory",
        "category": "Nature",
        "description": "A moonlit wrought-iron glasshouse filled with crimson orchids, golden ferns, and copper stills.",
        "tags": ["nature", "orchids", "glasshouse", "botanical", "moonlight"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "generated",
    },
    {
        "id": "gilded_labyrinth",
        "title": "Geometry of the Royal Seal",
        "category": "Abstract Art",
        "description": "Inlaid antique gold labyrinth curves, obsidian marble, and burgundy enamel celestial rings.",
        "tags": ["abstract", "gold", "labyrinth", "geometry", "compass"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "generated",
    },
    {
        "id": "imperial_chess_hall",
        "title": "Grandmaster's Obsidian Throne",
        "category": "Royalty",
        "description": "A carved onyx and gold chess set resting in a vaulted candlelit royal hall.",
        "tags": ["chess", "throne", "royalty", "candlelight", "onyx"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "generated",
    },
    {
        "id": "clockwork_astrolabe",
        "title": "The Astral Cipher Astrolabe",
        "category": "Mystery",
        "description": "An arcane brass celestial astrolabe suspended over a star chart with ancient royal ciphers.",
        "tags": ["mystery", "astrolabe", "stars", "brass", "cipher"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "procedural_astrolabe",
    },
    {
        "id": "sakura_duelist",
        "title": "Shrine of the Crimson Moon",
        "category": "Anime",
        "description": "A stylized twilight pavilion beneath a giant golden-crimson moon and drifting cherry blossoms.",
        "tags": ["anime", "sakura", "moon", "shrine", "lanterns"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "procedural_anime",
    },
    {
        "id": "retro_kingdom_keep",
        "title": "16-Bit Citadel of Dawn",
        "category": "Retro Pixel Art",
        "description": "A nostalgic 16-bit pixel-art royal castle rising above pine valleys, stone bridges, and fiery skies.",
        "tags": ["retro", "pixel", "16-bit", "castle", "adventure"],
        "attribution": "Royal Puzzle Original Collection",
        "license": "CC0 / Royalty-Free",
        "source": "procedural_retro",
    },
]


def draw_procedural_astrolabe(size=800):
    img = Image.new("RGB", (size, size), (14, 16, 28))
    draw = ImageDraw.Draw(img)
    rng = random.Random(42)

    # Radial midnight-burgundy gradient
    cx, cy = size // 2, size // 2
    for y in range(size):
        for x in range(0, size, 2):
            dx = (x - cx) / (size * 0.6)
            dy = (y - cy) / (size * 0.6)
            d = min(1.0, math.hypot(dx, dy))
            r = int(48 * (1 - d) + 12 * d)
            g = int(28 * (1 - d) + 14 * d)
            b = int(38 * (1 - d) + 28 * d)
            img.putpixel((x, y), (r, g, b))
            if x + 1 < size:
                img.putpixel((x + 1, y), (r, g, b))

    draw = ImageDraw.Draw(img)
    # Corner parchment star-chart quadrants with unique colors
    quad_colors = [
        (72, 24, 34),   # top-left burgundy
        (22, 46, 56),   # top-right teal
        (46, 36, 22),   # bottom-left bronze
        (32, 24, 52),   # bottom-right royal indigo
    ]
    pad = 36
    draw.rectangle([pad, pad, cx - 12, cy - 12], fill=quad_colors[0], outline=(198, 156, 78), width=4)
    draw.rectangle([cx + 12, pad, size - pad, cy - 12], fill=quad_colors[1], outline=(198, 156, 78), width=4)
    draw.rectangle([pad, cy + 12, cx - 12, size - pad], fill=quad_colors[2], outline=(198, 156, 78), width=4)
    draw.rectangle([cx + 12, cy + 12, size - pad, size - pad], fill=quad_colors[3], outline=(198, 156, 78), width=4)

    # Stars & constellations
    stars = [(rng.randint(55, size - 55), rng.randint(55, size - 55)) for _ in range(120)]
    for i, (sx, sy) in enumerate(stars):
        rad = 3 if i % 9 == 0 else 2 if i % 3 == 0 else 1
        col = (248, 226, 162) if i % 4 == 0 else (215, 228, 245)
        draw.ellipse([sx - rad, sy - rad, sx + rad, sy + rad], fill=col)
    for i in range(0, 36, 3):
        p1, p2, p3 = stars[i], stars[i + 1], stars[i + 2]
        if math.hypot(p1[0] - p2[0], p1[1] - p2[1]) < 180:
            draw.line([p1, p2], fill=(160, 134, 82), width=1)
        if math.hypot(p2[0] - p3[0], p2[1] - p3[1]) < 180:
            draw.line([p2, p3], fill=(160, 134, 82), width=1)

    # Distinct corner relics (Moon, Sun, Key, Hourglass) for strong puzzle landmarks
    # Top-left: Golden Crescent Moon
    draw.ellipse([80, 80, 190, 190], fill=(238, 196, 98))
    draw.ellipse([112, 74, 212, 178], fill=quad_colors[0])
    # Top-right: Emerald Compass Sun
    scx, scy = size - 135, 135
    for a in range(0, 360, 30):
        rad = math.radians(a)
        draw.line([(scx, scy), (scx + int(68 * math.cos(rad)), scy + int(68 * math.sin(rad)))], fill=(235, 188, 86), width=4)
    draw.ellipse([scx - 36, scy - 36, scx + 36, scy + 36], fill=(56, 168, 132), outline=(245, 214, 130), width=5)
    # Bottom-left: Crimson Royal Key
    draw.ellipse([86, size - 190, 166, size - 110], outline=(242, 198, 92), width=10, fill=(128, 26, 42))
    draw.rectangle([160, size - 158, 280, size - 142], fill=(242, 198, 92))
    draw.rectangle([232, size - 142, 248, size - 112], fill=(242, 198, 92))
    draw.rectangle([260, size - 142, 276, size - 106], fill=(242, 198, 92))
    # Bottom-right: Sapphire Hourglass
    hx, hy = size - 145, size - 145
    draw.polygon([(hx - 52, hy - 68), (hx + 52, hy - 68), (hx, hy)], fill=(86, 148, 224), outline=(240, 200, 100))
    draw.polygon([(hx - 52, hy + 68), (hx + 52, hy + 68), (hx, hy)], fill=(232, 188, 88), outline=(240, 200, 100))
    draw.rectangle([hx - 60, hy - 76, hx + 60, hy - 64], fill=(214, 166, 72))
    draw.rectangle([hx - 60, hy + 64, hx + 60, hy + 76], fill=(214, 166, 72))

    # Central intricate Brass Astrolabe rings
    for r, w, col in [
        (268, 12, (206, 160, 74)),
        (246, 5, (244, 214, 138)),
        (206, 9, (176, 128, 56)),
        (164, 6, (236, 194, 98)),
        (112, 8, (148, 38, 54)),
        (106, 4, (242, 204, 114)),
    ]:
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=col, width=w)

    # Radial degree ticks & zodiac dividers
    for deg in range(0, 360, 15):
        rad = math.radians(deg)
        r1 = 208 if deg % 30 == 0 else 232
        r2 = 264
        draw.line(
            [(cx + int(r1 * math.cos(rad)), cy + int(r1 * math.sin(rad))),
             (cx + int(r2 * math.cos(rad)), cy + int(r2 * math.sin(rad)))],
            fill=(244, 212, 132),
            width=3 if deg % 30 == 0 else 1,
        )

    # Diagonal golden pointers
    draw.polygon([(cx, cy - 230), (cx + 18, cy), (cx, cy + 230), (cx - 18, cy)], fill=(232, 186, 86), outline=(74, 48, 18))
    draw.polygon([(cx - 230, cy), (cx, cy + 18), (cx + 230, cy), (cx, cy - 18)], fill=(196, 146, 62), outline=(74, 48, 18))
    # Central glowing ruby orb
    draw.ellipse([cx - 56, cy - 56, cx + 56, cy + 56], fill=(142, 24, 46), outline=(250, 224, 146), width=6)
    draw.ellipse([cx - 32, cy - 32, cx + 12, cy + 12], fill=(224, 72, 92))
    draw.ellipse([cx - 22, cy - 22, cx - 6, cy - 6], fill=(255, 224, 220))

    # Outer ornate double frame
    draw.rectangle([14, 14, size - 14, size - 14], outline=(216, 174, 86), width=6)
    draw.rectangle([24, 24, size - 24, size - 24], outline=(128, 34, 48), width=4)
    return img


def draw_procedural_anime(size=800):
    img = Image.new("RGB", (size, size), (20, 14, 38))
    draw = ImageDraw.Draw(img)
    # Twilight anime gradient sky (deep indigo -> crimson -> golden horizon)
    for y in range(size):
        t = y / size
        if t < 0.55:
            k = t / 0.55
            r = int(22 + 124 * k)
            g = int(18 + 26 * k)
            b = int(58 + 34 * k)
        else:
            k = (t - 0.55) / 0.45
            r = int(146 + 90 * (1 - k) * 0.4 - 90 * k)
            g = int(44 + 62 * (1 - k) * 0.3 - 20 * k)
            b = int(92 - 48 * k)
        draw.line([(0, y), (size, y)], fill=(max(0, min(255, r)), max(0, min(255, g)), max(0, min(255, b))))

    # Giant luminous anime moon (upper-left)
    draw.ellipse([90, 70, 370, 350], fill=(255, 232, 168), outline=(255, 198, 120), width=6)
    draw.ellipse([118, 98, 342, 322], fill=(255, 244, 206))

    # Distant mountain range (purple-blue)
    draw.polygon([(0, 490), (140, 370), (290, 455), (470, 320), (650, 430), (800, 350), (800, 560), (0, 560)], fill=(44, 26, 62))
    draw.polygon([(0, 520), (220, 430), (390, 500), (570, 410), (800, 485), (800, 600), (0, 600)], fill=(28, 18, 42))

    # Ornate Pagoda Silhouette on right hill with glowing golden windows
    px = 595
    tiers = [(190, 440, 54), (156, 372, 50), (124, 308, 46), (92, 248, 42)]
    for w, ty, h in tiers:
        draw.rectangle([px - w // 3, ty, px + w // 3, ty + h], fill=(38, 18, 34), outline=(14, 8, 18), width=3)
        # Warm glowing shoji windows
        draw.rectangle([px - w // 5, ty + 12, px + w // 5, ty + h - 8], fill=(252, 206, 98))
        # Curved upturned eaves
        draw.polygon([
            (px - w // 2 - 18, ty + 6),
            (px - w // 3, ty - 14),
            (px + w // 3, ty - 14),
            (px + w // 2 + 18, ty + 6),
            (px + w // 2, ty + 14),
            (px - w // 2, ty + 14),
        ], fill=(122, 26, 44), outline=(24, 10, 18))
    # Spire
    draw.rectangle([px - 4, 178, px + 4, 238], fill=(240, 196, 94))
    draw.ellipse([px - 10, 172, px + 10, 192], fill=(240, 196, 94))

    # Reflective water & Crimson Torii gate in lower-left foreground
    draw.rectangle([0, 540, size, size], fill=(22, 18, 46))
    # Moon reflection ripples
    for i in range(16):
        ry = 558 + i * 14
        rw = max(24, 140 - i * 6)
        draw.rectangle([230 - rw, ry, 230 + rw, ry + 5], fill=(252, 214, 134))

    # Crimson Torii Gate
    tx = 220
    draw.rectangle([tx - 95, 450, tx - 72, 740], fill=(178, 32, 46), outline=(32, 10, 18), width=3)
    draw.rectangle([tx + 72, 450, tx + 95, 740], fill=(178, 32, 46), outline=(32, 10, 18), width=3)
    draw.rectangle([tx - 135, 434, tx + 135, 462], fill=(204, 38, 52), outline=(32, 10, 18), width=3)
    draw.rectangle([tx - 148, 422, tx + 148, 438], fill=(26, 16, 28))
    draw.rectangle([tx - 115, 492, tx + 115, 514], fill=(178, 32, 46), outline=(32, 10, 18), width=3)
    draw.rectangle([tx - 24, 460, tx + 24, 516], fill=(242, 196, 90), outline=(32, 10, 18), width=3)

    # Floating glowing paper lanterns on water (bottom-right)
    for lx, ly, sc in [(480, 625, 1.0), (575, 668, 1.25), (685, 610, 0.9), (640, 720, 1.35)]:
        w, h = int(28 * sc), int(36 * sc)
        draw.rectangle([lx - w, ly - h, lx + w, ly + h], fill=(255, 206, 96), outline=(146, 36, 44), width=3)
        draw.rectangle([lx - w - 6, ly + h - 4, lx + w + 6, ly + h + 8], fill=(72, 38, 28))

    # Foreground cherry blossom branch (top-right sweeping across) + falling sakura petals
    draw.line([(800, 110), (620, 150), (470, 118), (340, 165)], fill=(38, 18, 26), width=14)
    draw.line([(620, 150), (520, 210), (420, 224)], fill=(38, 18, 26), width=9)
    rng = random.Random(108)
    for bx, by in [(740, 118), (660, 138), (585, 148), (510, 128), (445, 132), (370, 160), (495, 208), (425, 224)]:
        for _ in range(18):
            ox, oy = bx + rng.randint(-55, 55), by + rng.randint(-42, 42)
            rad = rng.randint(10, 22)
            col = rng.choice([(255, 178, 204), (255, 206, 224), (242, 132, 168)])
            draw.ellipse([ox - rad, oy - rad, ox + rad, oy + rad], fill=col)
    for _ in range(70):
        px2, py2 = rng.randint(25, size - 25), rng.randint(25, size - 25)
        draw.ellipse([px2 - 7, py2 - 4, px2 + 7, py2 + 4], fill=(255, 194, 216))
    return img


def draw_procedural_retro_kingdom(size=800):
    """Authentic crisp 16-bit SNES pixel-art castle kingdom rendered on 160x160 grid and upscaled cleanly."""
    g = 160
    px = Image.new("RGB", (g, g), (20, 24, 52))
    d = ImageDraw.Draw(px)

    # 16-bit dithered sunset/twilight banded sky
    sky_bands = [
        (0, 18, (22, 24, 58)),
        (18, 34, (36, 32, 76)),
        (34, 50, (66, 38, 86)),
        (50, 64, (112, 46, 78)),
        (64, 78, (168, 76, 68)),
        (78, 92, (218, 134, 74)),
        (92, 106, (242, 188, 96)),
    ]
    for y0, y1, col in sky_bands:
        d.rectangle([0, y0, g, y1], fill=col)
    # Pixel stars
    rng = random.Random(16)
    for _ in range(38):
        sx, sy = rng.randint(2, g - 3), rng.randint(2, 44)
        d.point((sx, sy), fill=(252, 242, 196))

    # Big pixel golden sun & clouds
    d.ellipse([18, 46, 46, 74], fill=(255, 226, 120))
    d.ellipse([22, 50, 42, 70], fill=(255, 246, 190))
    for cx, cy, cw in [(108, 24, 26), (52, 34, 20), (128, 56, 22)]:
        d.rectangle([cx, cy, cx + cw, cy + 5], fill=(238, 186, 152))
        d.rectangle([cx + 4, cy - 3, cx + cw - 4, cy], fill=(252, 218, 182))

    # Distant pixel mountains
    d.polygon([(0, 104), (24, 72), (52, 98), (82, 66), (112, 94), (142, 68), (160, 88), (160, 116), (0, 116)], fill=(48, 42, 74))
    d.polygon([(82, 66), (92, 76), (82, 75), (74, 76)], fill=(230, 224, 236))

    # Iconic 16-bit Pixel Royal Castle on central hill
    d.polygon([(22, 118), (58, 92), (104, 92), (142, 118)], fill=(44, 76, 52))
    # Main keep walls
    d.rectangle([58, 60, 102, 96], fill=(166, 158, 148))
    d.rectangle([58, 60, 64, 96], fill=(122, 116, 112))
    # Side towers
    for tx in (48, 98):
        d.rectangle([tx, 52, tx + 14, 98], fill=(154, 146, 138))
        d.rectangle([tx, 52, tx + 4, 98], fill=(112, 106, 102))
        d.polygon([(tx - 2, 52), (tx + 7, 36), (tx + 16, 52)], fill=(126, 28, 42))
        d.line([(tx + 7, 36), (tx + 7, 29)], fill=(238, 198, 90))
        d.rectangle([tx + 8, 29, tx + 14, 33], fill=(214, 48, 56))
    # Central tall spire
    d.rectangle([72, 42, 88, 66], fill=(178, 170, 160))
    d.polygon([(70, 42), (80, 22), (90, 42)], fill=(38, 64, 118))
    d.line([(80, 22), (80, 14)], fill=(248, 214, 104))
    d.rectangle([81, 14, 90, 19], fill=(242, 192, 72))
    # Battlements & arched gate + glowing windows
    for bx in range(58, 102, 6):
        d.rectangle([bx, 56, bx + 3, 60], fill=(178, 170, 160))
    d.rectangle([74, 80, 86, 96], fill=(74, 46, 28))
    d.rectangle([76, 82, 84, 96], fill=(102, 64, 36))
    for wx, wy in [(53, 62), (103, 62), (65, 68), (91, 68), (78, 49)]:
        d.rectangle([wx, wy, wx + 3, wy + 5], fill=(255, 224, 108))

    # Flying pixel dragon silhouette (upper-right)
    d.polygon([(118, 36), (126, 30), (132, 36), (140, 28), (136, 40), (128, 40)], fill=(32, 18, 36))
    d.line([(122, 38), (114, 42)], fill=(252, 152, 56))

    # Forested valleys, winding river, stone bridge & foreground RPG treasure chest
    d.rectangle([0, 106, g, g], fill=(42, 86, 48))
    # River curving bottom-left to bottom-center
    for y in range(106, g):
        rx = int(68 + 18 * math.sin((y - 106) * 0.1))
        d.rectangle([rx - 12, y, rx + 12, y], fill=(46, 96, 156))
        if y % 3 == 0:
            d.rectangle([rx - 6, y, rx + 2, y], fill=(114, 176, 224))
    # Arched wooden/stone bridge
    d.rectangle([50, 122, 92, 129], fill=(148, 102, 58))
    d.rectangle([50, 120, 92, 122], fill=(196, 146, 84))

    # Pixel pine trees left & right
    for tx, ty in [(12, 114), (24, 124), (36, 116), (118, 116), (134, 122), (146, 114), (16, 142), (140, 144)]:
        d.rectangle([tx - 1, ty + 8, tx + 2, ty + 14], fill=(82, 52, 32))
        d.polygon([(tx, ty - 6), (tx - 7, ty + 3), (tx + 7, ty + 3)], fill=(28, 62, 42))
        d.polygon([(tx, ty - 1), (tx - 9, ty + 9), (tx + 9, ty + 9)], fill=(34, 74, 48))

    # Foreground Retro Golden Treasure Chest (bottom-right) & Knight Banner (bottom-left)
    cx2, cy2 = 114, 138
    d.rectangle([cx2, cy2, cx2 + 18, cy2 + 12], fill=(124, 68, 32), outline=(42, 22, 12))
    d.rectangle([cx2, cy2 + 4, cx2 + 18, cy2 + 6], fill=(244, 198, 76))
    d.rectangle([cx2 + 7, cy2 + 3, cx2 + 11, cy2 + 8], fill=(252, 226, 116))
    # Red royal knight shield on bottom-left
    d.polygon([(22, 134), (34, 134), (34, 144), (28, 150), (22, 144)], fill=(156, 30, 46), outline=(244, 198, 76))
    d.line([(28, 136), (28, 147)], fill=(244, 198, 76))
    d.line([(24, 140), (32, 140)], fill=(244, 198, 76))

    return px.resize((size, size), Image.Resampling.NEAREST)


def make_variant(img: Image.Image, variant: str) -> Image.Image:
    if variant == "original":
        return img
    if variant == "anime":
        # Vibrant cel-shaded look: smooth posterize + crisp dark edges
        smooth = img.filter(ImageFilter.MedianFilter(size=5))
        poster = ImageOps.posterize(smooth, 4)
        poster = ImageEnhance.Color(poster).enhance(1.45)
        poster = ImageEnhance.Contrast(poster).enhance(1.18)
        edges = img.convert("L").filter(ImageFilter.FIND_EDGES)
        edges = ImageOps.invert(edges).point(lambda p: 255 if p > 185 else int(p * 0.5))
        edge_rgb = edges.convert("RGB")
        return Image.blend(poster, Image.composite(poster, edge_rgb, edges), 0.35)
    if variant == "retro":
        # Warm 80s retro vintage palette + subtle CRT scanlines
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
        # Authentic crisp 72x72 quantized 16-bit pixel art upscaled with NEAREST
        small = img.resize((72, 72), Image.Resampling.BILINEAR)
        small = ImageEnhance.Color(small).enhance(1.2)
        small = small.quantize(colors=36, method=Image.Quantize.MEDIANCUT).convert("RGB")
        return small.resize(img.size, Image.Resampling.NEAREST)
    if variant == "watercolor":
        # Soft washed brushwork with warm parchment paper tint
        soft = img.filter(ImageFilter.MedianFilter(size=7))
        soft = soft.filter(ImageFilter.SMOOTH_MORE)
        soft = ImageEnhance.Brightness(soft).enhance(1.08)
        soft = ImageEnhance.Color(soft).enhance(1.15)
        paper = Image.new("RGB", img.size, (246, 236, 214))
        return Image.blend(soft, paper, 0.14)
    if variant == "oil":
        # Rich impasto glaze: sharpened detail + warm deep saturation
        oil = img.filter(ImageFilter.ModeFilter(size=5))
        oil = oil.filter(ImageFilter.DETAIL)
        oil = ImageEnhance.Contrast(oil).enhance(1.22)
        oil = ImageEnhance.Color(oil).enhance(1.25)
        r, g, b = oil.split()
        r = r.point(lambda p: min(255, int(p * 1.06)))
        b = b.point(lambda p: int(p * 0.93))
        return Image.merge("RGB", (r, g, b))
    if variant == "dark_fantasy":
        # Dramatic chiaroscuro shadows, crimson-indigo mood, antique gold sheen
        df = ImageEnhance.Brightness(img).enhance(0.76)
        df = ImageEnhance.Contrast(df).enhance(1.38)
        df = ImageEnhance.Color(df).enhance(0.88)
        r, g, b = df.split()
        r = r.point(lambda p: min(255, int(p * 1.08)))
        g = g.point(lambda p: int(p * 0.92))
        b = b.point(lambda p: min(255, int(p * 1.04)))
        return Image.merge("RGB", (r, g, b))
    return img


VARIANTS = ["original", "anime", "retro", "pixel", "watercolor", "oil", "dark_fantasy"]


def load_base_image(item):
    src = item["source"]
    if src == "generated":
        matches = glob.glob(os.path.join(BRAIN_DIR, f"{item['id']}_*.jpg"))
        if not matches:
            raise FileNotFoundError(f"Missing generated artwork for {item['id']}")
        im = Image.open(matches[0]).convert("RGB")
        im = ImageOps.fit(im, (800, 800), method=Image.Resampling.LANCZOS)
        return im
    elif src == "procedural_astrolabe":
        return draw_procedural_astrolabe(800)
    elif src == "procedural_anime":
        return draw_procedural_anime(800)
    elif src == "procedural_retro":
        return draw_procedural_retro_kingdom(800)
    raise ValueError(f"Unknown source: {src}")


manifest = []

for item in CATALOG:
    art_id = item["id"]
    art_dir = os.path.join(OUT_DIR, art_id)
    os.makedirs(art_dir, exist_ok=True)

    base = load_base_image(item)

    # Thumbnail (fast-loading 320x320 webp)
    thumb = base.resize((320, 320), Image.Resampling.LANCZOS)
    thumb.save(os.path.join(art_dir, "thumb.webp"), "WEBP", quality=82)

    # High-quality downloadable original JPG
    base.save(os.path.join(art_dir, "original.jpg"), "JPEG", quality=92, optimize=True)

    variant_urls = {}
    for v in VARIANTS:
        v_img = make_variant(base, v)
        out_path = os.path.join(art_dir, f"{v}.webp")
        v_img.save(out_path, "WEBP", quality=86 if v != "pixel" else 92)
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
    print(f"Processed {art_id} ({item['category']}) -> 7 variants + thumb + download")

with open(os.path.join(OUT_DIR, "manifest.json"), "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2)

# Generate TypeScript catalog module for shared package
ts_content = (
    "// Auto-generated by scripts/generate-gallery.py\n"
    "import type { ArtworkItem, ArtworkCategory } from './types.js';\n\n"
    "export const ARTWORK_CATEGORIES: ArtworkCategory[] = [\n"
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
    "  'Retro Pixel Art',\n"
    "  'Mystery',\n"
    "  'Abstract Art',\n"
    "];\n\n"
    f"export const CURATED_ARTWORK: ArtworkItem[] = {json.dumps(manifest, indent=2)};\n"
)

with open(SHARED_CATALOG, "w", encoding="utf-8") as f:
    f.write(ts_content)

print(f"\nDone! Generated {len(manifest)} artworks covering {len(set(m['category'] for m in manifest))} categories.")
