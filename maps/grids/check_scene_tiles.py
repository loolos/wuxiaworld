#!/usr/bin/env python3
"""Check the scene atlases without the original game.  python maps/grids/check_scene_tiles.py

1. Every tile a scene can show has an entry: grid layers 0-2, the animation of all 200
   slots (fields 5, 6, 7 are current, last and first frame), and the tiles that scripts put in place (script_pics.json).
2. Redrawing each scene from the grids and its atlas gives maps/scenes/scene_###.png.

Expected scene_###.json:
  {"tiles": [[sx, sy, w, h, xoff, yoff], ...],
   "index": {"<picid // 2>": tile number, ...},   duplicates point at the same tile
   "absent": [picid // 2, ...]}                   ids that have no picture in the game files
"""
import gzip
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
# Objects on the same diagonal may overlap in either order, which moves a few edge pixels.
TOLERANCE = 60


def load(name, *shape):
    return np.frombuffer(gzip.decompress((HERE / f"{name}.dat").read_bytes()), "<i2").reshape(shape)


grids, slots = load("scenes", 100, 6, 64, 64), load("slots", 100, 200, 11)
scripts = json.loads((HERE / "script_pics.json").read_text())
CELLS = sorted(((x, y) for x in range(64) for y in range(64)), key=lambda p: (p[0] + p[1], p[0]))


def drawable(pic):
    return pic > 0 and pic != 15000


def needed(scene):
    pics = {int(p) // 2 for p in np.unique(grids[scene, :3]) if drawable(p)}
    pics |= {int(p) // 2 for p in np.unique(slots[scene, :, 5:8]) if drawable(p)}
    for _, last, first in slots[scene, :, 5:8]:
        if drawable(first) and last > first:
            pics |= {p // 2 for p in range(int(first), int(last) + 1, 2)}
    return pics | set(scripts.get(str(scene), []))


def redraw(scene, atlas, doc):
    canvas = Image.new("RGBA", (2600, 1900))
    grid, cut = grids[scene], {}

    def put(pic, x, y, up):
        number = doc["index"].get(str(pic // 2)) if drawable(pic) else None
        if number is None:
            return
        sx, sy, w, h, xoff, yoff = doc["tiles"][number]
        tile = cut.setdefault(number, atlas.crop((sx, sy, sx + w, sy + h)))
        canvas.paste(tile, (1300 + 18 * (x - y) - xoff, 500 + 9 * (x + y) - yoff - int(up)), tile)

    for x, y in CELLS:
        put(int(grid[0, y, x]), x, y, 0)
    for x, y in CELLS:
        put(int(grid[1, y, x]), x, y, grid[4, y, x])
        slot = grid[3, y, x]
        if 0 <= slot < 200:
            put(int(slots[scene, slot, 7]), x, y, grid[4, y, x])
        put(int(grid[2, y, x]), x, y, grid[5, y, x])
    return np.array(canvas.crop(canvas.getbbox()))


failed = 0
for scene in range(84):
    base = ROOT / f"game/content/scenes/scene_{scene:03}"
    doc = json.loads(base.with_suffix(".json").read_text())
    if "index" not in doc:
        # The first export kept one id per tile and dropped its duplicates.
        doc = {"tiles": doc["tiles"], "index": {str(s): i for i, s in enumerate(doc["slots"])}, "absent": []}
    missing = sorted(needed(scene) - {int(k) for k in doc["index"]} - set(doc["absent"]))
    mine = redraw(scene, Image.open(base.with_suffix(".png")).convert("RGBA"), doc)
    real = np.array(Image.open(ROOT / f"maps/scenes/scene_{scene:03}.png").convert("RGBA"))
    if mine.shape != real.shape:
        off = "size differs"
    else:
        off = int(((mine != real).any(2) & ((mine[..., 3] > 0) | (real[..., 3] > 0))).sum())
    good = not missing and off != "size differs" and off <= TOLERANCE
    failed += not good
    if not good or doc["absent"]:
        print(f"{'ok   ' if good else 'WRONG'} scene {scene:03}: {len(missing)} ids missing {missing[:8]}, pixels off: {off}, absent: {doc['absent']}")
print(f"{84 - failed} of 84 scenes pass")
sys.exit(bool(failed))
