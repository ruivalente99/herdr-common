#!/usr/bin/env python3
"""Bomb Run standalone pixel-art generator: default cast, 8 decks, props, bombs, blasts, atlases and preview.png.

Uses only the Python standard library. Every SVG is deterministic crispEdges pixel geometry
with zero external images, fonts, or scripts.
Run: python3 tools/build-bomb-run-art.py [--output bomb-run/mods/bomb-run/art] [--sprites bomb-run/mods/bomb-run/sprites] [--preview bomb-run/preview.png]
"""
import argparse
from html import escape
from pathlib import Path
import json
import re
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1]
MOD_DIR = ROOT / "bomb-run/mods/bomb-run"
ART = MOD_DIR / "art"
SPRITES = MOD_DIR / "sprites"
INK = "#11151f"


class Canvas:
    def __init__(self, width, height, title, display_size=None):
        self.width, self.height, self.title = width, height, title
        self.display_size = display_size
        self.pixels = [[None] * width for _ in range(height)]

    def rect(self, x, y, width, height, color):
        for yy in range(max(0, y), min(self.height, y + height)):
            for xx in range(max(0, x), min(self.width, x + width)):
                self.pixels[yy][xx] = color

    def outline(self, color=INK):
        copy = [row[:] for row in self.pixels]
        for y in range(self.height):
            for x in range(self.width):
                if copy[y][x] is not None:
                    continue
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < self.width and 0 <= ny < self.height and copy[ny][nx] is not None:
                        self.pixels[y][x] = color
                        break

    def svg(self):
        dw, dh = self.display_size if self.display_size else (self.width, self.height)
        out = [
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.width} {self.height}" width="{dw}" height="{dh}" shape-rendering="crispEdges">',
            f"<title>{escape(self.title)}</title>",
        ]
        for y, row in enumerate(self.pixels):
            x = 0
            while x < self.width:
                color, end = row[x], x + 1
                while end < self.width and row[end] == color:
                    end += 1
                if color:
                    out.append(f'<rect x="{x}" y="{y}" width="{end - x}" height="1" fill="{color}"/>')
                x = end
        return "\n".join([*out, "</svg>", ""])

    def save(self, path):
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(self.svg())

    def png(self, path, bg="#0b131d", scale=1):
        def rgb(color):
            c = color or bg
            return bytes((int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16)))
        rows = []
        for line in self.pixels:
            row = b"\x00" + b"".join(rgb(color) * scale for color in line)
            for _ in range(scale):
                rows.append(row)
        raw = b"".join(rows)
        w, h = self.width * scale, self.height * scale
        def chunk(kind, data):
            return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        Path(path).write_bytes(
            b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9))
            + chunk(b"IEND", b"")
        )


FONT = {
    "A": "010/101/111/101/101", "B": "110/101/110/101/110", "C": "011/100/100/100/011",
    "D": "110/101/101/101/110", "E": "111/100/110/100/111", "F": "111/100/110/100/100",
    "G": "011/100/101/101/011", "H": "101/101/111/101/101", "I": "111/010/010/010/111",
    "J": "001/001/001/101/010", "K": "101/101/110/101/101", "L": "100/100/100/100/111",
    "M": "10001/11011/10101/10001/10001", "N": "1001/1101/1011/1001/1001",
    "O": "010/101/101/101/010", "P": "110/101/110/100/100", "Q": "010/101/101/111/011",
    "R": "110/101/110/101/101", "S": "011/100/010/001/110", "T": "111/010/010/010/010",
    "U": "101/101/101/101/111", "V": "101/101/101/101/010", "W": "10001/10001/10101/10101/01010",
    "X": "101/101/010/101/101", "Y": "101/101/010/010/010", "Z": "111/001/010/100/111",
    "0": "010/101/101/101/010", "1": "010/110/010/010/111", "2": "110/001/010/100/111",
    "3": "110/001/010/001/110", "4": "101/101/111/001/001", "5": "111/100/110/001/110",
    "6": "011/100/111/101/010", "7": "111/001/010/010/010", "8": "010/101/010/101/010",
    "9": "010/101/111/001/110", " ": "00/00/00/00/00", "-": "000/000/111/000/000",
    ":": "0/1/0/1/0", "/": "001/001/010/100/100", ".": "0/0/0/0/1", "+": "000/010/111/010/000",
}


def draw_text(canvas, text, x, y, color, scale=1):
    cursor = x
    for char in text.upper():
        if char not in FONT:
            continue
        glyph = FONT[char].split("/")
        for gy, line in enumerate(glyph):
            for gx, dot in enumerate(line):
                if dot == "1":
                    canvas.rect(cursor + gx * scale, y + gy * scale, scale, scale, color)
        cursor += (len(glyph[0]) + 1) * scale
    return cursor


def lettering(text, name, color):
    width = sum(len(FONT[c].split("/")[0]) + 1 for c in text) - 1
    p = Canvas(width, 5, text)
    draw_text(p, text, 0, 0, color, scale=1)
    p.save(ART / f"{name}.svg")


