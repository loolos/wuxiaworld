"""Pack the main map for the browser: one atlas image plus one compressed grid.

    python3 tools/worldmap.py      # run in game/, needs Pillow

Output in content/world/:
  atlas.png   every ground, surface, building and boat tile in use
  atlas.json  {"tiles": [[sx, sy, w, h, xoff, yoff], ...], "boat": first boat index}
  map.dat     gzip of four planes, 480*480 cells each, index y*480+x:
              earth u16, surface u16, building u16 (little endian), flags u8.
              Tile values are atlas index + 1, and 0 means nothing to draw.
              flags: 1 = blocked, 2 = water.
  minimap.webp  the 4320x2133 preview shrunk to width 1200, for ui/minimap.ts
"""
import gzip
import json
import struct
from pathlib import Path
from PIL import Image

GAME = Path(__file__).resolve().parent.parent
ROOT = GAME.parent
OUT = GAME / "content/world"
WIDTH = 1024

doc = json.loads((ROOT / "maps/grids/mmap.json").read_text(encoding="utf-8"))
grids = doc["grids"]
entries = {e["slot"]: e for e in json.loads((ROOT / "sprites/report.json").read_text(encoding="utf-8"))["MMAP"]["entries"]}

# Earth picid 0 is a real tile. In the two upper layers 0 means empty.
used = sorted({v // 2 for v in grids["earth"]} | {v // 2 for k in ("surface", "building") for v in grids[k] if v > 0})
boats = list(range(3715, 3731))  # four directions of four frames: up-right, down-right, up-left, down-left
order = used + boats
index = {slot: i + 1 for i, slot in enumerate(used)}

images = [Image.open(ROOT / f"sprites/MMAP/{slot:04}.png").convert("RGBA") for slot in order]
places = [None] * len(order)
x = y = shelf = 0
for i in sorted(range(len(order)), key=lambda i: -images[i].height):
    w, h = images[i].size
    if x + w > WIDTH:
        x, y, shelf = 0, y + shelf, 0
    places[i] = (x, y)
    x += w
    shelf = max(shelf, h)
atlas = Image.new("RGBA", (WIDTH, y + shelf))
tiles = []
for i, slot in enumerate(order):
    atlas.paste(images[i], places[i])
    e = entries[slot]
    tiles.append([*places[i], *images[i].size, e["xoff"], e["yoff"]])
OUT.mkdir(parents=True, exist_ok=True)
atlas.quantize(256, method=Image.Quantize.FASTOCTREE).save(OUT / "atlas.png", optimize=True)
(OUT / "atlas.json").write_text(json.dumps({"tiles": tiles, "boat": len(used)}, separators=(",", ":")) + "\n")

earth = [index[v // 2] for v in grids["earth"]]
upper = [[index[v // 2] if v > 0 else 0 for v in grids[k]] for k in ("surface", "building")]
water = [any(lo <= v <= hi for lo, hi in doc["meta"]["boat_picid_ranges"]) for v in grids["earth"]]
flags = bytes((bx != 0 or by != 0) | w << 1 for bx, by, w in zip(grids["buildx"], grids["buildy"], water))
raw = b"".join(struct.pack(f"<{len(p)}H", *p) for p in (earth, *upper)) + flags
(OUT / "map.dat").write_bytes(gzip.compress(raw, 9, mtime=0))
preview = Image.open(ROOT / "maps/mmap/mmap_preview_x4.png").convert("RGB")
preview.thumbnail((1200, 1200))
preview.save(OUT / "minimap.webp", "WEBP", quality=80, method=6)
print(f"{len(used)} tiles, atlas {atlas.size}, raw {len(raw)} bytes, minimap {preview.size}")
