"""Builds the pictures of battles, all in the format of the scene atlases.

  game/content/wars/war_###      battlefield tiles, "index" by picid // 2
  game/content/fighters/###      every frame of one fighter, by frame number. Frames go by attack
                                 type (data: anim), and inside a type by direction: up-right,
                                 down-right, up-left, down-left
  game/content/effects/##        the frames of one effect group, see game/content/effects.ts

Battlefields use the tile numbers of the scenes, so the pictures come from the scene atlases.
A few tiles appear in no scene. Put those into maps/grids/war_extra/ as <number>.png, with their
offsets in offsets.json: {"<number>": [xoff, yoff]}. Tiles still missing are listed as "absent".

Run from the repository root: python3 maps/grids/build_battle_art.py
Needs Pillow and numpy. Prints how well each rebuilt map matches its picture.
"""
import array, glob, gzip, json, os
import numpy as np
from PIL import Image

OUT = 'game/content/wars'
WARS = json.load(open('data/war.json'))
MAPS = sorted({w['map'] for w in WARS})
grid = np.array(array.array('h', gzip.open('maps/grids/wars.dat').read())).reshape(26, 2, 64, 64)

sheets, tiles = {}, {}
for path in sorted(glob.glob('game/content/scenes/*.json')):
    atlas = json.load(open(path))
    for key, n in atlas['index'].items():
        if int(key) in tiles:
            continue
        if path not in sheets:
            sheets[path] = Image.open(path[:-5] + '.png').convert('RGBA')
        sx, sy, w, h, xoff, yoff = atlas['tiles'][n]
        tiles[int(key)] = (sheets[path].crop((sx, sy, sx + w, sy + h)), xoff, yoff)

extra = 'maps/grids/war_extra/'
if os.path.exists(extra + 'offsets.json'):
    for key, (xoff, yoff) in json.load(open(extra + 'offsets.json')).items():
        tiles.setdefault(int(key), (Image.open(f'{extra}{key}.png').convert('RGBA'), xoff, yoff))


def cells(m):
    """Every tile of a map in drawing order: all ground, then buildings by diagonal."""
    for layer in (0, 1):
        for s in range(127):
            for y in range(max(0, s - 63), min(64, s + 1)):
                picid = int(grid[m, layer, y, s - y])
                if picid > 0:
                    yield picid // 2, 18 * (s - 2 * y), 9 * s


def origin(m):
    """Where the anchor of cell (0, 0) lies in the picture. Known tiles fix the extents."""
    placed = [(x - tiles[t][1], y - tiles[t][2]) for t, x, y in cells(m) if t in tiles]
    return -min(x for x, _ in placed), -min(y for _, y in placed)


def rebuild(m, size, at):
    image = Image.new('RGBA', size)
    for t, x, y in cells(m):
        if t in tiles:
            pic, xoff, yoff = tiles[t]
            image.alpha_composite(pic, (at[0] + x - xoff, at[1] + y - yoff))
    return image


def pack(ids, source):
    """Shelf packing, tallest first. Equal pictures share a place."""
    shapes = {}
    for t in ids:
        pic, xoff, yoff = source[t]
        shapes.setdefault((pic.tobytes(), pic.size, xoff, yoff), []).append(t)
    order = sorted(shapes.items(), key=lambda e: (-e[0][1][1], -e[0][1][0]))
    width = max(512, max(pic.size[0] for pic, _, _ in (source[t] for t in ids)))
    x, y, shelf, out, index = 0, 0, 0, [], {}
    for (_, (w, h), xoff, yoff), group in order:
        if x + w > width:
            x, y, shelf = 0, y + shelf, 0
        shelf = max(shelf, h)
        for t in group:
            index[str(t)] = len(out)
        out.append([x, y, w, h, xoff, yoff])
        x += w
    sheet = Image.new('RGBA', (width, y + shelf))
    for group in shapes.values():
        place = out[index[str(group[0])]]
        sheet.paste(source[group[0]][0], tuple(place[:2]))
    return sheet, out, index


