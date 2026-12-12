#!/usr/bin/env python3
"""Draw the placeholder PWA icons (a rough rising-sun cup, green bean light theme).

Usage (from the repo root): python3 tools/make_icons.py
Writes apps/web/public/icons/icon-192.png, icon-512.png and icon-maskable-512.png.
Placeholders only: a designer redraws the mark before launch (design system v0.3, section 7).
Only the standard library is used.
"""
import struct
import zlib

PAPER = (0xF4, 0xF1, 0xE8)
CHERRY = (0xC4, 0x62, 0x3A)
LEAF = (0x1F, 0x3D, 0x2B)
OUT = "apps/web/public/icons/"


def draw(size, scale):
    """scale: share of the canvas the mark uses (1.0 normal, about 0.7 for maskable safe zone)."""
    px = []
    c = size / 2
    unit = size * scale / 76.0  # the design-system sketch uses a 76-unit viewBox
    for y in range(size):
        row = []
        for x in range(size):
            # map to sketch coordinates centred on (38, 40)
            sx = (x - c) / unit + 38
            sy = (y - c) / unit + 40
            col = PAPER
            if (sx - 38) ** 2 + (sy - 40) ** 2 <= 14 ** 2 and sy < 40:
                col = CHERRY  # the sun above the cup rim
            if 16 <= sx <= 60 and 40 <= sy <= 48:
                col = LEAF  # cup body, top part
            elif sy > 48 and ((sx - 38) / 22) ** 2 + ((sy - 48) / 16) ** 2 <= 1:
                col = LEAF  # cup bowl
            row.append(col)
        px.append(row)
    return px


def png(path, pixels):
    h = len(pixels)
    w = len(pixels[0])
    raw = b"".join(b"\x00" + bytes(v for p in row for v in p) for row in pixels)

    def chunk(kind, data):
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)

    data = b"\x89PNG\r\n\x1a\n"
    data += chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
    data += chunk(b"IDAT", zlib.compress(raw, 9))
    data += chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(data)


png(OUT + "icon-192.png", draw(192, 1.0))
png(OUT + "icon-512.png", draw(512, 1.0))
png(OUT + "icon-maskable-512.png", draw(512, 0.7))
print("wrote 3 icons")