# Original 8-character default arcade cast (32x32 pixel art, #11151f outline)
CAST_SPECS = {
    "sapper": {
        "title": "Sapper — pixel art",
        "helm": "#e6edf2", "helm_shade": "#b6c7d6", "visor": "#213647", "eye": "#6bf0ff",
        "suit": "#2d6ea3", "suit_shade": "#1e4b73", "trim": "#f2a944", "boots": "#e87838",
        "crest": "antenna",
    },
    "bot": {
        "title": "Patrol Bot — pixel art",
        "helm": "#768796", "helm_shade": "#505f6e", "visor": "#1c1f29", "eye": "#ff5252",
        "suit": "#536373", "suit_shade": "#384552", "trim": "#e05a47", "boots": "#3d4854",
        "crest": "twin",
    },
    "spark": {
        "title": "Spark — pixel art",
        "helm": "#f2c94c", "helm_shade": "#c99626", "visor": "#1b283b", "eye": "#fff2a6",
        "suit": "#2f4f85", "suit_shade": "#1e3459", "trim": "#f2c94c", "boots": "#d97b29",
        "crest": "bolt",
    },
    "ember": {
        "title": "Ember — pixel art",
        "helm": "#c93b3b", "helm_shade": "#8f2429", "visor": "#241921", "eye": "#ffb84d",
        "suit": "#9e2d35", "suit_shade": "#6b1c24", "trim": "#f59e42", "boots": "#4a272a",
        "crest": "flame",
    },
    "frost": {
        "title": "Frost — pixel art",
        "helm": "#9edcf0", "helm_shade": "#69acc4", "visor": "#182f42", "eye": "#e0fcff",
        "suit": "#4287a8", "suit_shade": "#2b5e78", "trim": "#d9f3fa", "boots": "#34596e",
        "crest": "fin",
    },
    "volt": {
        "title": "Volt — pixel art",
        "helm": "#8c63d9", "helm_shade": "#5d3ea3", "visor": "#1b1630", "eye": "#6cf5e5",
        "suit": "#5a3d9c", "suit_shade": "#3b276e", "trim": "#5ce6d8", "boots": "#393052",
        "crest": "twin",
    },
    "shade": {
        "title": "Shade — pixel art",
        "helm": "#394257", "helm_shade": "#242b3b", "visor": "#131722", "eye": "#7ef0b5",
        "suit": "#2c3447", "suit_shade": "#1c2130", "trim": "#56c997", "boots": "#1f2533",
        "crest": "scarf",
    },
    "titan": {
        "title": "Titan — pixel art",
        "helm": "#5e7d5a", "helm_shade": "#3f593c", "visor": "#1c261c", "eye": "#ffd45e",
        "suit": "#4c6949", "suit_shade": "#334a31", "trim": "#e0b34c", "boots": "#4d4536",
        "crest": "heavy",
    },
}


def build_sprites():
    SPRITES.mkdir(parents=True, exist_ok=True)
    for hero_id, spec in CAST_SPECS.items():
        p = Canvas(32, 32, spec["title"], display_size=(36, 36))
        crest = spec["crest"]
        # Optional head crest / antenna
        if crest == "antenna":
            p.rect(15, 2, 2, 3, spec["helm_shade"])
            p.rect(14, 1, 4, 2, spec["trim"])
        elif crest == "twin":
            p.rect(11, 2, 2, 3, spec["helm_shade"])
            p.rect(19, 2, 2, 3, spec["helm_shade"])
            p.rect(11, 1, 2, 1, spec["eye"])
            p.rect(19, 1, 2, 1, spec["eye"])
        elif crest == "bolt":
            p.rect(15, 1, 3, 2, spec["eye"])
            p.rect(14, 3, 3, 2, spec["helm"])
        elif crest == "flame":
            p.rect(14, 2, 4, 3, spec["trim"])
            p.rect(15, 1, 2, 2, spec["eye"])
        elif crest == "fin":
            p.rect(14, 2, 4, 3, spec["trim"])
            p.rect(15, 1, 2, 2, spec["helm"])
        elif crest == "heavy":
            p.rect(11, 3, 10, 2, spec["trim"])

        # Helmet / head (y = 5..16)
        p.rect(10, 5, 12, 12, spec["helm"])
        p.rect(9, 7, 14, 9, spec["helm"])
        # Shading along right/bottom of helmet
        p.rect(19, 6, 3, 10, spec["helm_shade"])
        p.rect(10, 15, 12, 2, spec["helm_shade"])
        # Highlight pixel on upper left
        p.rect(11, 6, 3, 2, "#ffffff" if hero_id in ("sapper", "frost") else spec["trim"])

        # Visor & eyes (y = 9..14)
        p.rect(11, 9, 10, 5, spec["visor"])
        if hero_id == "bot":
            # Cyclops scanner eye
            p.rect(13, 10, 6, 3, spec["eye"])
            p.rect(15, 11, 2, 1, "#ffd4d4")
        else:
            p.rect(12, 10, 2, 3, spec["eye"])
            p.rect(18, 10, 2, 3, spec["eye"])

        # Torso & shoulders (y = 17..25)
        if crest == "heavy":
            p.rect(7, 17, 18, 9, spec["suit"])
            p.rect(7, 17, 4, 4, spec["trim"])
            p.rect(21, 17, 4, 4, spec["trim"])
        else:
            p.rect(9, 17, 14, 9, spec["suit"])
            p.rect(8, 19, 2, 6, spec["suit_shade"])
            p.rect(22, 19, 2, 6, spec["suit_shade"])
        # Torso shading + chest emblem + belt
        p.rect(19, 18, 4, 7, spec["suit_shade"])
        p.rect(14, 19, 4, 3, spec["trim"])
        p.rect(15, 20, 2, 1, spec["eye"])
        p.rect(10, 24, 12, 2, spec["trim"])
        if crest == "scarf":
            p.rect(9, 16, 14, 2, spec["trim"])
            p.rect(21, 17, 3, 5, spec["trim"])

        # Gloves at outer arms
        p.rect(8, 23, 2, 2, spec["boots"])
        p.rect(22, 23, 2, 2, spec["boots"])

        # Legs & boots (y = 26..30)
        p.rect(11, 26, 4, 2, spec["suit_shade"])
        p.rect(17, 26, 4, 2, spec["suit_shade"])
        p.rect(10, 28, 5, 3, spec["boots"])
        p.rect(17, 28, 5, 3, spec["boots"])

        p.outline(INK)
        p.save(SPRITES / f"{hero_id}.svg")


