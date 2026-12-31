"""Rebuild small map areas that change during play, by cloning nearby texture.

The original scene tiles are not in this repository, so the stitched images still
show the yetis and the closed door. Output: content/patches/*.png; positions are
listed in content/scenes.ts.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

GAME = Path(__file__).resolve().parent.parent
im = np.array(Image.open(GAME.parent / "maps/scenes/scene_005.png").convert("RGB"))


def clone(out, mask, shift):
    ys, xs = np.nonzero(mask)
    out[ys, xs] = im[ys + shift[1], xs + shift[0]]


def polygon(points):
    layer = Image.new("1", (im.shape[1], im.shape[0]))
    ImageDraw.Draw(layer).polygon(points, fill=1)
    return np.array(layer)


def floor(out, mask):
    # The cave floor tile repeats every 36x18 pixels. Build one clean diamond-aligned tile.
    ys, xs = np.nonzero(mask)
    sx, sy = 1180, 352
    out[ys, xs] = im[sy + (ys - sy) % 18, sx + (xs - sx) % 36]


def save(name, out, mask):
    ys, xs = np.nonzero(mask)
    x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    rgba = np.dstack([out, np.where(mask, 255, 0).astype("uint8")])[y0:y1, x0:x1]
    Image.fromarray(rgba).save(GAME / f"content/patches/{name}.png", optimize=True)
    print(name, x0, y0)


# Yetis in the west chamber (event 49).
out = im.copy()
wall = polygon([(917, 532), (957, 532), (957, 569), (917, 566)])
low = polygon([(917, 567), (957, 570), (962, 577), (973, 577), (974, 612), (970, 618), (957, 617), (950, 617), (940, 621), (934, 618), (934, 590), (917, 582)])
clone(out, wall, (44, 4))
floor(out, low)
save("005-yeti-west", out, wall | low)

# Yetis in front of the treasure room (event 50).
out = im.copy()
wall = polygon([(1349, 443), (1424, 443), (1424, 478), (1405, 477), (1380, 470), (1362, 456), (1349, 450)])
low = polygon([(1349, 450), (1362, 456), (1380, 470), (1405, 477), (1424, 478), (1424, 497), (1384, 501), (1366, 503), (1352, 518), (1334, 520), (1312, 512), (1312, 462), (1342, 460)])
clone(out, wall, (144, 72))
floor(out, low)
save("005-yeti-east", out, wall | low)

# The door in the stone wall (event 53).
out = im.copy()
door = polygon([(1143, 383), (1160, 390), (1160, 439), (1143, 431)])
floor(out, door)
out[door] = (out[door] * .55).astype("uint8")
save("005-door", out, door)
