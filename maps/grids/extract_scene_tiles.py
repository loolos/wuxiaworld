#!/usr/bin/env python3
"""Pack one deduplicated atlas per scene from a local game copy.

    python extract_scene_tiles.py --game <game directory> [--scenes 0,5,50]

Reads ALLSIN.GRP / ALLDEF.GRP and SMP###/SDX### the same way the local
stitch_maps.py does (slot = picid // 2, RLE frames, MMAP.COL palette).
Only grid layers 0, 1 and 2 and event pics (layer 3 -> ALLDEF field 7)
are exported. Tiles with identical pixels and offsets are kept once.

Output in game/content/scenes/:
  scene_###.png   RGBA atlas, shelf-packed
  scene_###.json  {"tiles": [[sx, sy, w, h, xoff, yoff], ...],
                   "slots": [slot, ...]}   slots[i] is the picid // 2
                   that tiles[i] came from
"""
import argparse
import json
import struct
import sys
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
OUT = ROOT / "game" / "content" / "scenes"
WIDTH = 1024
SENTINEL = 15000


def load_palette(game):
    raw = (game / "MMAP.COL").read_bytes()[:768]
    return [tuple(min(255, raw[i * 3 + k] * 4) for k in range(3)) for i in range(256)]


def decode_rle(buf, pal):
    """Return (RGBA image, xoff, yoff) or None. Mirrors stitch_maps.py."""
    if len(buf) < 8:
        return None
    w, h, xoff, yoff = struct.unpack_from("<HHhh", buf, 0)
    if not (1 <= w <= 512 and 1 <= h <= 512):
        return None
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()
    pos = 8
    for y in range(h):
        if pos >= len(buf):
            return None
        count = buf[pos]
        pos += 1
        x, off = 0, 0
        while off < count:
            if pos + 1 >= len(buf):
                return None
            x += buf[pos]; pos += 1; off += 1
            solid = buf[pos]; pos += 1; off += 1
            for _ in range(solid):
                if pos >= len(buf):
                    return None
                idx = buf[pos]; pos += 1; off += 1
                if 0 <= x < w:
                    px[x, y] = pal[idx] + (255,)
                x += 1
    return img, xoff, yoff


def load_tiles(game, scene, pal):
    """slot -> (image, xoff, yoff), with the same boundary rules as stitch_maps.py."""
    raw = (game / f"SDX{scene:03d}").read_bytes()
    entries = struct.unpack("<%dI" % (len(raw) // 4), raw)
    data = (game / f"SMP{scene:03d}").read_bytes()
    bounds, prev = [0], 0
    for end in entries:
        if end < prev:
            end = prev
        bounds.append(end)
        prev = end
    if bounds[-1] < len(data):
        if entries[-1] == 0:
            bounds[-1] = len(data)
        else:
            bounds.append(len(data))
    tiles = {}
    for slot in range(len(bounds) - 1):
        a, b = bounds[slot], bounds[slot + 1]
        if b > a:
            decoded = decode_rle(data[a:b], pal)
            if decoded is not None:
                tiles[slot] = decoded
    return tiles


def wanted_pics(allsin, alldef, scene):
    """picids used by layers 0, 1, 2 and by event pics referenced from layer 3."""
    pics = set()
    for y in range(64):
        for x in range(64):
            base = 64 * 64 * (scene * 6) + y * 64 + x
            for layer in (0, 1, 2):
                pic = allsin[base + layer * 64 * 64]
                if pic > 0 and pic != SENTINEL:
                    pics.add(pic)
            did = allsin[base + 3 * 64 * 64]
            if 0 <= did < 200:
                pic = alldef[200 * 11 * scene + did * 11 + 7]
                if pic > 0 and pic != SENTINEL:
                    pics.add(pic)
    return pics


def pack(scene, tiles, pics):
    """Deduplicate by pixel content + offsets, then shelf-pack like worldmap.py."""
    seen, order = {}, []
    for pic in sorted(pics):
        tile = tiles.get(pic // 2)
        if tile is None:
            continue
        img, xoff, yoff = tile
        key = (img.size, xoff, yoff, img.tobytes())
        if key not in seen:
            seen[key] = len(order)
            order.append((pic // 2, img, xoff, yoff))
    places = [None] * len(order)
    x = y = shelf = 0
    for i in sorted(range(len(order)), key=lambda i: -order[i][1].height):
        w, h = order[i][1].size
        if x + w > WIDTH:
            x, y, shelf = 0, y + shelf, 0
        places[i] = (x, y)
        x += w
        shelf = max(shelf, h)
    atlas = Image.new("RGBA", (WIDTH, y + shelf))
    out_tiles, out_slots = [], []
    for i, (slot, img, xoff, yoff) in enumerate(order):
        atlas.paste(img, places[i])
        out_tiles.append([*places[i], *img.size, xoff, yoff])
        out_slots.append(slot)
    OUT.mkdir(parents=True, exist_ok=True)
    atlas.save(OUT / f"scene_{scene:03d}.png", optimize=True)
    (OUT / f"scene_{scene:03d}.json").write_text(
        json.dumps({"tiles": out_tiles, "slots": out_slots}, separators=(",", ":")) + "\n")
    return len(order), atlas.size


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--game", required=True)
    ap.add_argument("--scenes", default="all", help="comma-separated ids or 'all' (0-83)")
    args = ap.parse_args()
    game = Path(args.game)
    if not game.is_dir():
        sys.exit(f"game dir not found: {game}")
    scenes = list(range(84)) if args.scenes == "all" else [int(s) for s in args.scenes.split(",")]
    pal = load_palette(game)
    allsin = struct.unpack("<%dh" % ((game / "ALLSIN.GRP").stat().st_size // 2),
                           (game / "ALLSIN.GRP").read_bytes())
    alldef = struct.unpack("<%dh" % ((game / "ALLDEF.GRP").stat().st_size // 2),
                           (game / "ALLDEF.GRP").read_bytes())
    total = 0
    for scene in scenes:
        if not (game / f"SMP{scene:03d}").is_file():
            print(f"scene {scene:03d}: no SMP file, skipped")
            continue
        tiles = load_tiles(game, scene, pal)
        count, size = pack(scene, tiles, wanted_pics(allsin, alldef, scene))
        total += count
        print(f"scene {scene:03d}: {count} tiles -> {size[0]}x{size[1]}")
    print(f"{len(scenes)} scenes, {total} tiles")


if __name__ == "__main__":
    main()
