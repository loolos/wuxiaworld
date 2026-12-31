#!/usr/bin/env python3
"""Export the main-map grids of a local DOS-era game into JSON.

Reads the five 480x480 signed-i16 grid files from a local game directory
and writes a single JSON document plus a stats report. The JSON contains
only numeric grid data (picids and footprint anchors) -- no artwork.
Artwork tiles live in the game's MMAP.GRP/MMAP.IDX pair and must be
extracted locally with extract.py; this script deliberately does not
copy or decode any art.

Outputs (in --out, default ./grids):
    mmap.json        meta + flat grids (earth/surface/building/buildx/buildy)
                     + blocked cells (walkable rule: buildx==0 and buildy==0)
    report.json      per-grid stats and sanity checks

Usage:
    python extract_grids.py --game <game dir> [--out <dir>]

Only the Python standard library is required.
"""
import argparse, json, struct
from pathlib import Path

W = H = 480          # main-map grid size (CC.MWidth / CC.MHeight)
GRID_FILES = {
    "earth": "EARTH.002",
    "surface": "SURFACE.002",
    "building": "BUILDING.002",
    "buildx": "BUILDX.002",
    "buildy": "BUILDY.002",
}
# EARTH picid ranges (step 2) that count as water/boat tiles.
BOAT_RANGES = [(0x166, 0x16A), (0x176, 0x17C), (0x1CA, 0x1D0),
               (0x1FA, 0x262), (0x3F8, 0x3FE)]


def load_u16(path):
    raw = Path(path).read_bytes()
    if len(raw) != W * H * 2:
        raise SystemExit(f"{path}: expected {W*H*2} bytes, got {len(raw)}")
    return struct.unpack("<%dh" % (W * H), raw)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--game", required=True, help="game installation directory")
    ap.add_argument("--out", default="./grids", help="output directory")
    ap.add_argument("--assets", default=None,
                    help="extracted_assets dir; if given, also export "
                         "entrances.json from data/scene.json")
    args = ap.parse_args()
    game, out = Path(args.game), Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    grids = {name: load_u16(game / fname) for name, fname in GRID_FILES.items()}

    blocked = []
    for i in range(W * H):
        if grids["buildx"][i] != 0 or grids["buildy"][i] != 0:
            blocked.append([i % W, i // W])

    boat_cells = sum(
        1 for v in grids["earth"]
        if any(lo <= v <= hi and (v - lo) % 2 == 0 for lo, hi in BOAT_RANGES)
    )

    doc = {
        "meta": {
            "width": W, "height": H,
            "index": "flat, index = y*width + x",
            "screen": "screen = (18*(x-y), 9*(x+y)) - (tile_xoff, tile_yoff)",
            "tile": "ground tiles are 36x18; picid -> tile slot = picid // 2",
            "walkable": "buildx[x,y] == 0 and buildy[x,y] == 0",
            "movement": {"up": [0, -1], "right": [1, 0], "left": [-1, 0], "down": [0, 1]},
            "clamp": [10, W - 10],
            "boat_picid_ranges": BOAT_RANGES,
            "layers": {
                "earth": "ground picids",
                "surface": "surface overlay picids (sparse)",
                "building": "building picids (only on anchor cells)",
                "buildx": "footprint anchor x (0 = not occupied)",
                "buildy": "footprint anchor y (0 = not occupied)",
            },
        },
        "grids": {name: list(vals) for name, vals in grids.items()},
        "blocked": blocked,
        "boat_cells": boat_cells,
    }
    (out / "mmap.json").write_text(json.dumps(doc), encoding="utf-8")

    report = {
        "grids": {name: {
            "file": fname, "nonzero": sum(1 for v in vals if v != 0),
            "min": min(vals), "max": max(vals), "unique": len(set(vals)),
        } for name, fname in GRID_FILES.items() for vals in [grids[name]]},
        "walkable_cells": W * H - len(blocked),
        "blocked_cells": len(blocked),
        "boat_cells": boat_cells,
    }
    (out / "report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote {out / 'mmap.json'} ({len(blocked)} blocked, "
          f"{W*H - len(blocked)} walkable, {boat_cells} boat cells)")

    if args.assets:
        scenes = json.load(open(Path(args.assets) / "data" / "scene.json",
                                encoding="utf-8"))
        entrances = []
        for s in scenes:
            for tag, x, y in (("entry1", s["entry_x1"], s["entry_y1"]),
                              ("entry2", s["entry_x2"], s["entry_y2"])): 
                if x > 0 and y:
                    entrances.append({
                        "scene": s["id"], "name": s["name"], "slot": tag,
                        "x": x, "y": y,
                        "enter_condition": s["enter_condition"],
                        "spawn_in_scene": [s["in_x"], s["in_y"]],
                        "walkable": grids["buildx"][y * W + x] == 0
                                    and grids["buildy"][y * W + x] == 0,
                    })
        doc = {
            "note": "entry1/entry2 are main-map (480x480) entrance cells; "
                    "spawn_in_scene is the local 64x64 entry point. "
                    "enter_condition: 0=open, 1=locked, 2=lightness>=70. "
                    "Condition in the data file is the initial state; "
                    "events open scenes at runtime.",
            "entrances": entrances,
            "scenes_without_entry": [s["id"] for s in scenes
                                     if not ((s["entry_x1"] > 0 and s["entry_y1"])
                                             or (s["entry_x2"] > 0 and s["entry_y2"]))],
        }
        (out / "entrances.json").write_text(
            json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"wrote {out / 'entrances.json'} ({len(entrances)} entrances)")


if __name__ == "__main__":
    main()
