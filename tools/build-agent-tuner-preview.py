#!/usr/bin/env python3
"""Deterministic 1040x640 pixel-poster preview generator for the Agent Tuner Herdr mod.

Zero external dependencies (Python 3 stdlib only).
Run: python3 tools/build-agent-tuner-preview.py [--output agent-tuner/preview.png]
"""
import argparse
from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / "agent-tuner/preview.png"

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
    "!": "1/1/1/0/1", "(": "01/10/10/10/01", ")": "10/01/01/01/10", " ": "00/00/00/00/00",
}

BG = "#0b111c"
CHROME = "#141b2a"
SURFACE = "#101622"
RAISED = "#1b2435"
SELECTED = "#1d2642"
BORDER = "#2a354b"
TEXT = "#e6edf7"
MUTED = "#93a3ba"
DIM = "#607089"
PURPLE = "#a78bfa"
CYAN = "#38bdf8"
GOLD = "#f5b856"
MINT = "#34d399"
CORAL = "#f43f5e"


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
                p.set(gx, gy, "#241b3d")
                p.set(p.w - 1 - gx, gy, "#142c3d")

    p.text(16, 14, "STANDALONE - MULTI-PROVIDER", PURPLE, scale=1)
    p.text(p.w - 16 - p.text_width("HERDR MOD", scale=1), 14, "HERDR MOD", CYAN, scale=1)

    title_grad = [PURPLE, "#c4b5fd", TEXT, "#7dd3fc", CYAN]
    p.text_center(p.w // 2 + 2, 27 + 2, "AGENT TUNER", "#060910", scale=5, gap=1)
    p.text_center(p.w // 2, 27, "AGENT TUNER", TEXT, scale=5, gap=1, gradient=title_grad)

    bar_w = 276
    bar_x = p.w // 2 - bar_w // 2
    p.rect(bar_x, 57, bar_w // 3, 2, PURPLE)
    p.rect(bar_x + bar_w // 3, 57, bar_w // 3, 2, CYAN)
    p.rect(bar_x + 2 * (bar_w // 3), 57, bar_w - 2 * (bar_w // 3), 2, GOLD)
    p.text_center(p.w // 2, 64, "MODEL - EFFORT - PRESETS - FOCUSED OR SPACE-WIDE", TEXT, scale=1)

    # Main Tuner window
    wx, wy, ww, wh = 42, 78, 436, 224
    p.frame(wx, wy, ww, wh, SURFACE, BORDER, radius=4)
    p.rect(wx + 1, wy + 1, ww - 2, 18, CHROME)
    p.rect(wx + 1, wy + 19, ww - 2, 1, BORDER)

    # Sliders icon in header
    for iy, cx in ((wy + 6, wx + 12), (wy + 10, wx + 16), (wy + 14, wx + 13)):
        p.rect(wx + 8, iy, 12, 1, MUTED)
        p.rect(cx, iy - 1, 3, 3, PURPLE)
    p.text(wx + 26, wy + 7, "AGENT TUNER", TEXT, scale=1)
    p.frame(wx + ww - 80, wy + 4, 72, 11, SELECTED, PURPLE, radius=2)
    p.text_center(wx + ww - 44, wy + 7, "SPACE (3)", PURPLE, scale=1)

    # Provider pills row
    px = wx + 10
    py = wy + 25
    for lbl, active in [("CLAUDE", True), ("CODEX", False), ("AGY", False), ("PI", False), ("GEMINI", False), ("OPENCODE", False)]:
        pw = p.text_width(lbl) + 12
        p.frame(px, py, pw, 13, SELECTED if active else RAISED, PURPLE if active else BORDER, radius=2)
        p.text_center(px + pw // 2, py + 4, lbl, PURPLE if active else MUTED, scale=1)
        px += pw + 4

    # 1-Click Presets
    y1 = py + 19
    p.frame(wx + 10, y1, ww - 20, 46, CHROME, BORDER, radius=3)
    p.text(wx + 17, y1 + 5, "1-CLICK PRESETS", GOLD, scale=1)
    p.text(wx + ww - 95, y1 + 5, "MODEL + EFFORT", DIM, scale=1)
    presets = [
        ("FAST", "HAIKU - LOW", CYAN, False),
        ("BALANCED", "SONNET - MED", MINT, False),
        ("DEEP", "OPUS - HIGH", PURPLE, True),
        ("MAX", "OPUS - MAX", GOLD, False),
    ]
    cw = (ww - 52) // 4
    for i, (lbl, sub, col, active) in enumerate(presets):
        bx = wx + 17 + i * (cw + 6)
        p.frame(bx, y1 + 15, cw, 25, SELECTED if active else RAISED, col if active else BORDER, radius=2)
        p.text_center(bx + cw // 2, y1 + 20, lbl, col if active else TEXT, scale=1)
        p.text_center(bx + cw // 2, y1 + 30, sub, MUTED, scale=1)

    # Model + Effort split row
    y2 = y1 + 52
    half_w = (ww - 26) // 2

    # Models card
    p.frame(wx + 10, y2, half_w, 56, CHROME, BORDER, radius=3)
    p.text(wx + 17, y2 + 5, "MODEL", CYAN, scale=1)
    p.text(wx + 10 + half_w - 48, y2 + 5, "OPUS 4.6", PURPLE, scale=1)
    mw = (half_w - 22) // 3
    for i, (lbl, active) in enumerate([("OPUS", True), ("SONNET", False), ("HAIKU", False)]):
        bx = wx + 17 + i * (mw + 4)
        p.frame(bx, y2 + 16, mw, 32, SELECTED if active else RAISED, PURPLE if active else BORDER, radius=2)
        p.text_center(bx + mw // 2, y2 + 29, lbl, PURPLE if active else TEXT, scale=1)

    # Effort card
    ex = wx + 16 + half_w
    p.frame(ex, y2, half_w, 56, CHROME, BORDER, radius=3)
    p.text(ex + 7, y2 + 5, "EFFORT / THINKING", GOLD, scale=1)
    ew = (half_w - 26) // 4
    for i, (lbl, active, col) in enumerate([("LOW", False, CYAN), ("MED", False, MINT), ("HIGH", True, GOLD), ("MAX", False, CORAL)]):
        bx = ex + 7 + i * (ew + 4)
        p.frame(bx, y2 + 16, ew, 32, SELECTED if active else RAISED, col if active else BORDER, radius=2)
        p.text_center(bx + ew // 2, y2 + 29, lbl, col if active else TEXT, scale=1)

    # Session Quick Controls
    y3 = y2 + 62
    p.frame(wx + 10, y3, ww - 20, 32, CHROME, BORDER, radius=3)
    p.text(wx + 17, y3 + 4, "SESSION CONTROLS", MUTED, scale=1)
    acts = [("CYCLE MODE", CYAN), ("/COMPACT", MINT), ("/COST", GOLD), ("/CONTEXT", PURPLE)]
    aw = (ww - 52) // 4
    for i, (lbl, col) in enumerate(acts):
        bx = wx + 17 + i * (aw + 6)
        p.frame(bx, y3 + 13, aw, 14, RAISED, col, radius=2)
        p.text_center(bx + aw // 2, y3 + 17, lbl, TEXT, scale=1)

    # Footer
    fy = wy + wh - 17
    p.rect(wx + 1, fy, ww - 2, 1, BORDER)
    p.rect(wx + 1, fy + 1, ww - 2, 15, CHROME)
    p.text(wx + 10, fy + 6, "SENT DEEP (OPUS + HIGH) TO 3 AGENTS", MINT, scale=1)
    p.text(wx + ww - 58, fy + 6, "CTRL+SHIFT+M", DIM, scale=1)

    p.save_png(output_path, scale=2)
    print(f"Wrote {output_path} ({p.w * 2}x{p.h * 2})")


def main():
    parser = argparse.ArgumentParser(description="Generate deterministic Agent Tuner preview.png")
    parser.add_argument("--output", default=str(DEFAULT_OUT), help="Output PNG path")
    args = parser.parse_args()
    build_preview(Path(args.output))


if __name__ == "__main__":
    main()
