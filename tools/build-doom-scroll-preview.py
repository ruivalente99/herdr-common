#!/usr/bin/env python3
"""Deterministic poster preview generator for the Doom Scroll Herdr mod.

Uses only the Python 3 standard library (no Pillow / external deps), matching
tools/build-bomb-run-art.py's crisp 1040x640 pixel-poster aesthetic.

Run: python3 tools/build-doom-scroll-preview.py [--output doom-scroll/preview.png]
"""
import argparse
from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / "doom-scroll/preview.png"

# Bitmap 5px-tall font (shared proportions with build-bomb-run-art.py)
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
    "!": "1/1/1/0/1", " ": "00/00/00/00/00",
}

# Palette (Herdr dark chrome + TikTok/Reels neon accents + semantic working/blocked/done)
BG = "#0b111c"
BG_ALT = "#0f1726"
CHROME = "#141b2a"
SURFACE = "#111723"
RAISED = "#1c2536"
SELECTED = "#2b2029"
BORDER = "#2a354b"
TEXT = "#e6edf7"
MUTED = "#93a3ba"
DIM = "#607089"
PINK = "#fe2c55"
CYAN = "#25f4ee"
GOLD = "#e5b869"
MINT = "#76d1a4"
CORAL = "#e06c75"
PURPLE = "#a67cf7"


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
        # Border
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