def deck(spec):
    p = Canvas(208, 224, f"{spec['name']} — pixel-art deck")
    p.rect(0, 0, 208, 224, "#080e16")
    p.rect(0, 0, 208, 30, "#1c2a37")
    p.rect(0, 0, 208, 2, "#607380")
    # Forward viewports
    for x, width in [(12, 49), (65, 78), (147, 49)]:
        p.rect(x - 2, 5, width + 4, 20, "#344654")
        p.rect(x, 6, width, 16, "#060d18")
        p.rect(x + 1, 7, width - 2, 1, "#42637b")
        for i in range(6):
            sx, sy = x + 4 + (i * 13 + x) % (width - 8), 10 + (i * 7) % 10
            p.rect(sx, sy, 1 if i % 2 else 2, 1, "#93a7bd")
    # Walkable floor
    p.rect(0, 30, 208, 178, "#192732")
    for y in range(32, 208, 16):
        for x in range(0, 208, 16):
            p.rect(x, y, 16, 16, "#1d2c37" if (x + y) % 32 else "#202f39")
            p.rect(x + 1, y + 15, 14, 1, "#14232d")
            if (x * 3 + y) % 48 == 0:
                p.rect(x + 3, y + 3, 1, 1, "#3a4b56")
                p.rect(x + 12, y + 12, 1, 1, "#101d27")
    # Outer collision walls
    for x, y, w, h in [(0, 30, 208, 18), (0, 192, 208, 16), (0, 48, 16, 144), (192, 48, 16, 144)]:
        p.rect(x, y, w, h, "#0c1824")
        p.rect(x + 2, y + 2, max(1, w - 4), max(1, h - 4), "#344554")
    p.rect(16, 45, 176, 2, "#72919b")
    p.rect(16, 191, 176, 2, "#72919b")
    p.rect(13, 48, 2, 144, "#58717c")
    p.rect(193, 48, 2, 144, "#58717c")
    # Wall control banks
    for x in range(23, 190, 24):
        p.rect(x, 34, 17, 7, "#111f2b")
        p.rect(x + 2, 35, 7, 3, "#365c6d")
        p.rect(x + 3, 35, 3, 1, "#8ab2b8")
        p.rect(x + 11, 36, 2, 2, "#bf7258")
        p.rect(x + 14, 36, 1, 2, "#dbc080")
        p.rect(x, 197, 15, 3, "#172a37")
        p.rect(x + 2, 198, 6, 1, "#86a8b2")
    for y in range(54, 185, 24):
        for x in (4, 198):
            p.rect(x, y, 6, 16, "#172330")
            for dy in (2, 5, 8, 11):
                p.rect(x + 1, y + dy, 4, 1, "#516572")
            p.rect(x + 2, y + 18, 2, 2, "#d8a85f")
    # Lower service hatch and hazard chevrons
    p.rect(0, 208, 208, 16, "#14212c")
    p.rect(60, 211, 88, 11, "#263b49")
    p.rect(63, 214, 82, 6, "#0b1722")
    p.rect(100, 214, 8, 6, "#4e6770")
    for x in list(range(20, 54, 6)) + list(range(156, 190, 6)):
        p.rect(x, 211, 3, 2, "#9b7952")
        p.rect(x + 1, 213, 3, 2, "#9b7952")

    zone = spec["id"]
    accent = spec["accent"]
    if zone == "reactor":
        p.rect(10, 4, 188, 22, "#0a1724")
        for cx in (34, 78, 130, 174):
            p.rect(cx - 10, 6, 20, 18, "#29465c")
            p.rect(cx - 8, 8, 16, 14, "#0d2236")
            p.rect(cx - 5, 10, 10, 10, "#35a4a0")
            p.rect(cx - 2, 12, 4, 6, "#a6fff2")
        p.rect(103, 48, 2, 144, "#234a54")
        p.rect(16, 119, 176, 2, "#234a54")
    elif zone == "hangar":
        p.rect(10, 4, 188, 21, "#0a1422")
        p.rect(14, 6, 180, 17, "#14243a")
        for x in range(18, 194, 12):
            p.rect(x, 6, 5, 2, accent)
        for y in range(56, 187, 24):
            for x in (20, 184):
                p.rect(x, y, 4, 8, "#7d704a")
                p.rect(x + 2, y + 6, 4, 2, "#7d704a")
        p.rect(96, 48, 1, 144, "#3d4b52")
        p.rect(111, 48, 1, 144, "#3d4b52")
    elif zone == "cryo":
        p.rect(10, 4, 188, 21, "#153543")
        for x in range(14, 192, 22):
            p.rect(x, 6, 18, 16, "#366477")
            p.rect(x + 2, 8, 14, 12, "#224c65")
            p.rect(x + 3, 9, 3, 8, "#91c7d2")
            p.rect(x + 11, 16, 3, 3, "#b0d7dc")
        for y in range(48, 192, 8):
            p.rect(15, y, 2 + y % 3, 3, "#83b1c3")
            p.rect(191, y, 2, 4, "#83b1c3")
    elif zone == "cargo":
        p.rect(10, 4, 188, 21, "#211c25")
        for x in range(15, 195, 30):
            p.rect(x, 6, 25, 16, "#645149")
            p.rect(x + 2, 8, 21, 12, "#302c32")
            for xx in range(x + 4, x + 23, 4):
                p.rect(xx, 9, 1, 10, "#8e7660")
            p.rect(x + 9, 12, 6, 3, "#c2a87b")
        for x in (24, 80, 136):
            for y in (54, 118, 174):
                p.rect(x, y, 40, 1, "#665344")
                p.rect(x, y, 1, 9, "#665344")
    elif zone == "engine":
        p.rect(10, 4, 188, 21, "#211823")
        for x in (28, 72, 116, 160):
            p.rect(x, 5, 21, 19, "#7a4d48")
            p.rect(x - 2, 9, 25, 11, "#573b42")
            p.rect(x + 3, 8, 15, 13, "#211f2c")
            p.rect(x + 5, 11, 11, 7, "#db8e53")
            p.rect(x + 8, 12, 5, 5, "#ffe1a0")
        for y in range(56, 190, 16):
            for x in (4, 197):
                p.rect(x, y, 8, 5, "#bd6f4e")
                p.rect(x + 2, y, 1, 5, "#f4af72")
        for y in (82, 146):
            p.rect(20, y, 168, 1, "#553f3b")
    elif zone == "bridge":
        p.rect(9, 4, 190, 22, "#627091")
        p.rect(12, 6, 184, 17, "#090f23")
        p.rect(18, 21, 172, 2, "#344f79")
        for x in range(18, 192, 15):
            p.rect(x, 8 + x % 9, 1, 1, "#b8b2f0")
        for x in (44, 80, 128, 164):
            p.rect(x, 6, 2, 17, "#627091")
        for x in (27, 180):
            p.rect(x, 48, 1, 143, "#565577")
        p.rect(36, 185, 136, 2, "#565577")
    elif zone == "detention":
        p.rect(10, 4, 188, 21, "#121c24")
        for x in range(14, 194, 23):
            p.rect(x, 5, 18, 19, "#586757")
            p.rect(x + 2, 7, 14, 14, "#0a1720")
            for xx in range(x + 3, x + 15, 4):
                p.rect(xx, 7, 1, 14, "#84927b")
            p.rect(x + 6, 22, 5, 1, "#b95d54")
        for y in range(54, 190, 24):
            p.rect(8, y, 2, 8, "#aaba83")
            p.rect(198, y, 2, 8, "#aaba83")
    elif zone == "foundry":
        p.rect(10, 4, 188, 21, "#2c2327")
        for x in range(16, 194, 32):
            p.rect(x, 6, 24, 8, "#705244")
            p.rect(x + 2, 7, 20, 2, "#b78655")
            p.rect(x + 8, 12, 8, 9, "#18232b")
            p.rect(x + 10, 13, 4, 6, "#f1bd62")
        for y in (65, 113, 161):
            p.rect(18, y, 172, 5, "#161f28")
            for x in range(20, 190, 6):
                p.rect(x, y + 1, 2, 3, "#5c5446")

    replacements = {
        "#1d2c37": spec["floor"], "#202f39": spec["floor"],
        "#344554": spec["wall"], "#72919b": accent,
    }
    p.pixels = [[replacements.get(color, color) for color in line] for line in p.pixels]
    p.save(ART / f"deck-{zone}.svg")


