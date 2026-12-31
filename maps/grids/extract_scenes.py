#!/usr/bin/env python3
"""Export scene grids, full event slots and battle grids from a local game copy.

    python extract_scenes.py --game <game directory>

NOT YET RUN AGAINST THE REAL FILES. The layouts below follow the design notes and the
checks at the end compare the result with data that is already in the repository. If a
check fails, fix the layout. Do not commit output that fails a check.

Output next to this script:
  scenes.dat   gzip, i16 little endian, 100 scenes x 6 layers x 64 rows (y) x 64 cells (x)
  slots.dat    gzip, i16 little endian, 100 scenes x 200 slots x 11 fields
  wars.dat     gzip, i16 little endian, N maps x 2 layers x 64 rows x 64 cells
"""
import argparse
import gzip
import json
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
ap = argparse.ArgumentParser()
ap.add_argument("--game", required=True)
game = Path(ap.parse_args().game)


def find(*names):
    files = {p.name.upper(): p for p in game.rglob("*") if p.is_file()}
    for name in names:
        if name in files:
            return files[name]
    raise SystemExit(f"none of {names} found in {game}")


def numbers(raw):
    return struct.unpack(f"<{len(raw) // 2}h", raw)


def check(ok, text):
    print(("ok    " if ok else "WRONG ") + text)
    return ok


scenes = find("ALLSIN.GRP", "ALLSIN.002").read_bytes()
slots = find("ALLDEF.GRP", "ALLDEF.002").read_bytes()
good = check(len(scenes) == 100 * 6 * 64 * 64 * 2, f"scene grid size {len(scenes)}")
good &= check(len(slots) == 100 * 200 * 11 * 2, f"slot table size {len(slots)}")

war_index = struct.unpack(f"<{len(find('WARFLD.IDX').read_bytes()) // 4}i", find("WARFLD.IDX").read_bytes())
war_raw = find("WARFLD.GRP").read_bytes()
starts = [0, *war_index[:-1]]
layer = 64 * 64 * 2
wars = b"".join(war_raw[s:s + 2 * layer] for s in starts)
good &= check(len(wars) == len(starts) * 2 * layer, f"{len(starts)} battle maps")

d = numbers(slots)
known = json.loads((ROOT / "flow/scenes.json").read_text(encoding="utf-8"))
keys = {"空格": 2, "物品": 3, "路过": 4}
wrong = 0
for scene in known:
    for s in scene["slots"]:
        r = d[(scene["scene"] * 200 + s["slot"]) * 11:][:11]
        same = r[0] == s["block"] and r[9] == s["x"] and r[10] == s["y"] and all(r[keys[k]] == v for k, v in s["triggers"].items())
        wrong += not same
good &= check(wrong == 0, f"slots that differ from flow/scenes.json: {wrong}")

g = numbers(scenes)
cell = lambda scene, l, x, y: g[((scene * 6 + l) * 64 + y) * 64 + x]
# Layer 3 holds the slot number of each cell.
good &= check(cell(0, 3, 24, 19) == 0 and cell(0, 3, 14, 34) == 2, "slot layer matches Hu Fei and the first chest")
good &= check(cell(0, 1, 24, 20) == 0 and cell(0, 1, 26, 54) == 0, "start and entry of scene 0 are free of buildings")
if not good:
    raise SystemExit("checks failed, nothing written")
for name, raw in (("scenes", scenes), ("slots", slots), ("wars", wars)):
    (HERE / f"{name}.dat").write_bytes(gzip.compress(raw, 9, mtime=0))
    print("wrote", name + ".dat")
