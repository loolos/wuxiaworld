# Main-map coordinate data

Numeric coordinate data for the walkable world map of a 1996 DOS-era
wuxia RPG. This folder contains **data only — no artwork**. The map art
is a set of 36x18 isometric tiles in the game's `MMAP.GRP` / `MMAP.IDX`
pair and must be extracted locally from the game files (see
"Regenerating" below). The JSON files here describe *where* every tile
goes and *which cells the player may stand on*.

## Files

| File | Content |
|---|---|
| `mmap.json` | Five 480x480 grids plus derived data. `meta` holds the coordinate rules; `grids` holds the five flat layers; `blocked` lists every impassable cell as `[x, y]` |
| `entrances.json` | Main-map entrance cells for all 79 scenes that have one (158 entries, 95 distinct cells), with scene-local spawn points and initial lock state |
| `report.json` | Per-grid stats (nonzero counts, min/max, unique values) and walkable/blocked totals |
| `scene_raw.json` | Unnamed raw dump of the 84 scene records (`<h10s20h`, name field dropped): `[id, music_out, music_in, jump_scene, enter_condition, entry_x1, entry_y1, entry_x2, entry_y2, in_x, in_y, exit_x1, exit_x2, exit_x3, exit_y1, exit_y2, exit_y3, jump_x1, jump_y1, jump_x2, jump_y2]`. Use it to verify the field order behind `data/scene.json` |
| `extract_grids.py` | The generator. Standard library only; run it against a local game directory to rebuild the JSON files |

## Coordinate system

- Grid: **480 x 480**, signed 16-bit values, flat index `y * 480 + x`.
- Screen projection (same formula as the in-game scenes and battle maps):

  ```
  screen = (18 * (x - y), 9 * (x + y)) - (tile_xoff, tile_yoff)
  ```

  Ground tiles are 36x18, so `18` and `9` are the half-tile extents.
  `tile_xoff` / `tile_yoff` come from the tile header (in the local
  `sprites/report.json` produced by the sprite extractor).
- Movement is one grid cell per step: up `(0, -1)`, right `(1, 0)`,
  left `(-1, 0)`, down `(0, 1)`. Player coordinates are clamped to
  `[10, 470]` on both axes.
- The camera is centered on the player; only the visible viewport of
  tiles is drawn (typically a few dozen cells, not the whole map).

## The five layers

| Layer | File | Meaning |
|---|---|---|
| `earth` | `EARTH.002` | Ground tile picid per cell |
| `surface` | `SURFACE.002` | Surface-overlay tile picid (sparse; 0 = none) |
| `building` | `BUILDING.002` | Building tile picid — only set on the anchor cell of each building |
| `buildx` | `BUILDX.002` | Footprint anchor X for occupied cells (0 = not occupied) |
| `buildy` | `BUILDY.002` | Footprint anchor Y for occupied cells (0 = not occupied) |

Tile lookup: `picid -> tile slot = picid // 2` in the `MMAP` set.
Draw order: `earth` then `surface` in a single pass, then `building`
sorted by `(x + y, x)` for depth.

## Walkability

There is no separate walkability file. A cell is passable iff:

```
buildx[x, y] == 0 AND buildy[x, y] == 0
```

`buildx`/`buildy` mark every cell a building's footprint covers with
the anchor cell's coordinates; only the anchor cell carries a
`building` picid. Measured totals: **214,303 walkable / 16,097 blocked**
of 230,400 cells. The `blocked` array in `mmap.json` is precomputed
from this rule — use it directly instead of re-deriving it.

Water is **passable**: standing on a water tile only toggles a
"by boat" state. Water tiles are `earth` picids in these step-2 ranges
(see `meta.boat_picid_ranges` in `mmap.json`).

## Scene entrances

`entrances.json` was derived from the decoded scene table
(`data/scene.json` in the local asset extraction), fields `entry_x1/y1`
and `entry_x2/y2` (the main-map "outside entrance" pair, in 480x480
coordinates), `in_x/in_y` (spawn point inside the 64x64 scene) and
`enter_condition`. The scene-local exits are `exit_x1..3` / `exit_y1..3`
in the same table — they are not main-map coordinates.

- Stepping onto an entrance cell enters that scene, **checked before
  the walkability test** — all 158 entrance records sit on
  building-footprint cells (`walkable: false`), so never filter
  entrances by walkability.
- `enter_condition` is the **initial** state only: `0` = open,
  `1` = locked, `2` = requires lightness >= 70. Runtime events unlock
  scenes (opcode 39 unlocks one scene, opcode 54 unlocks all except
  scenes 2, 38, 75, 80).
- On entry, the player's scene-local position becomes
  `spawn_in_scene`. Leaving through a scene exit returns to the exact
  main-map cell the player entered from.
- Scenes **4, 13, 14, 82, 83** have no main-map entrance; they are
  reached only through `jump_scene` doors from other scenes.

## Regenerating

```powershell
# mmap.json + report.json only
python extract_grids.py --game <game directory>

# also rebuild entrances.json from a local extracted_assets tree
python extract_grids.py --game <game directory> --out grids --assets <extracted_assets dir>
```

Artwork (tile PNGs) is produced separately by the local sprite
extractor (`extract.py`, RLE decode against `MMAP.COL`) and is
deliberately **not** committed here.