def zone_props():
    for kind in ("barricade", "cryo-pod", "cargo-rack", "turbine", "terminal", "cell-door", "press"):
        p = Canvas(16, 16, kind.replace("-", " "))
        p.rect(1, 13, 14, 3, "#0a1320")
        if kind == "barricade":
            p.rect(1, 3, 14, 10, "#273541")
            p.rect(2, 4, 12, 2, "#a1a99c")
            p.rect(2, 7, 12, 4, "#a8894a")
            for x in (2, 7, 12):
                p.rect(x, 7, 2, 2, "#233440")
                p.rect(x + 1, 9, 2, 2, "#233440")
        elif kind == "cryo-pod":
            p.rect(3, 0, 10, 14, "#374f61")
            p.rect(4, 1, 8, 2, "#abc3cc")
            p.rect(4, 4, 8, 7, "#4e8da5")
            p.rect(5, 4, 2, 7, "#98d1d9")
            p.rect(8, 5, 2, 4, "#c7e9dd")
            p.rect(5, 12, 6, 2, "#8198a5")
        elif kind == "cargo-rack":
            p.rect(1, 2, 14, 12, "#2a2630")
            for x in (2, 11):
                p.rect(x, 1, 2, 13, "#9b8c76")
            for y in (3, 8):
                p.rect(4, y, 7, 4, "#6e746e")
                p.rect(5, y, 2, 3, "#c2c3a9")
                p.rect(2, y + 4, 11, 1, "#705748")
        elif kind == "turbine":
            p.rect(3, 1, 10, 13, "#985e4c")
            p.rect(1, 4, 14, 7, "#985e4c")
            p.rect(4, 3, 8, 9, "#242937")
            for x, y in ((5, 4), (9, 6), (7, 9), (3, 7)):
                p.rect(x, y, 4, 2, "#bfac8a")
            p.rect(7, 6, 2, 3, "#eeac63")
        elif kind == "terminal":
            p.rect(1, 1, 14, 9, "#69789b")
            p.rect(2, 2, 12, 6, "#233658")
            p.rect(3, 3, 5, 1, "#a2bad6")
            p.rect(3, 5, 9, 1, "#738ed1")
            p.rect(3, 10, 10, 4, "#3d4665")
            for x in range(4, 12, 2):
                p.rect(x, 11, 1, 1, "#b8b2f0")
        elif kind == "cell-door":
            p.rect(1, 0, 14, 14, "#5c6e60")
            p.rect(3, 2, 10, 11, "#13232a")
            for x in (4, 7, 10):
                p.rect(x, 2, 1, 11, "#9ba990")
            p.rect(1, 6, 2, 2, "#d27960")
        else:
            p.rect(1, 0, 14, 3, "#c09b6d")
            for x in (2, 11):
                p.rect(x, 3, 3, 10, "#82664b")
                p.rect(x, 4, 1, 6, "#d4af7b")
            p.rect(6, 3, 4, 5, "#c3ba9a")
            p.rect(5, 8, 6, 2, "#4d5151")
            p.rect(2, 13, 12, 2, "#ab7946")
        p.save(ART / f"{kind}.svg")