def draw_left_live_panel(p, x, y, w, h):
    # Outer Herdr docked panel
    p.frame(x, y, w, h, SURFACE, BORDER, radius=4)
    # Top toolbar (18px)
    p.rect(x + 1, y + 1, w - 2, 18, CHROME)
    p.rect(x + 1, y + 19, w - 2, 1, BORDER)
    # Platform pills
    p.frame(x + 5, y + 4, 34, 12, SELECTED, PINK, radius=2)
    p.text(x + 9, y + 7, "TIKTOK", TEXT, scale=1)
    p.text(x + 44, y + 7, "REELS", DIM, scale=1)
    p.text(x + 70, y + 7, "SHORTS", DIM, scale=1)
    # Right icons
    p.rect(x + w - 34, y + 8, 4, 4, MUTED)
    p.rect(x + w - 24, y + 7, 5, 6, MUTED)
    p.rect(x + w - 12, y + 7, 5, 6, DIM)

    # Vertical 9:16 neon short video stage
    sx, sy, sw, sh = x + 6, y + 24, w - 12, h - 49
    # Vertical dusk/neon gradient backdrop inside video
    for row in range(sh):
        t = row / max(1, sh - 1)
        if t < 0.5:
            c = blend("#15233b", "#2a1638", t * 2)
        else:
            c = blend("#2a1638", "#0d1322", (t - 0.5) * 2)
        p.rect(sx, sy + row, sw, 1, c)
    # Subtle neon accents / abstract creator silhouette & waveform
    p.circle(sx + sw // 2 - 2, sy + 42, 16, "#223454")
    p.circle(sx + sw // 2 - 2, sy + 42, 12, "#192640")
    # Play triangle in center-top glow
    for i in range(9):
        p.rect(sx + sw // 2 - 5 + i, sy + 36 + i // 2, 1, 13 - i, CYAN if i < 3 else TEXT)
    # Animated audio equalizer bars (centered)
    heights = [7, 14, 21, 12, 25, 18, 10, 22, 15, 9]
    eq_w = len(heights) * 9 - 4
    eq_x = sx + (sw - eq_w) // 2 - 4
    for idx, bh in enumerate(heights):
        bx = eq_x + idx * 9
        col = CYAN if idx % 3 == 0 else (PINK if idx % 3 == 1 else PURPLE)
        p.rect(bx, sy + 92 - bh, 5, bh, col)
    # Caption lines at bottom-left of video
    p.rect(sx + 8, sy + sh - 28, 56, 3, TEXT)
    p.rect(sx + 8, sy + sh - 21, 78, 2, MUTED)
    p.rect(sx + 8, sy + sh - 15, 64, 2, DIM)
    # TikTok right-rail action circles (heart, comment, share)
    p.circle(sx + sw - 12, sy + sh - 46, 5, PINK)
    p.circle(sx + sw - 12, sy + sh - 31, 5, TEXT)
    p.circle(sx + sw - 12, sy + sh - 16, 5, CYAN)
    # Speed pill
    p.frame(sx + 6, sy + 6, 26, 11, "#121a2a", CYAN, radius=2)
    p.text(sx + 10, sy + 9, "1.5X", CYAN, scale=1)
    # Live working badge top-right of video
    p.frame(sx + sw - 34, sy + 6, 28, 11, "#1f1d14", GOLD, radius=2)
    p.circle(sx + sw - 29, sy + 11, 2, GOLD)
    p.text(sx + sw - 24, sy + 9, "LIVE", GOLD, scale=1)

    # Bottom live agent strip (20px) + 2px golden progress bar
    by = y + h - 21
    p.rect(x + 1, by, w - 2, 2, GOLD)
    p.rect(x + 1, by + 2, w - 2, 18, CHROME)
    p.circle(x + 9, by + 11, 3, GOLD)
    p.text(x + 16, by + 6, "AGENT WORKING", TEXT, scale=1)
    p.text(x + 16, by + 13, "LIVE 01:42", GOLD, scale=1)
    p.text(x + w - 22, by + 9, "1.5X", CYAN, scale=1)


def draw_right_locked_panel(p, x, y, w, h):
    p.frame(x, y, w, h, SURFACE, BORDER, radius=4)
    # Top toolbar
    p.rect(x + 1, y + 1, w - 2, 18, CHROME)
    p.rect(x + 1, y + 19, w - 2, 1, BORDER)
    p.frame(x + 5, y + 4, 34, 12, SELECTED, BORDER, radius=2)
    p.text(x + 9, y + 7, "TIKTOK", TEXT, scale=1)
    p.text(x + 44, y + 7, "REELS", DIM, scale=1)
    p.text(x + 70, y + 7, "SHORTS", DIM, scale=1)

    # Lock card inside stage
    cx, cy, cw, ch = x + 10, y + 30, w - 20, h - 62
    p.frame(cx, cy, cw, ch, CHROME, CORAL, radius=4)

    # Lock card header + BLOCKED/DONE badge
    p.frame(cx + 8, cy + 8, 10, 12, RAISED, CORAL, radius=1)
    p.rect(cx + 11, cy + 12, 4, 4, CORAL)
    p.text(cx + 22, cy + 11, "TIKTOK", TEXT, scale=1)
    p.frame(cx + cw - 42, cy + 8, 34, 11, SELECTED, CORAL, radius=2)
    p.text(cx + cw - 38, cy + 11, "LOCKED", CORAL, scale=1)

    # Headline
    p.text(cx + 8, cy + 28, "AGENT FINISHED", TEXT, scale=1)
    p.text(cx + 8, cy + 37, "BACK TO CODE!", MUTED, scale=1)

    # Agent action row
    ax, ay, aw = cx + 8, cy + 50, cw - 16
    p.frame(ax, ay, aw, 22, RAISED, BORDER, radius=3)
    p.circle(ax + 8, ay + 11, 3, MINT)
    p.text(ax + 15, ay + 6, "CLAUDE CODE", TEXT, scale=1)
    p.text(ax + 15, ay + 13, "STATUS: DONE", MINT, scale=1)
    p.frame(ax + aw - 32, ay + 5, 27, 12, SELECTED, PINK, radius=2)
    p.text(ax + aw - 28, ay + 8, "FOCUS", PINK, scale=1)

    # 3 Stat cards
    sy = cy + 80
    sw = (cw - 24) // 3
    for i, (label, val, col) in enumerate([("TODAY", "12M", TEXT), ("SAVES", "08", MINT), ("SKIPS", "34", CYAN)]):
        bx = cx + 8 + i * (sw + 4)
        p.frame(bx, sy, sw, 24, RAISED, BORDER, radius=2)
        p.text(bx + 4, sy + 4, label, DIM, scale=1)
        p.text(bx + 4, sy + 13, val, col, scale=1)

    # Bottom hint inside card
    p.text(cx + 8, cy + ch - 18, "PAUSED + HIDDEN", DIM, scale=1)
    p.text(cx + 8, cy + ch - 10, "UNTIL WORKING", DIM, scale=1)

    # Bottom locked strip
    by = y + h - 21
    p.rect(x + 1, by, w - 2, 2, CORAL)
    p.rect(x + 1, by + 2, w - 2, 18, CHROME)
    p.circle(x + 9, by + 11, 3, MINT)
    p.text(x + 16, by + 6, "CLAUDE CODE", TEXT, scale=1)
    p.text(x + 16, by + 13, "LOCKED - TIKTOK", DIM, scale=1)


def build_preview(output_path):
    p = Poster(520, 320)

    # Background vertical gradient + subtle corner dot grids
    for y in range(p.h):
        c = blend("#0a101b", "#101726", y / (p.h - 1))
        p.rect(0, y, p.w, 1, c)

    for gy in range(14, 72, 4):
        for gx in range(12, 80, 4):
            if gx + gy < 92:
                p.set(gx, gy, "#1b2842")
                p.set(p.w - 1 - gx, gy, "#2a1b2e")

    # Outer border
    p.frame(6, 6, p.w - 12, p.h - 12, BG, BORDER, radius=2)
    # Re-apply subtle interior fill
    for y in range(8, p.h - 8):
        c = blend("#0b111d", "#111827", y / (p.h - 1))
        p.rect(8, y, p.w - 16, 1, c)
    for gy in range(14, 70, 4):
        for gx in range(14, 84, 4):
            if gx + gy < 94:
                p.set(gx, gy, "#1c2a44")
                p.set(p.w - 1 - gx, gy, "#2f1d32")

    # Corner badges
    p.text(16, 14, "STANDALONE - AGENT-GATED", CYAN, scale=1)
    p.text(p.w - 16 - p.text_width("HERDR MOD", scale=1), 14, "HERDR MOD", MINT, scale=1)

    # Big poster title "DOOM SCROLL" with neon TikTok gradient + shadow
    title_grad = [CYAN, "#8df7f3", TEXT, "#ff8aa1", PINK]
    p.text_center(p.w // 2 + 2, 28 + 2, "DOOM SCROLL", "#060910", scale=5, gap=1)
    p.text_center(p.w // 2, 28, "DOOM SCROLL", TEXT, scale=5, gap=1, gradient=title_grad)

    # Accent divider bar under title
    bar_w = 276
    bar_x = p.w // 2 - bar_w // 2
    p.rect(bar_x, 58, bar_w // 3, 2, CYAN)
    p.rect(bar_x + bar_w // 3, 58, bar_w // 3, 2, GOLD)
    p.rect(bar_x + 2 * (bar_w // 3), 58, bar_w - 2 * (bar_w // 3), 2, PINK)

    # Subtitle
    p.text_center(p.w // 2, 66, "TIKTOK - REELS - SHORTS - ONLY WHILE AGENTS WORK", TEXT, scale=1)

    # Side-by-side panels: Left (LIVE while working) <-> Center Gate <-> Right (LOCKED on finish)
    panel_w, panel_h = 166, 214
    panel_y = 84
    left_x = 46
    right_x = p.w - 46 - panel_w
    draw_left_live_panel(p, left_x, panel_y, panel_w, panel_h)
    draw_right_locked_panel(p, right_x, panel_y, panel_w, panel_h)

    # Center state-gate emblem between the two panels
    mid_x = p.w // 2
    mid_y = panel_y + panel_h // 2
    p.circle(mid_x, mid_y, 26, "#141d2e")
    p.circle(mid_x, mid_y, 23, "#1b263b")
    p.circle(mid_x, mid_y, 20, BG_ALT)
    # Lock/play emblem in center circle
    p.frame(mid_x - 8, mid_y - 2, 16, 12, GOLD, TEXT, radius=2)
    p.rect(mid_x - 5, mid_y - 9, 2, 7, CYAN)
    p.rect(mid_x + 3, mid_y - 9, 2, 7, CYAN)
    p.rect(mid_x - 4, mid_y - 10, 8, 2, CYAN)
    p.rect(mid_x - 1, mid_y + 2, 2, 4, BG)

    # Arrows connecting left -> center -> right
    p.rect(left_x + panel_w + 4, mid_y - 1, 14, 2, GOLD)
    p.rect(mid_x + 28, mid_y - 1, 14, 2, CORAL)

    # Labels above & below center emblem
    p.text_center(mid_x, mid_y - 42, "WORKING", GOLD, scale=1)
    p.text_center(mid_x, mid_y - 34, "UNLOCKS", CYAN, scale=1)
    p.text_center(mid_x, mid_y + 32, "DONE / BLOCK", CORAL, scale=1)
    p.text_center(mid_x, mid_y + 40, "AUTO-LOCKS", PINK, scale=1)

    p.save_png(output_path, scale=2)
    print(f"Wrote {output_path} ({p.w * 2}x{p.h * 2})")


def main():
    parser = argparse.ArgumentParser(description="Generate deterministic Doom Scroll preview.png")
    parser.add_argument("--output", default=str(DEFAULT_OUT), help="Output PNG path")
    args = parser.parse_args()
    build_preview(Path(args.output))


if __name__ == "__main__":
    main()
