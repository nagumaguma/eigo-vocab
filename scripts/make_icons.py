import struct
import zlib
from pathlib import Path


def make_png(size: int, out_path: Path):
    bg = (24, 24, 27, 255)
    accent = (29, 78, 216, 255)
    frame = (59, 130, 246, 255)
    white = (255, 255, 255, 255)
    trans = (0, 0, 0, 0)

    radius = int(size * 0.20)
    margin = int(size * 0.08)
    stroke = max(2, int(size * 0.035))

    GLYPH_E = ["11111", "10000", "10000", "11110", "10000", "10000", "11111"]
    GLYPH_V = ["10001", "10001", "10001", "10001", "10001", "01010", "00100"]

    cell = max(2, int(size * 0.055))
    gw = 5 * cell
    gh = 7 * cell
    gap = max(2, int(size * 0.06))
    total_w = gw * 2 + gap
    start_x = (size - total_w) // 2
    start_y = (size - gh) // 2

    def in_rrect(x, y, x0, y0, x1, y1, r):
        if x < x0 or x >= x1 or y < y0 or y >= y1:
            return False
        cx = max(x0 + r, min(x, x1 - 1 - r))
        cy = max(y0 + r, min(y, y1 - 1 - r))
        return ((x - cx) ** 2 + (y - cy) ** 2) <= r * r

    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            if not in_rrect(x, y, 0, 0, size, size, radius):
                row.extend(trans)
                continue
            in_outer = in_rrect(x, y, margin, margin, size - margin, size - margin, max(4, radius - margin))
            in_inner = in_rrect(x, y, margin + stroke, margin + stroke, size - margin - stroke, size - margin - stroke, max(2, radius - margin - stroke))
            if in_outer and not in_inner:
                row.extend(frame)
                continue
            px = bg
            if start_y <= y < start_y + gh:
                gy = (y - start_y) // cell
                if start_x <= x < start_x + gw:
                    if GLYPH_E[gy][(x - start_x) // cell] == "1":
                        px = white
                elif start_x + gw + gap <= x < start_x + total_w:
                    if GLYPH_V[gy][(x - (start_x + gw + gap)) // cell] == "1":
                        px = white
            bar_y0 = start_y + gh + max(4, int(size * 0.06))
            bar_y1 = bar_y0 + max(3, int(size * 0.035))
            if bar_y0 <= y < bar_y1 and start_x <= x < start_x + total_w:
                px = accent
            row.extend(px)
        rows.append(bytes(row))

    compressed = zlib.compress(b"".join(rows), level=6)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", compressed) + chunk(b"IEND", b"")
    out_path.write_bytes(png)
    print(f"Generated {out_path} ({len(png)} bytes)")


pub = Path(r"c:\dev\eigo-vocab\public")
make_png(192, pub / "icon-192.png")
make_png(512, pub / "icon-512.png")