def pickups():
    glyphs = {
        "range": ("#f2bd66", [(7, 3, 2, 10), (3, 7, 10, 2), (5, 4, 6, 1), (5, 11, 6, 1)]),
        "nova": ("#ef9678", [(6, 3, 4, 10), (3, 6, 10, 4), (4, 4, 2, 2), (10, 10, 2, 2), (4, 10, 2, 2), (10, 4, 2, 2)]),
        "echo": ("#c2b0ef", [(3, 4, 6, 2), (3, 4, 2, 6), (3, 8, 6, 2), (7, 6, 6, 2), (11, 6, 2, 6), (7, 10, 6, 2)]),
        "rack": ("#9ccc8e", [(3, 4, 10, 2), (3, 7, 10, 2), (3, 10, 10, 2), (4, 3, 2, 10)]),
        "line": ("#78ced1", [(3, 6, 2, 4), (6, 6, 2, 4), (9, 6, 2, 4), (11, 4, 2, 8)]),
        "speed": ("#8fbaf2", [(3, 3, 2, 3), (5, 5, 2, 3), (3, 8, 2, 4), (8, 3, 2, 3), (10, 5, 2, 3), (8, 8, 2, 4)]),
    }
    for name, (color, marks) in glyphs.items():
        p = Canvas(16, 16, f"{name} power-up")
        p.rect(2, 0, 12, 16, "#0b1420")
        p.rect(0, 2, 16, 12, "#0b1420")
        p.rect(2, 1, 12, 14, color)
        p.rect(1, 2, 14, 12, color)
        p.rect(3, 3, 10, 10, "#1c2a38")
        for x, y, w, h in marks:
            p.rect(x, y, w, h, color)
        p.rect(7, 7, 2, 2, "#f4efd6")
        p.save(ART / f"buff-{name}.svg")


def props():
    # Power console pylon
    p = Canvas(16, 16, "Power console")
    p.rect(1, 13, 14, 3, "#080e17")
    p.rect(2, 1, 12, 13, "#0b1420")
    p.rect(3, 0, 10, 1, "#0b1420")
    p.rect(3, 1, 10, 2, "#617787")
    p.rect(2, 3, 12, 9, "#344a59")
    p.rect(3, 3, 1, 8, "#83939a")
    p.rect(12, 3, 1, 9, "#1c2b3a")
    p.rect(5, 4, 6, 3, "#101e2b")
    p.rect(6, 5, 4, 1, "#64c7b8")
    for y in (8, 10):
        p.rect(5, y, 6, 1, "#192937")
    p.rect(4, 12, 8, 2, "#263847")
    p.rect(6, 12, 1, 1, "#e89c54")
    p.rect(9, 12, 1, 1, "#68d8c8")
    p.save(ART / "console.svg")

    # Destructible energy crate (2 subtle glow phases)
    for phase in (0, 1):
        p = Canvas(16, 18, "Destructible energy crate")
        p.rect(2, 15, 12, 3, "#0b1420")
        p.rect(2, 2, 12, 13, "#0b1420")
        p.rect(3, 3, 10, 11, "#6b543b")
        p.rect(4, 4, 8, 9, "#8c6d48")
        p.rect(4, 4, 8, 2, "#b5905c")
        # Diagonal brace & glowing core
        p.rect(5, 6, 6, 5, "#263847")
        p.rect(6, 7, 4, 3, "#54bfa8" if phase == 0 else "#8af2d8")
        p.rect(7, 8, 2, 1, "#e0fff7")
        for x, y in ((3, 3), (12, 3), (3, 13), (12, 13)):
            p.rect(x, y, 1, 1, "#d4c39c")
        p.save(ART / f"crate-{phase}.svg")

    # Classic pixel-art round bomb with sizzling fuse (3 phases)
    for phase in (0, 1, 2):
        p = Canvas(16, 16, "Armed bomb")
        p.rect(3, 13, 10, 2, "#0b1420")
        # Fuse stem
        p.rect(8, 2, 2, 2, "#a88f6c")
        p.rect(10, 1, 2, 2, "#d4b587")
        # Sparkling fuse tip
        spark = ["#ff8a3d", "#ffe066", "#ffffff"][phase]
        halo = ["#c94a38", "#f49846", "#ff6b4a"][phase]
        p.rect(11 + (phase % 2), 0, 3, 3, halo)
        p.rect(12, 1, 2, 1, spark)
        # Bomb sphere outline & shading
        for x, y, w, h in [(5, 4, 6, 10), (3, 6, 10, 6), (4, 5, 8, 8)]:
            p.rect(x, y, w, h, "#0e151f")
        body = ["#2d3c4d", "#3a4659", "#4f3b44"][phase]
        p.rect(5, 5, 6, 8, body)
        p.rect(4, 6, 8, 6, body)
        # Specular shine + pulsing hazard core
        p.rect(5, 6, 2, 2, "#8ea9bd")
        p.rect(6, 6, 1, 1, "#d8e9f2")
        p.rect(7, 9, 3, 2, ["#c95342", "#f58a42", "#fff0a6"][phase])
        p.save(ART / f"bomb-{phase}.svg")

    # Plasma blast tongues (horizontal & vertical, 3 frames)
    for phase in range(3):
        p = Canvas(16, 16, "Plasma blast")
        for x in range(16):
            spread = [3, 4, 5, 4][(x + phase) % 4]
            p.rect(x, 8 - spread, 1, spread * 2, "#c64e38")
            p.rect(x, 9 - spread, 1, spread * 2 - 2, "#f49946")
            p.rect(x, 7 + (x + phase) % 2, 1, 2, "#ffe5a0")
        p.save(ART / f"blast-h-{phase}.svg")
        p.pixels = [list(line) for line in zip(*p.pixels)]
        p.save(ART / f"blast-v-{phase}.svg")

    # Ground shadow & Echo warning beacon
    p = Canvas(16, 16, "Ground shadow")
    p.rect(4, 12, 8, 3, "#0a1420")
    p.rect(2, 13, 12, 1, "#0a1420")
    p.save(ART / "shadow.svg")

    p = Canvas(16, 16, "Echo blast warning — not a pickup")
    for x, y, w, h in [(0, 0, 5, 2), (0, 0, 2, 5), (11, 0, 5, 2), (14, 0, 2, 5),
                       (0, 14, 5, 2), (0, 11, 2, 5), (11, 14, 5, 2), (14, 11, 2, 5)]:
        p.rect(x, y, w, h, "#ef9678")
    for x, y, w, h in [(5, 4, 6, 2), (9, 6, 2, 2), (5, 8, 6, 1), (5, 9, 2, 2), (5, 11, 6, 1)]:
        p.rect(x, y, w, h, "#f2bd66")
    p.save(ART / "echo-beacon.svg")