def exact(image):
    """The same picture with a palette, when it has few enough colours. Loses nothing."""
    pixels = np.array(image)
    pixels[pixels[..., 3] == 0] = 0
    colours, place = np.unique(pixels.reshape(-1, 4), axis=0, return_inverse=True)
    if len(colours) > 256:
        return image
    small = Image.fromarray(place.reshape(pixels.shape[:2]).astype(np.uint8), 'P')
    small.putpalette(colours[:, :3].tobytes(), 'RGB')
    small.info['transparency'] = bytes(colours[:, 3].tolist())
    return small


everywhere = set()
os.makedirs(OUT, exist_ok=True)
for m in MAPS:
    picture = Image.open(f'maps/war/war_{m:03}.png').convert('RGBA')
    at = origin(m)
    ids = {t for t, _, _ in cells(m)}
    lost = sorted(ids - set(tiles))
    everywhere |= set(lost)
    a = np.array(rebuild(m, picture.size, at)).astype(int)
    b = np.array(picture).astype(int)
    same = float((np.abs(a - b).max(axis=2) <= 8).mean())
    sheet, table, index = pack(sorted(ids & set(tiles)), tiles)
    exact(sheet).save(f'{OUT}/war_{m:03}.png', optimize=True)
    json.dump({'tiles': table, 'index': index, 'absent': lost}, open(f'{OUT}/war_{m:03}.json', 'w'), separators=(',', ':'))
    print(f'{m:2} tiles {len(ids):3} same {same:.4f} origin {at} absent {lost}')
print('absent in all', sorted(everywhere))


REPORT = json.load(open('sprites/report.json'))
PEOPLE = json.load(open('data/person.json'))


def frames(name, numbers):
    entries = {e['slot']: e for e in REPORT[name]['entries']}
    return {i: (Image.open(f'sprites/{name}/{entries[i]["file"]}').convert('RGBA'), entries[i]['xoff'], entries[i]['yoff'])
            for i in numbers if i in entries and entries[i]['width'] > 0}


def write(folder, name, source, count):
    """One file per group: "tiles" and "frames", the tile of every frame, -1 where it is empty."""
    os.makedirs(f'game/content/{folder}', exist_ok=True)
    sheet, table, index = pack(sorted(source), source)
    exact(sheet).save(f'game/content/{folder}/{name}.png', optimize=True)
    json.dump({'tiles': table, 'frames': [index.get(str(i), -1) for i in range(count)]},
              open(f'game/content/{folder}/{name}.json', 'w'), separators=(',', ':'))


# Everybody who fights in a war, and everybody who can join (kdef opcode 10).
joins = {i['args'][0] for line in open('kdef/events.jsonl') for i in json.loads(line)['instructions'] if i['op'] == 10}
fighting = {w[f'{kind}_{i}'] for w in WARS for kind, n in (('enemy', 20), ('manual', 6), ('auto', 6)) for i in range(1, n + 1)}
empty = 0
heads = sorted({PEOPLE[i]['head'] for i in joins | fighting | {0} if i >= 0})
for head in heads:
    name = f'FIGHT{head:03}'
    count = max(4 * sum(p[f'anim_frames_{i}'] for i in range(1, 6)) for p in PEOPLE if p['head'] == head)
    source = frames(name, range(count))
    empty += count - len(source)
    write('fighters', f'{head:03}', source, count)
print('fighters', len(heads), 'empty frames', empty)

text = open('game/content/effects.ts').read()
groups = [int(n) for n in text[text.index('effects=[') + 9:text.index(']', text.index('effects=['))].replace('\n', '').split(',')]
start = 0
for n, length in enumerate(groups):
    source = frames('EFT', range(start, start + length))
    write('effects', f'{n:02}', {i - start: pic for i, pic in source.items()}, length)
    start += length
print('effects', len(groups), 'pictures', start)
