#!/usr/bin/env python3
"""Deterministic 1040x640 pixel-poster preview generator for the Usage Radar Herdr mod.

Zero external dependencies (Python 3 stdlib only).
Run: python3 tools/build-usage-radar-preview.py [--output usage-radar/preview.png]
"""
import argparse
from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / "usage-radar/preview.png"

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
    "6": "011/100/111/101/111", "7": "111/001/010/010/010", "8": "111/101/111/101/111",
    "9": "111/101/111/001/110", "-": "000/000/111/000/000", ".": "0/0/0/0/1",
    ":": "0/1/0/1/0", "/": "001/001/010/100/100", "+": "000/010/111/010/000",
    "!": "1/1/1/0/1", "$": "010/111/100/011/010", "%": "101/001/010/100/101",
    "(": "01/10/10/10/01", ")": "10/01/01/01/10", " ": "00/00/00/00/00",
}

BG = "#0b111c"
CHROME = "#141b2a"
SURFACE = "#101622"
RAISED = "#1b2435"
SELECTED = "#19293e"
BORDER = "#2a354b"
TEXT = "#e6edf7"
MUTED = "#93a3ba"
DIM = "#607089"
MINT = "#34d399"
CYAN = "#38bdf8"
GOLD = "#f5b856"
CORAL = "#f43f5e"
PURPLE = "#a78bfa"


def hex_rgb(c):
    return (int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16))


def blend(c1, c2, t):
    r1, g1, b1 = hex_rgb(c1)
    r2, g2, b2 = hex_rgb(c2)
    return "#{:02x}{:02x}{:02x}".format(
        int(r1 + (r2 - r1) * t),
        int(g1 + (g2 - g1) * t),
        int(b1 + (b2 - b1) * t),
    )


class Poster:
    def __init__(self, width=520, height=320):
        self.w = width
        self.h = height
        self.px = [[BG] * width for _ in range(height)]

    def set(self, x, y, color):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[y][x] = color

    def rect(self, x, y, w, h, color):
        x0, y0 = max(0, x), max(0, y)
        x1, y1 = min(self.w, x + w), min(self.h, y + h)
        for yy in range(y0, y1):
            row = self.px[yy]
            for xx in range(x0, x1):
                row[xx] = color

    def frame(self, x, y, w, h, fill, border, radius=3):
        self.rect(x + radius, y, w - 2 * radius, h, fill)
        self.rect(x, y + radius, w, h - 2 * radius, fill)
        if radius >= 2:
            self.rect(x + 1, y + 1, w - 2, h - 2, fill)
        self.rect(x + radius, y, w - 2 * radius, 1, border)
        self.rect(x + radius, y + h - 1, w - 2 * radius, 1, border)
        self.rect(x, y + radius, 1, h - 2 * radius, border)
        self.rect(x + w - 1, y + radius, 1, h - 2 * radius, border)
        if radius >= 2:
            for cx, cy in (
                (x + 1, y + 1), (x + w - 2, y + 1),
                (x + 1, y + h - 2), (x + w - 2, y + h - 2),
            ):
                self.set(cx, cy, border)

    def circle(self, cx, cy, r, color):
        r2 = r * r - (1 if r >= 4 else 0)
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                if dx * dx + dy * dy <= r2:
                    self.set(cx + dx, cy + dy, color)

    def text_width(self, s, scale=1, gap=1):
        s = s.upper()
        total = 0
        for i, ch in enumerate(s):
            glyph = FONT.get(ch, FONT[" "])
            w = len(glyph.split("/")[0]) * scale
            total += w + (gap * scale if i + 1 < len(s) else 0)
        return total

    def text(self, x, y, s, color, scale=1, gap=1, gradient=None):
        s = s.upper()
        cur_x = x
        for ch in s:
            rows = FONT.get(ch, FONT[" "]).split("/")
            gw = len(rows[0])
            for ry, line in enumerate(rows):
                col = gradient[ry] if gradient else color
                for rx, bit in enumerate(line):
                    if bit == "1":
                        self.rect(cur_x + rx * scale, y + ry * scale, scale, scale, col)
            cur_x += (gw + gap) * scale

    def text_center(self, cx, y, s, color, scale=1, gap=1, gradient=None):
        w = self.text_width(s, scale=scale, gap=gap)
        self.text(cx - w // 2, y, s, color, scale=scale, gap=gap, gradient=gradient)

    def save_png(self, path, scale=2):
        rows = []
        for line in self.px:
            row = b"\x00" + b"".join(bytes(hex_rgb(c)) * scale for c in line)
            for _ in range(scale):
                rows.append(row)
        raw = b"".join(rows)
        w, h = self.w * scale, self.h * scale

        def chunk(kind, data):
            return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

        out = Path(path)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(
            b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9))
            + chunk(b"IEND", b"")
        )