def actors():
    actor_dir = ART / "actors"
    if actor_dir.exists():
        for old in actor_dir.glob("*.svg"):
            old.unlink()
    rects = re.compile(r'<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="(#[0-9a-f]{6})"/>')
    for path in sorted(SPRITES.glob("*.svg")):
        src = Canvas(32, 32, path.stem)
        for x, y, w, h, color in rects.findall(path.read_text()):
            src.rect(int(x), int(y), int(w), int(h), color)
        if not any(any(row) for row in src.pixels):
            continue
        for facing in ("down", "up", "left", "right"):
            atlas = Canvas(96, 32, f"{path.stem} — {facing}: idle, left stride, right stride")
            rear = src.pixels[7][11] or src.pixels[6][12] or "#3e5061"
            for phase in range(3):
                for y, line in enumerate(src.pixels):
                    for x, color in enumerate(line):
                        if color is None:
                            continue
                        xx, yy = x, y
                        if phase and y >= 27 and 10 <= x <= 21:
                            leading = (x < 16) == (phase == 1)
                            yy = y - (1 if leading else 0)
                            xx += (-1 if x < 16 else 1) if leading else 0
                        if phase and 20 <= y <= 25 and (x < 11 or x > 20):
                            yy += (1 if x < 16 else -1) * (1 if phase == 1 else -1)
                        if facing == "up":
                            if 8 <= y <= 16 and 9 <= x <= 22 and color != INK:
                                color = rear
                            elif 10 <= y <= 15 and 10 <= x <= 21:
                                color = rear
                        if facing in ("left", "right"):
                            xx = 16 + round((xx - 16) * 0.8)
                            if y < 18:
                                xx += 1
                        if facing == "left":
                            xx = 31 - xx
                        if 0 <= xx < 32 and 0 <= yy < 32:
                            atlas.rect(phase * 32 + xx, yy, 1, 1, color)
            atlas.save(ART / f"actors/{path.stem}-{facing}.svg")


def load_decks():
    raw = (MOD_DIR / "decks.js").read_text()
    # Extract JSON-like array from decks.js via simple JS-to-JSON conversion
    body = raw.split("export const DEFAULT_DECKS =", 1)[1].strip().rstrip(";")
    body = re.sub(r'(\{|,)\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*:', r'\1 "\2":', body)
    body = re.sub(r',\s*([}\]])', r'\1', body)
    return json.loads(body)


BIG_FONT = {
    "B": ["11110", "11011", "11110", "11011", "11011", "11110"],
    "O": ["01110", "11011", "11011", "11011", "11011", "01110"],
    "M": ["1100011", "1110111", "1111111", "1101011", "1100011", "1100011"],
    "R": ["11110", "11011", "11011", "11110", "11011", "11011"],
    "U": ["11011", "11011", "11011", "11011", "11011", "01110"],
    "N": ["110011", "111011", "111111", "110111", "110011", "110011"],
    " ": ["000", "000", "000", "000", "000", "000"],
}


def blend(c1, c2, t):
    r1, g1, b1 = int(c1[1:3], 16), int(c1[3:5], 16), int(c1[5:7], 16)
    r2, g2, b2 = int(c2[1:3], 16), int(c2[3:5], 16), int(c2[5:7], 16)
    r = max(0, min(255, round(r1 + (r2 - r1) * t)))
    g = max(0, min(255, round(g1 + (g2 - g1) * t)))
    b = max(0, min(255, round(b1 + (b2 - b1) * t)))
    return f"#{r:02x}{g:02x}{b:02x}"


