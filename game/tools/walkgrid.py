"""Derive walkable-floor grids from the stitched scene images.

The original ALLSIN grids are not in this repository. This script samples each
ground diamond, keeps the ones that look like floor, then applies the manual
corrections below. Output: content/walk/NNN.txt, 64 rows (y) of 64 cells (x).

    python3 tools/walkgrid.py            # write the grids
    python3 tools/walkgrid.py --preview  # also write preview-NNN.png to review
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

GAME = Path(__file__).resolve().parent.parent


def cave(r, g, b):
    return (r >= b + 2) & (r < 110) & (r > 24)


def yard(r, g, b):
    stone = (abs(r - g) < 22) & (abs(g - b) < 22) & (r > 55) & (r < 190)
    grass = (g >= r - 6) & (g > b + 15) & (g < 150)
    dirt = (r > 120) & (g > 95) & (b > 55) & (r - g < 60) & (g - b > 20)
    return stone | grass | dirt


def box(x0, y0, x1, y1):
    return [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]


# origin: screen position of cell (0,0), the same values as content/scenes.ts.
# floor: colour test, or None to start from "everything is open".
SCENES = {
    0: dict(origin=(1008, 13), floor=None, close=(
        # east house: outer walls, partition, furniture
        box(18, 18, 32, 18) + box(18, 18, 18, 25) + box(32, 18, 32, 25) + box(18, 25, 24, 25) + box(26, 25, 32, 25)
        + box(23, 20, 23, 24) + box(26, 19, 31, 19) + box(26, 21, 27, 22) + box(19, 19, 21, 19) + box(19, 20, 19, 22)
        # west house
        + box(12, 30, 12, 40) + box(12, 30, 19, 30) + box(19, 30, 19, 33) + box(19, 35, 19, 40) + box(12, 40, 19, 40)
        + box(13, 31, 16, 31) + [(15, 32), (13, 33)] + box(15, 36, 16, 37)), open=[]),
    5: dict(origin=(1152, 67), floor=cave,
            close=box(20, 21, 23, 21) + box(16, 18, 30, 19) + [(20, 18), (21, 17)],
            # corridors narrower than one tile, then the two hidden passages
            open=box(18, 43, 30, 43) + box(17, 29, 20, 29) + box(37, 28, 41, 28) + box(41, 29, 43, 29)
            + box(43, 24, 43, 28) + [(14, 37), (15, 27), (16, 26)] + box(26, 37, 29, 37) + box(33, 17, 37, 17)
            + [(13, 37), (34, 34), (35, 35)]
            # behind the stone door
            + box(21, 15, 21, 20) + box(17, 15, 20, 17) + box(26, 17, 30, 19)),
    50: dict(origin=(963, -10), floor=yard,
             close=box(0, 0, 63, 16) + box(0, 0, 12, 63) + box(0, 46, 63, 63) + box(42, 0, 63, 63)
             + box(13, 17, 14, 32) + [(18, 29)],
             open=[(32, 25), (33, 25), (32, 26), (20, 19), (22, 21), (23, 21), (20, 25), (20, 26), (20, 27), (18, 33),
                   (42, 34), (43, 34)]),
}


def grid(scene, conf):
    image = np.array(Image.open(GAME.parent / f"maps/scenes/scene_{scene:03}.png").convert("RGB")).astype(int)
    ox, oy = conf["origin"]
    dy, dx = np.mgrid[-17:1, -18:18]
    inside = abs(dx + .5) / 18 + abs(dy + 8.5) / 9 <= .85
    floor = np.zeros((64, 64), bool)
    for x in range(64):
        for y in range(64):
            if not conf["floor"]:
                floor[x, y] = True
                continue
            px, py = ox + 18 * (x - y) + dx[inside], oy + 9 * (x + y) + dy[inside]
            ok = (px >= 0) & (py >= 0) & (px < image.shape[1]) & (py < image.shape[0])
            if ok.sum() > 50:
                floor[x, y] = conf["floor"](*image[py[ok], px[ok]].T).mean() > .5
    for cell in conf["close"]:
        floor[cell] = False
    for cell in conf["open"]:
        floor[cell] = True
    return image, floor


def preview(scene, image, floor, origin):
    base = Image.fromarray(image.astype("uint8")).convert("RGBA")
    layer = Image.new("RGBA", base.size)
    draw = ImageDraw.Draw(layer)
    for x, y in np.argwhere(floor):
        cx, cy = origin[0] + 18 * (x - y), origin[1] + 9 * (x + y) - 8
        draw.polygon([(cx - 17, cy), (cx, cy - 8), (cx + 17, cy), (cx, cy + 8)], fill=(0, 255, 0, 80))
    Image.alpha_composite(base, layer).convert("RGB").save(f"preview-{scene:03}.png")


for scene, conf in SCENES.items():
    image, floor = grid(scene, conf)
    rows = ["".join(".#"[not floor[x, y]] for x in range(64)) for y in range(64)]
    (GAME / f"content/walk/{scene:03}.txt").write_text("\n".join(rows) + "\n")
    if "--preview" in sys.argv:
        preview(scene, image, floor, conf["origin"])
