"""Generate PWA icons (192/512) for the web app using only the Python stdlib."""
import os
import struct
import zlib

OUT_DIR = os.path.dirname(os.path.abspath(__file__))


def write_png(path, width, height, rows):
    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))

    raw = b"".join(
        b"\x00" + bytes(channel for pixel in row for channel in pixel)
        for row in rows
    )
    with open(path, "wb") as fh:
        fh.write(b"\x89PNG\r\n\x1a\n")
        fh.write(chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)))
        fh.write(chunk(b"IDAT", zlib.compress(raw, 9)))
        fh.write(chunk(b"IEND", b""))


def draw_line(pixels, size, x0, y0, x1, y1, color, thickness):
    steps = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
    for i in range(steps + 1):
        t = i / steps
        cx = x0 + (x1 - x0) * t
        cy = y0 + (y1 - y0) * t
        for dx in range(-thickness, thickness + 1):
            for dy in range(-thickness, thickness + 1):
                px, py = int(cx + dx), int(cy + dy)
                if 0 <= px < size and 0 <= py < size:
                    pixels[py][px] = color


def make(size):
    pixels = [[(0, 0, 0, 0) for _ in range(size)] for _ in range(size)]
    purple = (123, 77, 255, 255)
    purple_dark = (91, 47, 214, 255)
    gold = (255, 205, 70, 255)
    gold_dark = (222, 165, 42, 255)
    radius = size * 0.22
    cx = cy = size / 2
    coin_r = size * 0.30

    for y in range(size):
        for x in range(size):
            nx = max(radius - x, 0, x - (size - 1 - radius))
            ny = max(radius - y, 0, y - (size - 1 - radius))
            if nx * nx + ny * ny <= radius * radius:
                pixels[y][x] = purple if (x + y) < size else purple_dark
            d = ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2) ** 0.5
            if d <= coin_r:
                pixels[y][x] = gold
            if coin_r * 0.82 <= d <= coin_r:
                pixels[y][x] = gold_dark

    s = size / 128.0
    t = max(2, int(size / 52))
    ink = (91, 47, 214, 255)
    draw_line(pixels, size, cx - 16*s, cy - 22*s, cx, cy - 2*s, ink, t)
    draw_line(pixels, size, cx + 16*s, cy - 22*s, cx, cy - 2*s, ink, t)
    draw_line(pixels, size, cx, cy - 4*s, cx, cy + 24*s, ink, t)
    draw_line(pixels, size, cx - 15*s, cy + 4*s, cx + 15*s, cy + 4*s, ink, t)
    draw_line(pixels, size, cx - 15*s, cy + 13*s, cx + 15*s, cy + 13*s, ink, t)

    flat = [pixel for row in pixels for pixel in row]
    write_png(os.path.join(OUT_DIR, f"icon-{size}.png"), size, size,
              [flat[y * size:(y + 1) * size] for y in range(size)])


for icon_size in (192, 512):
    make(icon_size)
print("pwa icons generated")