def render_preview(specs, destination):
    """Generates a 1600x1000 (320x200 @ 5x) pixel-art poster matching the layout previews."""
    w, h = 320, 200
    p = Canvas(w, h, "Bomb Run — Herdr Mod")

    # 1. Atmospheric dark night-to-arcade-horizon gradient
    for y in range(h):
        if y < 60:
            col = blend("#0c111e", "#111829", y / 60)
        elif y < 148:
            col = blend("#111829", "#1c2238", (y - 60) / 88)
        else:
            col = blend("#191e30", "#0e131f", (y - 148) / 52)
        p.rect(0, y, w, 1, col)

    # Subtle radial warm blast glow behind centerpiece (cx=160, cy=114)
    for y in range(56, 162):
        for x in range(72, 248):
            dx, dy = (x - 160) / 86.0, (y - 114) / 52.0
            dist = (dx * dx + dy * dy) ** 0.5
            if dist < 1.0:
                strength = (1.0 - dist) ** 2 * 0.42
                p.pixels[y][x] = blend(p.pixels[y][x], "#f28a3d" if dist < 0.55 else "#327a8c", strength)

    # Subtle corner dither dots (like Doomsday Heroes banner)
    for y in range(8, 52, 3):
        for x in range(8, 54 - (y - 8), 3):
            p.rect(x, y, 1, 1, "#203247")
            p.rect(w - 1 - x, y, 1, 1, "#3b2330")

    # 2. Outer crisp frame & corner accent gems
    p.rect(5, 5, w - 10, 1, "#4a5c75")
    p.rect(5, h - 6, w - 10, 1, "#4a5c75")
    p.rect(5, 5, 1, h - 10, "#4a5c75")
    p.rect(w - 6, 5, 1, h - 10, "#4a5c75")
    for gx, gy, gcol in [(4, 4, "#68d8c8"), (w - 7, 4, "#f2bd66"), (4, h - 7, "#ef7658"), (w - 7, h - 7, "#a9a6f2")]:
        p.rect(gx, gy, 3, 3, "#0b101b")
        p.rect(gx + 1, gy + 1, 1, 1, gcol)

    # 3. Top micro-tags
    draw_text(p, "STANDALONE - OVERRIDABLE", 13, 10, "#85c7e8", scale=1)
    draw_text(p, "HERDR MOD", w - 53, 10, "#76e6a8", scale=1)

    # 4. Giant metallic pixel-art title: BOMB RUN (scale=3, 18 px tall)
    title_text = "BOMB RUN"
    scale_t = 3
    total_w = sum(len(BIG_FONT[c][0]) * scale_t + scale_t for c in title_text) - scale_t
    tx = (w - total_w) // 2
    ty = 21
    grad = [
        "#fff7db", "#fff1c2", "#ffe28a", "#ffd059", "#f7b543", "#ed9436",
        "#e07b2d", "#cf6327", "#bd4f22", "#e88a35", "#f7b84b", "#ffd76e",
        "#f2a13c", "#db712b", "#bf4f22", "#9e3c1b", "#8a3217", "#702612",
    ]
    # Drop shadow
    cursor = tx
    for ch in title_text:
        rows = BIG_FONT[ch]
        for ry, row in enumerate(rows):
            for rx, bit in enumerate(row):
                if bit == "1":
                    p.rect(cursor + rx * scale_t + 2, ty + ry * scale_t + 2, scale_t, scale_t, "#070b12")
                    p.rect(cursor + rx * scale_t - 1, ty + ry * scale_t, scale_t + 2, scale_t + 1, "#070b12")
        cursor += (len(rows[0]) + 1) * scale_t
    # Main metallic gradient glyphs
    cursor = tx
    for ch in title_text:
        rows = BIG_FONT[ch]
        for ry, row in enumerate(rows):
            for rx, bit in enumerate(row):
                if bit == "1":
                    for sy in range(scale_t):
                        gy = ry * scale_t + sy
                        col = grad[min(len(grad) - 1, gy)]
                        p.rect(cursor + rx * scale_t, ty + gy, scale_t, 1, col)
                    if ry == 0:
                        p.rect(cursor + rx * scale_t, ty, scale_t, 1, "#ffffff")
        cursor += (len(rows[0]) + 1) * scale_t

    # 5. Accent divider rule & subtitle
    p.rect(74, 44, 52, 1, "#58c9b9")
    p.rect(126, 44, 68, 1, "#f2bd66")
    p.rect(194, 44, 52, 1, "#ef7658")
    sub = "8 DECKS - 8 HEROES - SKINNABLE BY ANY LAYOUT"
    sub_w = sum(len(FONT[c].split("/")[0]) + 1 for c in sub) - 1
    draw_text(p, sub, (w - sub_w) // 2, 49, "#e6edf2", scale=1)

    # 6. Background sci-fi arcade deck towers (left & right silhouettes)
    left_towers = [(12, 92, 20, 62, "#68d8c8"), (35, 76, 22, 78, "#68d8c8"), (60, 102, 18, 52, "#f2bd66"), (81, 114, 16, 40, "#68d8c8")]
    right_towers = [(223, 112, 16, 42, "#ef9678"), (242, 96, 18, 58, "#f2bd66"), (263, 78, 22, 76, "#ef9678"), (288, 90, 20, 64, "#c2b0ef")]
    for bx, by, bw, bh, win_col in left_towers + right_towers:
        p.rect(bx, by, bw, bh, "#141d2e")
        p.rect(bx + 1, by, bw - 2, 2, "#24344d")
        for wy in range(by + 6, by + bh - 6, 7):
            for wx in range(bx + 4, bx + bw - 4, 5):
                if (wx * 3 + wy) % 7 != 0:
                    p.rect(wx, wy, 2, 2, win_col if (wx + wy) % 5 == 0 else "#2a4563")

    # Star/ember particles in the sky
    sparks = [
        (106, 66, "#68d8c8"), (118, 82, "#ffd166"), (130, 62, "#e6edf2"), (144, 70, "#ef9678"),
        (178, 64, "#68d8c8"), (194, 74, "#ffd166"), (210, 66, "#e6edf2"), (204, 88, "#ef9678"),
        (98, 96, "#ffd166"), (220, 94, "#68d8c8"), (122, 134, "#f49946"), (198, 136, "#f49946"),
        (140, 146, "#68d8c8"), (182, 144, "#ffd166"),
    ]
    for sx, sy, scol in sparks:
        p.rect(sx, sy, 1, 1, scol)

    # 7. Centerpiece: Arcade Blast Cross + Glowing Portal Ring + Giant Sizzling Bomb!
    cx, cy = 160, 108
    # Horizontal & vertical fiery plasma cross rays behind the bomb
    for x in range(92, 229):
        dist = abs(x - cx)
        spread = max(1, int(8 - dist * 0.08 + ((x // 3) % 2)))
        p.rect(x, cy - spread, 1, spread * 2, "#b53b2c")
        if spread > 2:
            p.rect(x, cy - spread + 2, 1, (spread - 2) * 2, "#f2913d")
        if spread > 4:
            p.rect(x, cy - 2, 1, 4, "#fff0a6")
    for y in range(62, 152):
        dist = abs(y - cy)
        spread = max(1, int(7 - dist * 0.11 + ((y // 3) % 2)))
        p.rect(cx - spread, y, spread * 2, 1, "#b53b2c")
        if spread > 2:
            p.rect(cx - spread + 2, y, (spread - 2) * 2, 1, "#f2913d")
        if spread > 4:
            p.rect(cx - 2, y, 4, 1, "#fff0a6")

    # Stepped glowing cyan/gold ring frame around the center bomb
    for y in range(cy - 32, cy + 33):
        for x in range(cx - 32, cx + 33):
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
            if 26.5 <= d <= 30.5:
                p.pixels[y][x] = "#68e6c8" if (x + y) % 2 == 0 else "#3eb8a6"
            elif 24.5 <= d < 26.5:
                p.pixels[y][x] = "#162d38"
            elif d < 24.5:
                # Subtle striped dark chamber interior
                p.pixels[y][x] = "#121f2e" if (x + y) % 4 else "#17293b"

    # Paste giant 3x sizzling bomb right in the center of the ring!
    rects_re = re.compile(r'<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="(#[0-9a-f]{6})"')

    def paste_svg(svg_path, x, y, scale=1):
        for sx, sy, sw, sh, color in rects_re.findall(Path(svg_path).read_text()):
            p.rect(x + int(sx) * scale, y + int(sy) * scale, int(sw) * scale, int(sh) * scale, color)

    paste_svg(ART / "bomb-1.svg", cx - 24, cy - 24, scale=3)

    # Flanking pixel-art props: crates, echo beacon & buff badges
    paste_svg(ART / "crate-0.svg", 92, 134, scale=1)
    paste_svg(ART / "crate-1.svg", 212, 134, scale=1)
    paste_svg(ART / "echo-beacon.svg", 112, 135, scale=1)
    paste_svg(ART / "buff-nova.svg", 192, 135, scale=1)
    # Small buff icons floating symmetrically
    for bx, by, bname in [(82, 74, "range"), (102, 74, "rack"), (202, 74, "line"), (222, 74, "speed")]:
        paste_svg(ART / f"buff-{bname}.svg", bx, by, scale=1)

    # 8. Bottom tiled steel deck platform
    p.rect(6, 152, w - 12, 2, "#59738c")
    p.rect(6, 154, w - 12, 40, "#182130")
    for y in range(154, 194, 8):
        p.rect(6, y, w - 12, 1, "#101722")
        offset = 0 if (y // 8) % 2 == 0 else 8
        for x in range(6 + offset, w - 6, 16):
            p.rect(x, y, 1, 8, "#101722")
    # Subtle glowing floor strip along bottom edge
    for i, x in enumerate(range(22, w - 26, 36)):
        p.rect(x, 189, 18, 2, "#68d8c8" if i < 4 else "#ef7658")

    # 9. Full 8-character default cast lined up across the bottom deck!
    lineup = ["sapper", "spark", "frost", "volt", "ember", "shade", "titan", "bot"]
    start_x = 16
    step_x = 36
    for idx, hero in enumerate(lineup):
        hx = start_x + idx * step_x
        hy = 152
        # Ground shadow
        p.rect(hx + 7, hy + 29, 18, 3, "#090e17")
        paste_svg(SPRITES / f"{hero}.svg", hx, hy, scale=1)

    # Little glowing spark clash between Sapper/Volt (left team) and Ember/Bot (right team)
    p.rect(159, 166, 2, 6, "#fff5cc")
    p.rect(157, 168, 6, 2, "#fff5cc")
    p.rect(158, 167, 4, 4, "#ffd166")

    p.png(destination, scale=5)


def main(preview=None):
    ART.mkdir(parents=True, exist_ok=True)
    build_sprites()
    specs = load_decks()
    for spec in specs:
        deck(spec)
    props()
    zone_props()
    pickups()
    actors()
    for text, name, color in [
        ("BOMB RUN", "title", "#e4d7b4"),
        ("CLEAR THE DECK", "mission", "#93b7b5"),
        ("DECK SECURED", "victory", "#b8d5a5"),
        ("SIGNAL LOST", "defeat", "#dd9b86"),
        ("ON STANDBY", "paused", "#e4d7b4"),
    ]:
        lettering(text, name, color)
    if preview:
        render_preview(specs, preview)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ART, help="Destination for generated art SVGs")
    parser.add_argument("--sprites", type=Path, default=SPRITES, help="Destination for generated default character sprites")
    parser.add_argument("--preview", type=Path, help="Optional preview.png destination")
    args = parser.parse_args()
    ART = args.output
    SPRITES = args.sprites
    main(args.preview)
