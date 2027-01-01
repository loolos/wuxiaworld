#!/usr/bin/env python3
"""Pack one deduplicated atlas per scene from a local game copy.

    python extract_scene_tiles.py --game <game directory> [--scenes 0,5,50]

Reads ALLSIN.GRP / ALLDEF.GRP and SMP###/SDX### the same way the local
stitch_maps.py does (slot = picid // 2, RLE frames, MMAP.COL palette).
Exported: grid layers 0, 1 and 2, the animation of all 200 slots
(ALLDEF fields 5, 6, 7, stepping by 2 from field 7 up to field 6),
and the pics scripts put in place (script_pics.json). Tiles with
identical pixels and offsets are kept once, and every needed id
points at its tile in "index".

Output in game/content/scenes/:
  scene_###.png   RGBA atlas, shelf-packed
  scene_###.json  {"tiles": [[sx, sy, w, h, xoff, yoff], ...],
                   "index": {"<picid // 2>": tile number, ...},
                   "absent": [picid // 2, ...]}
                   "absent" holds ids whose SDX segment is empty or
                   out of range; a segment that fails to decode is an error.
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
    """Return (tiles, bounds, bad): slot -> (image, xoff, yoff) using the same
    boundary rules as stitch_maps.py. "bad" holds slots whose segment is
    non-empty but does not decode; an empty or out-of-range segment is
    simply missing from tiles."""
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
    tiles, bad = {}, set()
    for slot in range(len(bounds) - 1):
        a, b = bounds[slot], bounds[slot + 1]
        if b > a:
            decoded = decode_rle(data[a:b], pal)
            if decoded is not None:
                tiles[slot] = decoded
            else:
                bad.add(slot)
    return tiles, bounds, bad


def drawable(pic):
    return pic > 0 and pic != SENTINEL


def wanted_pics(allsin, alldef, scene, scripts):
    """Needed ids (picid // 2): grid layers 0, 1, 2; the animation of all
    200 slots (fields 5, 6, 7, stepping by 2 from field 7 to field 6);
    and script_pics.json, which already stores picid // 2."""
    ids = set()
    for y in range(64):
        for x in range(64):
            base = 64 * 64 * (scene * 6) + y * 64 + x
            for layer in (0, 1, 2):
                pic = allsin[base + layer * 64 * 64]
                if drawable(pic):
                    ids.add(pic // 2)
    for did in range(200):
        row = alldef[200 * 11 * scene + did * 11:][:11]
        for pic in row[5:8]:
            if drawable(pic):
                ids.add(pic // 2)
        first, last = row[7], row[6]
        if drawable(first) and last > first:
            ids |= {p // 2 for p in range(first, last + 1, 2)}
    return ids | set(scripts.get(str(scene), []))


def pack(scene, tiles, bad, ids):
    """Deduplicate by pixel content + offsets, then shelf-pack like worldmap.py.
    Every needed id lands in "index"; ids with no SDX segment go to
    "absent". A needed id whose segment does not decode is an error,
    not an absence."""
    broken = sorted(ids & bad)
    if broken:
        raise SystemExit(f"scene {scene:03d}: needed ids fail to decode: {broken}")
    seen, order, index, absent = {}, [], {}, []
    for slot in sorted(ids):
        tile = tiles.get(slot)
        if tile is None:
            # Not in tiles and not undecodable: the segment is empty or
            # the id is beyond the last SDX boundary.
            absent.append(slot)
            continue
        img, xoff, yoff = tile
        key = (img.size, xoff, yoff, img.tobytes())
        if key not in seen:
            seen[key] = len(order)
            order.append((img, xoff, yoff))
        index[str(slot)] = seen[key]
    places = [None] * len(order)
    x = y = shelf = 0
    for i in sorted(range(len(order)), key=lambda i: -order[i][0].height):
        w, h = order[i][0].size
        if x + w > WIDTH:
            x, y, shelf = 0, y + shelf, 0
        places[i] = (x, y)
        x += w
        shelf = max(shelf, h)
    atlas = Image.new("RGBA", (WIDTH, y + shelf))
    out_tiles = []
    for i, (img, xoff, yoff) in enumerate(order):
        atlas.paste(img, places[i])
        out_tiles.append([*places[i], *img.size, xoff, yoff])
    OUT.mkdir(parents=True, exist_ok=True)
    atlas.save(OUT / f"scene_{scene:03d}.png", optimize=True)
    (OUT / f"scene_{scene:03d}.json").write_text(
        json.dumps({"tiles": out_tiles, "index": index, "absent": absent},
                   separators=(",", ":")) + "\n")
    return len(order), atlas.size, absent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--game", required=True)
    ap.add_argument("--scenes", default="all", help="comma-separated ids or 'all' (0-83)")
    args = ap.parse_args()
    game = Path(args.game)
    if not game.is_dir():
        sys.exit(f"game dir not found: {game}")
    scenes = list(range(84)) if args.scenes == "all" else [int(s) for s in args.scenes.split(",")]
    scripts = json.loads((HERE / "script_pics.json").read_text(encoding="utf-8"))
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
        tiles, bounds, bad = load_tiles(game, scene, pal)
        count, size, absent = pack(scene, tiles, bad,
                                   wanted_pics(allsin, alldef, scene, scripts))
        total += count
        print(f"scene {scene:03d}: {count} tiles -> {size[0]}x{size[1]}"
              + (f", absent {absent}" if absent else ""))
    print(f"{len(scenes)} scenes, {total} tiles")


if __name__ == "__main__":
    main()