def build_preview(output_path):
    p = Poster(520, 320)

    for y in range(p.h):
        p.rect(0, y, p.w, 1, blend("#0a101b", "#101726", y / (p.h - 1)))
    p.frame(6, 6, p.w - 12, p.h - 12, BG, BORDER, radius=2)
    for y in range(8, p.h - 8):
        p.rect(8, y, p.w - 16, 1, blend("#0b111d", "#111827", y / (p.h - 1)))

    for gy in range(14, 70, 4):
        for gx in range(14, 84, 4):
            if gx + gy < 94:
                p.set(gx, gy, "#14302a")
                p.set(p.w - 1 - gx, gy, "#2e2414")

    p.text(16, 14, "STANDALONE - ZERO API KEYS", MINT, scale=1)
    p.text(p.w - 16 - p.text_width("HERDR MOD", scale=1), 14, "HERDR MOD", GOLD, scale=1)

    title_grad = [MINT, "#86efac", TEXT, "#fde68a", GOLD]
    p.text_center(p.w // 2 + 2, 27 + 2, "USAGE RADAR", "#060910", scale=5, gap=1)
    p.text_center(p.w // 2, 27, "USAGE RADAR", TEXT, scale=5, gap=1, gradient=title_grad)

    bar_w = 276
    bar_x = p.w // 2 - bar_w // 2
    p.rect(bar_x, 57, bar_w // 3, 2, MINT)
    p.rect(bar_x + bar_w // 3, 57, bar_w // 3, 2, GOLD)
    p.rect(bar_x + 2 * (bar_w // 3), 57, bar_w - 2 * (bar_w // 3), 2, CYAN)
    p.text_center(p.w // 2, 64, "LOCAL SPEND - TOKENS - 5H BURN RATE - BUDGET GUARD", TEXT, scale=1)

    # Main Dashboard window centered
    wx, wy, ww, wh = 26, 78, 468, 224
    p.frame(wx, wy, ww, wh, SURFACE, BORDER, radius=4)
    p.rect(wx + 1, wy + 1, ww - 2, 18, CHROME)
    p.rect(wx + 1, wy + 19, ww - 2, 1, BORDER)

    # Header bar
    p.rect(wx + 8, wy + 10, 3, 5, MINT)
    p.rect(wx + 12, wy + 8, 3, 7, CYAN)
    p.rect(wx + 16, wy + 5, 3, 10, GOLD)
    p.text(wx + 24, wy + 7, "USAGE RADAR", TEXT, scale=1)

    # Period pills in header
    px = wx + 130
    for lbl, active in [("TODAY", True), ("5H", False), ("7D", False), ("30D", False)]:
        pw = p.text_width(lbl) + 10
        p.frame(px, wy + 4, pw, 11, SELECTED if active else RAISED, MINT if active else BORDER, radius=2)
        p.text_center(px + pw // 2, wy + 7, lbl, MINT if active else MUTED, scale=1)
        px += pw + 4

    # Compact pill badge top-right
    p.frame(wx + ww - 84, wy + 4, 76, 11, "#122620", MINT, radius=2)
    p.circle(wx + ww - 78, wy + 9, 2, MINT)
    p.text(wx + ww - 72, wy + 7, "$14.80 - 4.2M", MINT, scale=1)

    # 3 KPI cards row
    ky = wy + 25
    kw = (ww - 30) // 3
    kpis = [
        ("EST. SPEND", "$14.80", "142 TURNS TODAY", MINT),
        ("TOTAL TOKENS", "4.24M", "CACHE HIT 94%", CYAN),
        ("5H BURN RATE", "$3.40/H", "5H WINDOW: $8.20", GOLD),
    ]
    for idx, (title, val, sub, col) in enumerate(kpis):
        kx = wx + 9 + idx * (kw + 6)
        p.frame(kx, ky, kw, 38, CHROME, BORDER, radius=3)
        p.text(kx + 7, ky + 5, title, MUTED, scale=1)
        p.text(kx + 7, ky + 14, val, col, scale=2)
        p.text(kx + 7, ky + 29, sub, DIM, scale=1)

    # Daily Budget Guard bar
    by = ky + 43
    p.frame(wx + 9, by, ww - 18, 26, CHROME, BORDER, radius=3)
    p.text(wx + 16, by + 5, "DAILY BUDGET GUARD: $14.80 / $20.00 (74%)", TEXT, scale=1)
    p.frame(wx + ww - 66, by + 4, 50, 10, "#262013", GOLD, radius=2)
    p.text_center(wx + ww - 41, by + 6, "ALERT ON", GOLD, scale=1)
    p.rect(wx + 16, by + 16, ww - 32, 5, BG)
    p.rect(wx + 16, by + 16, int((ww - 32) * 0.74), 5, GOLD)

    # Bottom 2-column split: Left 7-Day Chart + Right Breakdown (Models / Projects)
    sy = by + 31
    sh = wy + wh - sy - 9
    left_w = 216
    right_w = ww - 24 - left_w

    # Left: 7-Day Spend Trend chart
    lx = wx + 9
    p.frame(lx, sy, left_w, sh, "#0c1220", BORDER, radius=3)
    p.text(lx + 8, sy + 6, "7-DAY SPEND TREND", MUTED, scale=1)
    p.text(lx + left_w - 52, sy + 6, "$78.40 7D", CYAN, scale=1)

    days = [
        ("FRI", 22, CYAN),
        ("SAT", 14, CYAN),
        ("SUN", 30, CYAN),
        ("MON", 48, CYAN),
        ("TUE", 36, CYAN),
        ("WED", 54, GOLD),
        ("THU", 44, MINT),
    ]
    base_y = sy + sh - 16
    slot_w = (left_w - 18) // 7
    for i, (lbl, bh, col) in enumerate(days):
        bx = lx + 10 + i * slot_w
        p.rect(bx + 3, base_y - bh, 18, bh, col)
        p.text_center(bx + 12, base_y + 4, lbl, TEXT if i == 6 else DIM, scale=1)

    # Right: Breakdown by Model & Project
    rx = lx + left_w + 6
    p.frame(rx, sy, right_w, sh, CHROME, BORDER, radius=3)
    p.text(rx + 8, sy + 6, "MODELS - PROJECTS - PROVIDERS", MUTED, scale=1)
    rows = [
        ("OPUS 4.6", "$11.20", 1.0, MINT),
        ("SONNET 4.6", "$2.40", 0.42, CYAN),
        ("GPT-5 CODEX", "$0.95", 0.24, PURPLE),
        ("GEMINI PRO", "$0.25", 0.12, GOLD),
    ]
    ry = sy + 19
    max_bar = right_w - 18
    for name, usd, frac, col in rows:
        p.text(rx + 8, ry, name, TEXT, scale=1)
        p.text(rx + right_w - 8 - p.text_width(usd), ry, usd, col, scale=1)
        p.rect(rx + 8, ry + 8, max_bar, 4, BG)
        p.rect(rx + 8, ry + 8, max(8, int(max_bar * frac)), 4, col)
        ry += 18

    p.save_png(output_path, scale=2)
    print(f"Wrote {output_path} ({p.w * 2}x{p.h * 2})")


def main():
    parser = argparse.ArgumentParser(description="Generate deterministic Usage Radar preview.png")
    parser.add_argument("--output", default=str(DEFAULT_OUT), help="Output PNG path")
    args = parser.parse_args()
    build_preview(Path(args.output))


if __name__ == "__main__":
    main()
