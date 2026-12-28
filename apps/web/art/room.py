"""The room and the table all around you, seen from your own chair: blender -b --factory-startup --python room.py -- <folder of room_signs.mjs> <out.webp> [pixels per degree] [samples]

The eye, the table and the part of the panorama come from src/client/board/views.json, so the 3D opponents and cards land exactly
on this picture. The walls take the colour in play. So the room is photographed twice, with white and with black walls: what
differs is how much of the page's colour shows through, and that becomes the transparency of the picture."""
import json, os, random, re, sys

from contextlib import contextmanager

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from studio import *
from table import table

SIGNS, OUT, *rest = sys.argv[sys.argv.index("--") + 1:]
SAMPLES = int(rest[1]) if len(rest) > 1 else 80
# Only for looking closely while drawing: turn to the right, tilt up and width of the view, all in degrees; the walls are blue then
LOOK = [float(n) for n in rest[2].split(",")] if len(rest) > 2 else None
view = json.load(open(os.path.join(HERE, "../src/client/board/views.json")))
rx, rz = view["table"]["rx"], view["table"]["rz"]
# Phones cannot always hold a picture wider than 5120 pixels
PIXELS = float(rest[0]) if rest else 5120 / (2 * view["picture"]["side"])
# There is room to walk around the players
FLOOR, WALL, SIDE, FRONT = -2.5, -rz - 4.4, 10.6, 8.6

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
random.seed(4)

INK, CREAM = "#17151f", "#efe4cf"
RED, BLUE, GREEN, YELLOW = "#d9232e", "#0a62c9", "#0b8440", "#ffc600"
COLORS = [RED, YELLOW, GREEN, BLUE]
OAK, WALNUT = ("#a8703f", "#5f3518"), ("#6b3d22", "#2c140a")
GOLD = lambda: brushed("#dcb25a", 0.2)
STEEL = lambda: brushed("#c9ccd6", 0.2)
walls = []


def wall(share, paper):
    """Painted in the colour in play, or papered with a pattern in the same colour."""
    def make(n):
        rough = n("TexNoise", {"Vector": n.at(), "Scale": 28, "Detail": 3})
        paint = n.tree.nodes.new("ShaderNodeRGB")
        walls.append((paint, share))
        color = paint.outputs[0]
        if paper:
            image = n.tree.nodes.new("ShaderNodeTexImage")
            image.image = bpy.data.images.load(os.path.join(SIGNS, "wallpaper.png"))
            split = n("SeparateXYZ", {0: n("TexCoord", out="Object")}, "X"), n("SeparateXYZ", {0: n("TexCoord", out="Object")}, "Y")
            n.fill(image, {"Vector": n("CombineXYZ", {0: n.math("DIVIDE", split[0], 1.5), 1: n.math("DIVIDE", split[1], 1.5)})})
            color = n.mix(1.0, color, image.outputs["Color"], "MULTIPLY")
        n.set({"Base Color": color, "Roughness": 0.62, "Normal": n.bump(rough, 0.004)})
    return material(f"wall {share} {paper}", make)


@contextmanager
def facing(turn):
    """Things made for the wall at the far side, on another one: 90 is the wall on your left, -90 on your right, 180 behind you."""
    away = {0: -WALL, 180: FRONT}.get(turn, SIDE)
    with moved((0, 0, 0), turn), moved((0, 0, -away - WALL)):
        yield


def shell():
    boards = wood("#a5683a", "#5b3017", "Z", gloss=0.2, size=1.0)
    x = -SIDE
    while x < SIDE:
        z = WALL - random.uniform(0, 3)
        while z < FRONT:
            long = random.uniform(2.6, 4.2)
            box((x + 0.24, FLOOR - 0.1, z + long / 2), (0.472, 0.1, long - 0.012), boards, 0.008)
            z += long
        x += 0.48
    solid([(-SIDE, 0, WALL), (SIDE, 0, WALL), (SIDE, 0, FRONT), (-SIDE, 0, FRONT)], [(3, 2, 1, 0)], (0, FLOOR - 0.09, 0), matt("#1c0e07"), smooth=False)
    box((0, FLOOR + 8.8, (WALL + FRONT) / 2), (2 * SIDE, 0.1, FRONT - WALL), matt(CREAM, 0.4), 0)
    for turn, middle, half in ((0, 0, SIDE), (180, 0, SIDE), (90, -(WALL + FRONT) / 2, (FRONT - WALL) / 2), (-90, (WALL + FRONT) / 2, (FRONT - WALL) / 2)):
        with facing(turn), moved((middle, 0, 0)):
            side_of_room(half)


def side_of_room(half):
    box((0, FLOOR, WALL - 0.1), (2 * half, 9.2, 0.2), wall(1, True), 0)
    # Panelling up to the hip, with raised fields in mouldings, a rail over it and a skirting board
    paint = wall(0.72, False)
    box((0, FLOOR, WALL + 0.03), (2 * half, 2.9, 0.06), paint, 0)
    count = round(2 * half / 1.95)
    step = 2 * half / count
    for i in range(count):
        x = (i + 0.5) * step - half
        for deep, inset in ((0.03, 0), (0.055, 0.07), (0.035, 0.14)):
            box((x, FLOOR + 0.62 + inset, WALL + 0.06 + deep / 2), (step - 0.4 - 2 * inset, 1.95 - 2 * inset, deep), paint, 0.02)
        box((x, FLOOR + 0.75 + 0.06, WALL + 0.095), (step - 0.8, 1.56, 0.06), paint, 0.05)
    white = matt(CREAM, 0.4)
    for y, high, deep in ((2.86, 0.05, 0.1), (2.9, 0.12, 0.16), (3.0, 0.05, 0.22), (0, 0.36, 0.1), (0.34, 0.07, 0.07)):
        box((0, FLOOR + y, WALL + 0.05 + deep / 2), (2 * half, high, deep), white, 0.02)
    # Crown moulding under the ceiling
    for y, high, deep in ((8.35, 0.12, 0.12), (8.47, 0.2, 0.26), (8.67, 0.14, 0.42)):
        box((0, FLOOR + y, WALL + deep / 2), (2 * half, high, deep), white, 0.04)


def window(x, width=4.2, high=4.4):
    """A sash window on a night in the city, between two velvet curtains."""
    foot, frame = FLOOR + 3.1, matt(CREAM, 0.35)
    def city(n):
        where = n("TexCoord", out="UV")
        up = n("SeparateXYZ", {0: where}, "Y")
        sky = n.mix(n.ramp(up, 0.1, 0.9), "#3b3a6e", "#0b1030")
        lights = n("TexVoronoi", {"Vector": where, "Scale": 15, "Randomness": 1})
        dots = n.math("MULTIPLY", n.ramp(lights, 0.24, 0.17, 0, 1), n.ramp(up, 0.62, 0.3, 0, 1))
        warm = n.mix(n("SeparateXYZ", {0: n("TexVoronoi", {"Vector": where, "Scale": 15, "Randomness": 1}, "Color")}, "X"), "#ffb45c", "#ff6f91")
        n.set({"Base Color": "#000000", "Roughness": 0.4, "Specular IOR Level": 0.2, "Emission Color": n.mix(dots, sky, warm), "Emission Strength": 0.8})
    with moved((x, foot, WALL)):
        sheet((0, 0, 0.03), width, high, material("city", city))
        for side in (-1, 1):
            box((side * width / 2, -0.1, 0.1), (0.2, high + 0.2, 0.2), frame, 0.03)
            box((side * width / 6, 0, 0.07), (0.07, high, 0.08), frame, 0.02)
        for y, thick in ((-0.12, 0.2), (high * 0.5 - 0.05, 0.12), (high - 0.05, 0.2)):
            box((0, y, 0.1), (width + 0.1, thick, 0.2), frame, 0.03)
        box((0, -0.2, 0.15), (width + 0.7, 0.1, 0.3), frame, 0.03)
        lathe((0, high + 0.35, 0.46), [(0.001, -width / 2 - 1.1), (0.09, -width / 2 - 1.05), (0.045, -width / 2 - 0.95), (0.045, width / 2 + 0.95), (0.09, width / 2 + 1.05), (0.001, width / 2 + 1.1)], GOLD(), (0, 0, 90), 24)
        for side in (-1, 1):
            curtain(side * (width / 2 + 0.35), 1.15, high + 0.35 + 2.9)


def curtain(x, width, long):
    """Velvet in deep folds, from its rail down to just over the floor."""
    across, down = np.linspace(0, 1, 181), np.linspace(0, 1, 40)
    s, t = np.meshgrid(across, down)
    fold = np.sin(s * math.pi * 11 + 0.5 * np.sin(t * 5)) * (0.05 + 0.06 * t) + 0.02 * np.sin(s * 47 + t * 9)
    points = np.stack([x + (s - 0.5) * width * (1 + 0.06 * t), long * (1 - t) - 2.9, 0.46 + fold], -1).reshape(-1, 3)
    faces = [(r * 181 + c, (r + 1) * 181 + c, (r + 1) * 181 + c + 1, r * 181 + c + 1) for r in range(39) for c in range(180)]
    solid(points, faces, (0, 0, 0), cloth("#7d1f2b", 90, "#a93a44"))


def sideboard(width=5.0):
    """A low cabinet on tapered legs, with a record player and some games on it."""
    body, front, high, deep = wood(*WALNUT, "X", gloss=0.25), wood(*OAK, "X", gloss=0.3), 1.75, 1.4
    for x in (-1, 1):
        for z in (0.2, deep - 0.2):
            lathe((x * (width / 2 - 0.35), 0, z), [(0.001, 0), (0.05, 0), (0.09, 0.6), (0.001, 0.6)], GOLD(), sides=20)
    box((0, 0.6, deep / 2), (width, high, deep), body, 0.04)
    for i in range(4):
        x = (i - 1.5) * (width - 0.24) / 4
        box((x, 0.72, deep + 0.005), ((width - 0.3) / 4 - 0.03, high - 0.24, 0.05), front, 0.012)
        ball((x + (0.42 if i % 2 == 0 else -0.42), 1.55, deep + 0.07), 0.05, GOLD())
    with moved((0, 0.6 + high, deep / 2)):
        with moved((-1.35, 0, 0), 4):
            box((0, 0.03, 0), (1.5, 0.26, 1.15), wood(*OAK, "X", gloss=0.25), 0.03)
            lathe((-0.15, 0.29, 0), [(0.001, 0), (0.5, 0), (0.5, 0.035), (0.49, 0.045), (0.001, 0.045)], material("record", grooves), sides=96)
            lathe((-0.15, 0.336, 0), [(0.001, 0), (0.17, 0), (0.17, 0.004), (0.001, 0.004)], matt(RED, 0.3))
            lathe((-0.15, 0.34, 0), [(0.02, 0), (0.02, 0.05), (0.001, 0.055)], STEEL(), sides=16)
            lathe((0.55, 0.29, -0.35), [(0.001, 0), (0.09, 0), (0.09, 0.06), (0.04, 0.07), (0.04, 0.14), (0.001, 0.14)], STEEL(), sides=32)
            cord([(0.55, 0.42, -0.35), (0.52, 0.43, 0.1), (0.3, 0.375, 0.32)], 0.018, STEEL())
        y = 0
        for i, (w, h) in enumerate(((1.5, 0.26), (1.35, 0.22), (1.2, 0.2))):
            with moved((0.35 + random.uniform(-0.05, 0.05), y, 0), random.uniform(-8, 8)):
                box((0, 0, 0), (w, h, 0.9), matt([BLUE, YELLOW, GREEN][i], 0.4), 0.012)
                sheet((0, 0.01, 0.4515), w - 0.03, h - 0.02, picture(SIGNS, f"flat{3 - i}"))
            y += h
        with moved((0.3, y, 0.05), 20):
            die(0.34, YELLOW)
        with moved((1.85, 0, 0)):
            plant(0.4, 15)


def grooves(n):
    split = n("SeparateXYZ", {0: n("TexCoord", out="Object")}, "X"), n("SeparateXYZ", {0: n("TexCoord", out="Object")}, "Z")
    far = n.math("SQRT", n.math("ADD", n.math("MULTIPLY", split[0], split[0]), n.math("MULTIPLY", split[1], split[1])))
    n.set({"Base Color": "#0b0a0d", "Roughness": 0.28, "Normal": n.bump(n.math("SINE", n.math("MULTIPLY", far, 420)), 0.004)})


def dartboard(x, y, size=1.7):
    with moved((x, y, WALL)):
        lathe((0, 0, 0), [(0.001, 0), (size * 0.62, 0), (size * 0.63, 0.05), (size * 0.6, 0.12), (size * 0.5, 0.13), (size * 0.5, 0.1), (0.001, 0.1)], wood(*WALNUT, "Y", gloss=0.3), (90, 0, 0), 96)
        sheet((0, -size / 2, 0.135), size, size, picture(SIGNS, "darts", roughness=0.7))
        for u, v, color in ((0.03, 0.05, RED), (-0.22, 0.3, BLUE), (0.3, -0.12, YELLOW)):
            with moved((u, v, 0.13)):
                lathe((0, 0, 0), [(0.001, 0), (0.007, 0.02), (0.008, 0.1), (0.022, 0.12), (0.022, 0.3), (0.01, 0.33), (0.01, 0.52), (0.001, 0.52)], STEEL(), (84, 0, 0), 16)
                # Two flights, crossing each other
                for x, z in ((1, 0), (0, 1)):
                    shape = [(-0.1, 0.44), (0, 0.36), (0.1, 0.44), (0.1, 0.62), (0, 0.56), (-0.1, 0.62)]
                    solid([(w * x, y, w * z) for w, y in shape], [(0, 1, 2, 3, 4, 5)], (0, 0, 0), matt(color, 0.4), (84, 0, 0), smooth=False)


def door(x, width=3.0, high=6.6):
    paint, frame = wood(*WALNUT, "Y", gloss=0.3), matt(CREAM, 0.35)
    # In front of the rail and the skirting board, which run along the whole wall
    with moved((x, FLOOR, WALL + 0.12)):
        box((0, 0, 0.1), (width, high, 0.2), paint, 0.01)
        for u in (-1, 1):
            box((u * (width / 2 + 0.17), 0, 0.14), (0.34, high + 0.3, 0.28), frame, 0.04)
            for y, tall in ((0.45, 1.9), (2.75, 3.4)):
                box((u * width * 0.23, y, 0.205), (width * 0.37, tall, 0.05), paint, 0.03)
                box((u * width * 0.23, y + 0.12, 0.225), (width * 0.37 - 0.24, tall - 0.24, 0.05), paint, 0.04)
        box((0, high, 0.14), (width + 0.68, 0.34, 0.28), frame, 0.04)
        lathe((width / 2 - 0.25, 2.5, 0.2), [(0.001, 0), (0.13, 0), (0.12, 0.03), (0.04, 0.05), (0.04, 0.16), (0.1, 0.2), (0.12, 0.27), (0.08, 0.33), (0.001, 0.34)], GOLD(), (90, 0, 0), 32)


def rug():
    """Wool under the table, with a border in two colours."""
    w, d = 2 * rx + 4.6, 2 * rz + 4.6
    for i, (inset, color, other) in enumerate(((0, "#7a2230", "#94404c"), (0.35, "#e3cfa4", "#cdb482"), (0.5, "#7a2230", "#94404c"), (0.95, "#e3cfa4", "#cdb482"), (1.02, "#203a5e", "#38557d"))):
        box((0, FLOOR + 0.004 * i, 0), (w - 2 * inset, 0.05, d - 2 * inset), cloth(color, 26, other), 0.02)


def sign(y, size):
    """Glass tubes in front of a black plate, so they stand out on a wall of any colour."""
    path = open(os.path.join(HERE, "../src/client/cardArt.ts")).read().split("BUBBLE = '")[1].split("'")[0]
    points, here = [], (0, 0)
    for command, values in tokens(path):
        for curve in curves(command, values, here):
            if command != "M":
                points += [bezier((here, *curve), t) for t in np.linspace(0, 1, 24, endpoint=False)]
            here = curve[-1]
    outline = [((x / 100 - 0.5) * size, y + (0.44 - p / 100) * size) for x, p in points]
    clean = [p for k, p in enumerate(outline) if math.dist(p, outline[k - 1]) > 1e-4]
    ring = [(x * 1.06, y + (p - y) * 1.06) for x, p in clean]
    count = len(ring)
    solid([(x, p, WALL + deep) for deep in (0.02, 0.12) for x, p in ring],
          [tuple(range(count, 2 * count)), *((k, (k + 1) % count, count + (k + 1) % count, count + k) for k in range(count))], (0, 0, 0), matt("#050409", 0.95), smooth=False)
    cord([(x, p, WALL + 0.2) for x, p in clean], 0.028 * size / 2, glow("#ffc873", 5), closed=True)
    inner = [(x * 0.9, y + (p - y) * 0.89 + 0.004, WALL + 0.2) for x, p in clean]
    cord(inner, 0.016 * size / 2, glow("#ff5d73", 4), closed=True)
    for a in range(0, len(clean), len(clean) // 9):
        lathe((clean[a][0], clean[a][1], WALL), [(0.001, 0), (0.03, 0), (0.03, 0.19), (0.001, 0.19)], STEEL(), (90, 0, 0), 16)
    sheet((0, y - 0.5 * size, WALL + 0.21), size, size, picture(SIGNS, "sign", 2.6))
    light((0, y, WALL + 0.7), (0, y, WALL), size * 1.3, 9 * size, (1, 0.72, 0.5))


def tokens(path):
    for command, values in re.findall(r"([MmCcSsLlHhVvZz])([^MmCcSsLlHhVvZz]*)", path):
        yield command, [float(v) for v in re.findall(r"-?(?:\d+\.\d+|\.\d+|\d+)", values)]


def curves(command, values, here, memory={}):
    """Every piece of an SVG path as (control, control, end)."""
    x, y = here
    if command == "M":
        memory["start"] = memory["last"] = tuple(values[:2])
        yield (memory["start"],) * 3
        return
    size = {"C": 6, "S": 4, "L": 2, "H": 1, "V": 1}.get(command.upper(), 0)
    if not size:
        yield here, memory["start"], memory["start"]
        return
    for k in range(0, len(values), size):
        v = values[k:k + size]
        if command in "Hh":
            v = [v[0] + (x if command == "h" else 0), y]
        elif command in "Vv":
            v = [x, v[0] + (y if command == "v" else 0)]
        elif command.islower():
            v = [n + (x, y)[j % 2] for j, n in enumerate(v)]
        points = [tuple(v[j:j + 2]) for j in range(0, len(v), 2)]
        if command in "Ss":
            points.insert(0, (2 * x - memory["last"][0], 2 * y - memory["last"][1]))
        if len(points) == 1:
            points = [(x, y), points[0], points[0]]
        yield tuple(points)
        memory["last"], (x, y) = points[1], points[2]


def bezier(p, t):
    a, b = np.array(p, float), 1 - t
    return tuple(b ** 3 * a[0] + 3 * b * b * t * a[1] + 3 * b * t * t * a[2] + t ** 3 * a[3])


def poster(x, y, name, size=1.15):
    high, frame, z = size * 1.325, wood(*WALNUT, "Y", gloss=0.25), WALL + 0.02
    with moved((x, y, z)):
        for side in (-1, 1):
            box((side * (size / 2 + 0.11), -0.16, 0.05), (0.1, high + 0.32, 0.1), frame, 0.02)
            box((0, high / 2 + side * (high / 2 + 0.11) - 0.05, 0.05), (size + 0.14, 0.1, 0.098), wood(*WALNUT, "X", gloss=0.25), 0.02)
        box((0, -0.08, 0.02), (size + 0.16, high + 0.16, 0.03), matt("#f6f1e6", 0.8), 0)
        sheet((0, 0, 0.037), size, high, picture(SIGNS, name, roughness=0.12))


def shelf(width=4.0, height=6.6):
    deep = 1.15
    side_wood, board = wood(*OAK, "Y", gloss=0.32), wood(*OAK, "X", gloss=0.32)
    for side in (-1, 1):
        box((side * (width / 2 - 0.07), 0, deep / 2), (0.14, height, deep), side_wood, 0.015)
    box((0, 0.2, 0.05), (width - 0.1, height - 0.25, 0.06), wood(*WALNUT, "Y", gloss=0.4), 0)
    levels = [0.3, 1.62, 2.94, 4.2, 5.4]
    for y in (*levels, height - 0.02):
        box((0, y - 0.12, deep / 2), (width - 0.12, 0.12, deep - 0.03), board, 0.012)
    box((0, height - 0.02, deep / 2 + 0.02), (width + 0.16, 0.12, deep + 0.12), board, 0.03)
    box((0, 0, deep - 0.06), (width - 0.14, 0.2, 0.06), board, 0.01)
    left = -width / 2 + 0.18
    kinds = iter([1, 5, 6, 2, 9, 0, 10, 3, 8, 7, 4, 11, 6, 1, 2, 5, 3, 0, 9, 8, 10, 4, 7, 11, 5, 1, 0, 2, 6, 9])
    EDGES = ["#2f3f8f", RED, "#1586a8", "#6a4a35", "#19936f", YELLOW, "#22252f", "#e9dcc0", "#8a5bc4", "#4c8f2f", "#e8712a", "#f4b6c6"]

    def row(y, start, end):
        at = start
        while at < end - 0.2:
            kind, w, h = next(kinds), random.uniform(0.2, 0.33), random.uniform(0.86, 1.08)
            with moved((left + at + w / 2, y, deep / 2 + random.uniform(-0.03, 0.05)), random.uniform(-1.5, 1.5)):
                box((0, 0, 0), (w - 0.012, h, 0.86), matt(EDGES[kind], 0.4), 0.012)
                sheet((0, 0.012, 0.4312), w - 0.03, h - 0.024, picture(SIGNS, f"spine{kind}"))
            at += w
        return at

    row(levels[0], 0, 3.5)
    end = row(levels[2], 0, 1.9)
    row(levels[4], 1.5, 3.6)
    # A pile of lying boxes
    y = levels[1]
    for i, (w, h) in enumerate(((1.6, 0.24), (1.45, 0.22), (1.5, 0.26), (1.2, 0.2))):
        with moved((left + 0.9 + random.uniform(-0.04, 0.04), y, deep / 2), random.uniform(-7, 7)):
            box((0, 0, 0), (w, h, 0.86), matt(EDGES[i], 0.4), 0.012)
            sheet((0, 0.01, 0.4315), w - 0.03, h - 0.02, picture(SIGNS, f"flat{i}"))
        y += h
    with moved((left + 2.35, levels[1], deep / 2 + 0.05), 24):
        die(0.62)
    with moved((left + 3.05, levels[1], deep / 2 + 0.1), -31):
        die(0.44, RED, "#ffffff")
    lathe((left + end + 0.5, levels[2], deep / 2), [(0.001, 0), (0.27, 0), (0.28, 0.04), (0.28, 0.14), (0.26, 0.17), (0.1, 0.2), (0.055, 0.26), (0.075, 0.33), (0.05, 0.4), (0.12, 0.47), (0.27, 0.6), (0.33, 0.78), (0.35, 0.96), (0.33, 0.96), (0.3, 0.78), (0.2, 0.6), (0.001, 0.52)], GOLD())
    for side in (-1, 1):
        ear = [(left + end + 0.5 + side * (0.33 + 0.17 * math.sin(t)), levels[2] + 0.76 - 0.14 * math.cos(t), deep / 2) for t in np.linspace(0.1, 3.0, 16)]
        cord(ear, 0.026, GOLD())
    box((left + end + 0.5, levels[2] + 0.055, deep / 2 + 0.27), (0.24, 0.08, 0.02), matt(INK, 0.3), 0.004)
    # An hourglass
    with moved((left + end + 1.25, levels[2], deep / 2)):
        for y in (0, 0.68):
            lathe((0, y, 0), [(0.001, 0), (0.2, 0), (0.21, 0.03), (0.2, 0.07), (0.001, 0.07)], wood(*WALNUT, "Y", gloss=0.2))
        for a in range(3):
            lathe((0.16 * math.sin(a * 2.1 + 0.5), 0.06, 0.16 * math.cos(a * 2.1 + 0.5)), [(0.013, 0), (0.02, 0.2), (0.013, 0.31), (0.02, 0.42), (0.013, 0.63)], GOLD(), sides=12)
        lathe((0, 0.07, 0), [(0.001, 0), (0.12, 0), (0.11, 0.12), (0.012, 0.3), (0.012, 0.31), (0.001, 0.31)], matt("#e8b96a", 0.9))
        lathe((0, 0.07, 0), [(0.125, 0), (0.13, 0.1), (0.1, 0.2), (0.018, 0.305), (0.1, 0.41), (0.13, 0.51), (0.125, 0.61)], material("glass", lambda n: n.set({"Base Color": "#ffffff", "Roughness": 0.02, "Transmission Weight": 1, "IOR": 1.1})))
    for i, color in enumerate((RED, YELLOW, GREEN, BLUE)):
        pawn((left + 0.42 + i * 0.6, levels[3], deep / 2 + 0.05 + 0.08 * (i % 2)), color)
    with moved((left + 3.0, levels[3], deep / 2)):
        lathe((0, 0, 0), [(0.001, 0), (0.24, 0), (0.24, 0.05), (0.06, 0.1), (0.04, 0.2), (0.001, 0.2)], GOLD())
        ball((0, 0.56, 0), 0.36, material("globe", globe), turn=(0, 0, 23))
        cord([(0.41 * math.cos(t), 0.56 + 0.41 * math.sin(t), 0) for t in np.linspace(-1.9, 1.35, 30)], 0.018, GOLD())
    with moved((left + 0.75, levels[4], deep / 2)):
        plant(0.36, 13)


def globe(n):
    land = n("TexNoise", {"Vector": n.at(), "Scale": 3.6, "Detail": 7, "Roughness": 0.55})
    n.set({"Base Color": n.mix(n.ramp(land, 0.52, 0.535), "#2d7fa6", "#d9c07a"), "Roughness": 0.22, "Coat Weight": 0.5})


def die(size, color="#f7efdf", dots=INK):
    body = box((0, 0, 0), (size, size, size), matt(color, 0.22), size * 0.16)
    pips = {(0, 0, 1): [(-1, -1), (1, 1), (0, 0), (-1, 1), (1, -1)], (0, 1, 0): [(-1, -1), (1, 1)], (1, 0, 0): [(0, 0), (-1, -1), (1, 1)], (-1, 0, 0): [(-1, 0), (1, 0), (-1, -1), (1, -1), (-1, 1), (1, 1)]}
    for face, spots in pips.items():
        f = np.array(face, float)
        a = np.array([1, 0, 0]) if face[0] == 0 else np.array([0, 0, 1])
        b = np.cross(f, a)
        for u, v in spots:
            at = f * size * 0.497 + (a * u + b * v) * size * 0.25 + [0, size / 2, 0]
            ball(tuple(at), size * 0.085, matt(dots, 0.15), tuple(1 - 0.85 * abs(f)))
    return body


def pawn(at, color):
    lathe(at, [(0.001, 0), (0.25, 0), (0.265, 0.03), (0.265, 0.08), (0.24, 0.11), (0.2, 0.13), (0.13, 0.27), (0.085, 0.44), (0.085, 0.5), (0.14, 0.525), (0.14, 0.555), (0.09, 0.575), (0.001, 0.58)], matt(color, 0.16))
    ball((at[0], at[1] + 0.7, at[2]), 0.165, matt(color, 0.16))


def leaf(n):
    """Two greens, a pale rib down the middle and veins running off it."""
    split = n("SeparateXYZ", {0: n("TexCoord", out="UV")}, "X"), n("SeparateXYZ", {0: n("TexCoord", out="UV")}, "Y")
    off = n.math("ABSOLUTE", split[0])
    veins = n.math("SINE", n.math("MULTIPLY", n.math("SUBTRACT", split[1], n.math("MULTIPLY", off, 0.16)), 88))
    each = n("ObjectInfo", out="Random")
    color = n.mix(each, "#1d6b38", "#3f9a4c")
    color = n.mix(n.ramp(veins, 0.82, 1, 0, 0.5), color, "#8cc97a")
    color = n.mix(n.ramp(off, 0.0, 0.09, 0.85, 0), color, "#b5dd98")
    n.set({"Base Color": color, "Roughness": 0.32, "Coat Weight": 0.25, "Subsurface Weight": 0.1, "Subsurface Radius": (0.2, 0.5, 0.1), "Subsurface Scale": 0.03, "Normal": n.bump(veins, 0.006)})


def plant(size, leaves=22, tall=1.0):
    """A rubber plant in a glazed pot."""
    pot = [(0.001, 0), (0.5, 0), (0.54, 0.04), (0.66, 0.86), (0.72, 0.88), (0.74, 0.93), (0.74, 1.03), (0.7, 1.06), (0.62, 1.04), (0.6, 0.92), (0.001, 0.9)]
    def glaze(n):
        speck = n("TexNoise", {"Vector": n.at(), "Scale": 30 / size, "Detail": 2})
        n.set({"Base Color": n.mix(n.ramp(speck, 0.66, 0.7), "#e9dfcb", "#7b6047"), "Roughness": 0.25, "Coat Weight": 0.4})
    lathe((0, 0, 0), [(r * size, y * size) for r, y in pot], material(f"pot {size}", glaze))
    earth = material("earth", lambda n: n.set({"Base Color": n.mix(n("TexNoise", {"Vector": n.at(), "Scale": 30, "Detail": 6}), "#1c100a", "#4c3222"), "Roughness": 1, "Normal": n.bump(n("TexNoise", {"Vector": n.at(), "Scale": 22, "Detail": 6}), 0.06)}))
    lathe((0, 0, 0), [(0.62 * size, 0.93 * size), (0.3 * size, 0.99 * size), (0.001, 1.0 * size)], earth)
    for i in range(leaves):
        share = i / (leaves - 1)
        turn, lean = i * 137.5, 12 + 62 * share
        long, wide = size * random.uniform(1.15, 1.6), size * random.uniform(0.27, 0.34)
        stem = size * (1.9 * tall * (1 - share) + 0.25)
        steps, across = np.linspace(0, 1, 17), np.linspace(-1, 1, 9)
        vertices, uv = [], []
        for t in steps:
            w = wide * math.sin(math.pi * min(t * 0.93 + 0.05, 1)) ** 0.75 * (1.1 - 0.35 * t)
            for s in across:
                ripple = 0.035 * size * math.sin(t * 19 + i) * abs(s) ** 2
                vertices.append((s * w, long * t * (1 - 0.12 * t), 0.42 * long * t ** 2.1 - w * 0.35 * (1 - abs(s)) + ripple))
                uv.append((s, t))
        faces = [(r * 9 + c, r * 9 + c + 1, r * 9 + c + 10, r * 9 + c + 9) for r in range(16) for c in range(8)]
        a, l = math.radians(turn), math.radians(lean)
        foot = (0.12 * size * math.sin(a), size, 0.12 * size * math.cos(a))
        top = (foot[0] + stem * math.sin(l) * math.sin(a) * 0.5, foot[1] + stem * math.cos(l * 0.6), foot[2] + stem * math.sin(l) * math.cos(a) * 0.5)
        bend = tuple((p + q) / 2 + d for p, q, d in zip(foot, top, (0, 0.12 * stem, 0)))
        cord([bezier((foot, bend, bend, top), t) for t in np.linspace(0, 1, 9)], 0.022 * size, matt("#4d7f3c", 0.5))
        solid(vertices, faces, top, material("leaf", leaf), (lean, turn, 0), uv=uv)


def arcade():
    width, black = 2.05, matt("#15131c", 0.45)
    outline = [(-1.2, 0), (0.86, 0), (0.86, 2.3), (1.16, 2.62), (1.16, 2.92), (0.42, 3.14), (-0.16, 4.62), (0.34, 4.86), (0.4, 5.6), (0.3, 5.78), (-1.2, 5.78)]
    for side in (-1, 1):
        slab((side * width / 2, 0, 0), outline, 0.09, black, 0.012)
        # Its artwork, and the bright strip around the edge of the board
        z0, z1 = -1.17, 1.13
        points = [(side * (width / 2 + 0.047), y, z) for z, y in outline]
        uv = [((z - z0) / (z1 - z0) * -side + (side > 0), y / 5.78) for z, y in outline]
        solid(points, [tuple(range(len(points)))], (0, 0, 0), picture(SIGNS, "side"), smooth=False, uv=uv)
        rounded = []
        for k, p in enumerate(outline):
            a, b = np.array(outline[k - 1]), np.array(outline[(k + 1) % len(outline)])
            p = np.array(p)
            start, end = p + (a - p) / np.linalg.norm(a - p) * 0.05, p + (b - p) / np.linalg.norm(b - p) * 0.05
            rounded += [(side * width / 2, *((1 - t) ** 2 * start + 2 * t * (1 - t) * p + t * t * end)[::-1]) for t in (0, 0.33, 0.66, 1)]
        cord(rounded, 0.052, matt(YELLOW, 0.3), closed=True)
    inner = width - 0.08
    box((0, 0.12, -0.2), (inner, 2.3, 1.96), black, 0.01)
    box((0, 0, -0.2), (inner, 0.12, 1.8), matt("#000000"), 0)
    box((0, 2.3, -0.75), (inner, 3.4, 0.8), black, 0)
    # The control panel with its stick and buttons
    tilt = math.degrees(math.atan2(0.22, 0.74))
    slab((0, 0, 0), [(0.8, 2.3), (1.1, 2.62), (1.1, 2.86), (0.4, 3.07), (-0.1, 3.07), (-0.1, 2.3)], inner, black, 0.02)
    sheet((0, 2.873, 1.09), inner - 0.03, 0.71, picture(SIGNS, "panel"), (-90 + tilt, 0, 0))
    on = lambda x, up: (x, 2.88 + up * math.sin(math.radians(tilt)), 1.09 - up * math.cos(math.radians(tilt)))
    lathe(on(-0.6, 0.32), [(0.13, 0), (0.13, 0.015), (0.06, 0.03), (0.022, 0.05), (0.02, 0.3), (0.001, 0.3)], STEEL(), (tilt, 0, 0))
    ball((-0.6, 3.3, 0.86), 0.092, matt(RED, 0.12))
    for i, color in enumerate((YELLOW, GREEN, BLUE, RED, "#ffffff", YELLOW)):
        place_ = on(-0.05 + (i % 3) * 0.33 + (i > 2) * 0.05, 0.24 + (i > 2) * 0.24)
        lathe(place_, [(0.098, 0), (0.098, 0.03), (0.08, 0.036), (0.078, 0.028), (0.001, 0.028)], black, (tilt, 0, 0), 32)
        lathe(place_, [(0.074, 0.02), (0.072, 0.06), (0.06, 0.07), (0.001, 0.064)], matt(color, 0.12), (tilt, 0, 0), 32)
    # The screen behind smoked glass, in its frame
    lean = -math.degrees(math.atan2(0.58, 1.48))
    slab((0, 0, 0), [(0.33, 3.1), (-0.24, 4.6), (-0.4, 4.6), (0.1, 3.1)], inner, matt("#0a0910", 0.5), 0.01)
    with moved((0, 3.12, 0.345)):
        sheet((0, 0.12, -0.03), 1.6, 1.24, picture(SIGNS, "screen", 1.25), (lean, 0, 0))
        for side in (-1, 1):
            box((side * 0.87, 0.04, -0.01), (0.14, 1.42, 0.07), matt("#1d1b27", 0.35), 0.03, (lean, 0, 0))
        box((0, 0.02, 0.0), (1.8, 0.1, 0.07), matt("#1d1b27", 0.35), 0.03, (lean, 0, 0))
        box((0, 1.36, -0.53), (1.8, 0.1, 0.07), matt("#1d1b27", 0.35), 0.03, (lean, 0, 0))
    # Loudspeaker holes under the lit name of the game
    slab((0, 0, 0), [(-0.2, 4.6), (0.27, 4.83), (0.27, 4.9), (-0.3, 4.9)], inner, black, 0)
    holes = [((x * 0.075, 4.655 + r * 0.045, -0.085 + r * 0.092), (1, 0, 0), (0, -0.45, 0.9)) for x in (*range(-10, -3), *range(4, 11)) for r in range(4)]
    many(holes, (0.022, 0.012, 0.022), matt("#000000", 0.9))
    slab((0, 0, 0), [(0.24, 4.9), (0.3, 5.56), (0.2, 5.72), (-1.1, 5.72), (-1.1, 4.9)], inner, black, 0.02)
    sheet((0, 4.93, 0.268), inner - 0.1, 0.6, picture(SIGNS, "marquee", 1.7), (5, 0, 0))
    for y, z in ((4.905, 0.27), (5.545, 0.325)):
        box((0, y, z), (inner - 0.04, 0.035, 0.05), STEEL(), 0.008)
    # Where the coins go
    with moved((0, 0, 0.785)):
        box((0, 0.55, 0), (1.06, 1.3, 0.03), STEEL(), 0.012)
        box((0, 0.6, 0.012), (0.96, 1.2, 0.03), matt("#24222e", 0.4), 0.012)
        for side in (-1, 1):
            box((side * 0.22, 1.2, 0.03), (0.3, 0.44, 0.03), matt("#33303f", 0.35), 0.02)
            box((side * 0.22, 1.36, 0.045), (0.12, 0.17, 0.025), glow("#ff5a3c", 2.2), 0.012)
            box((side * 0.22, 1.4, 0.06), (0.016, 0.1, 0.014), matt("#000000"), 0)
            box((side * 0.22, 0.74, 0.03), (0.28, 0.26, 0.03), matt("#0c0b11", 0.5), 0.02)
        lathe((0.4, 1.14, 0.04), [(0.001, 0), (0.035, 0), (0.035, 0.02), (0.001, 0.02)], STEEL(), (90, 0, 0), 24)
        bolts = [((x, y, 0.018), (1, 0, 0), (0, 0, 1)) for x in (-0.505, 0.505) for y in (0.6, 0.9, 1.2, 1.5, 1.8)]
        many(bolts, (0.016, 0.01, 0.016), STEEL())


def lamp(height=5.2):
    lathe((0, 0, 0), [(0.001, 0), (0.5, 0), (0.52, 0.03), (0.5, 0.07), (0.16, 0.1), (0.06, 0.16), (0.04, 0.3), (0.034, height - 1.4), (0.05, height - 1.35), (0.034, height - 1.3), (0.02, height), (0.001, height)], GOLD())
    def paper(n):
        weave = n("TexNoise", {"Vector": n.at((70, 6, 70)), "Scale": 1.4, "Detail": 2})
        up = n("SeparateXYZ", {0: n("TexCoord", out="Object")}, "Y")
        warm = n.mix(n.ramp(up, 0, 1.15), "#ffdca6", "#f0a65c")
        n.set({"Base Color": n.mix(0.5, warm, "#ffffff"), "Roughness": 0.9, "Emission Color": n.mix(n.ramp(weave, 0.3, 0.7, 0.0, 0.3), warm, "#a35f28"),
               "Emission Strength": n.ramp(n.math("ABSOLUTE", n.math("SUBTRACT", up, 0.45)), 0, 0.75, 1.35, 0.5)})
    lathe((0, height - 1.25, 0), [(0.82, 0), (0.5, 1.15), (0.485, 1.15), (0.8, 0)], material("shade", paper), sides=480, pleats=60, deep=0.011)
    for r, y in ((0.825, 0), (0.505, 1.13)):
        cord([(r * math.cos(a), height - 1.25 + y, r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 90, endpoint=False)], 0.022, matt("#c08a4d", 0.7), closed=True)
    ball((0, height - 0.7, 0), 0.17, glow("#ffe2b8", 30))
    chain = [(0.13, height - 1.35 - 0.045 * k, 0.05) for k in range(12)]
    many([(p, (0, 1, 0), (0, 0, 1)) for p in chain], (0.014, 0.014, 0.014), GOLD())


def tufted(width, height, paint, rows=3, puff=0.13):
    """Buttoned upholstery: soft diamonds with a button at every crossing. It faces +z, its foot is y = 0."""
    nx, ny = 150, 70
    high = height / rows
    wide = width / round(width / (high * 1.25))
    x, y = np.meshgrid(np.linspace(-width / 2, width / 2, nx), np.linspace(0, height, ny))
    a, b = x / wide + y / high, x / wide - y / high
    swell = np.abs(np.sin(np.pi * a / 1.0) * np.sin(np.pi * b / 1.0)) ** 0.42
    border = np.clip(np.minimum(width / 2 - np.abs(x), np.minimum(y, height - y)) / 0.14, 0, 1) ** 0.5
    z = puff * swell * border
    solid(np.stack([x, y, z], -1).reshape(-1, 3), [(r * nx + c, r * nx + c + 1, (r + 1) * nx + c + 1, (r + 1) * nx + c) for r in range(ny - 1) for c in range(nx - 1)], (0, 0, 0), paint)
    buttons = [(i * wide / 2, j * high / 2) for i in range(-40, 41) for j in range(1, 2 * rows) if (i + j) % 2 == 0 and abs(i * wide / 2) < width / 2 - 0.08]
    many([((u, v, 0.012), (1, 0, 0), (0, 0, 1)) for u, v in buttons], (0.034, 0.022, 0.034), paint)


def sofa(width=4.6):
    """A Chesterfield: buttoned back, rolled arms, loose seat cushions."""
    hide = leather("#7a2f1c", 17, 0.34)
    nail, foot = GOLD(), wood(*WALNUT, "Y", gloss=0.2)
    box((0, 0.35, 1.2), (width, 0.75, 2.1), hide, 0.1)
    box((0, 0.4, 0.28), (width, 1.95, 0.4), hide, 0.16)
    with moved((0, 1.05, 0.52)):
        tufted(width - 0.7, 1.35, hide)
    roll = lathe((0, 2.35, 0.36), [(0.001, -width / 2 - 0.1), (0.2, -width / 2 - 0.08), (0.27, -width / 2), (0.27, width / 2), (0.2, width / 2 + 0.08), (0.001, width / 2 + 0.1)], hide, (0, 0, 90))
    for side in (-1, 1):
        x = side * (width / 2 + 0.02)
        box((x, 0.35, 1.25), (0.42, 1.35, 2.1), hide, 0.12)
        lathe((x, 1.72, 0.2), [(0.001, 0), (0.27, 0), (0.29, 0.05), (0.29, 2.05), (0.27, 2.12), (0.2, 2.14), (0.001, 2.13)], hide, (90, 0, 0))
        many([((x + 0.25 * math.cos(t), 1.72 + 0.25 * math.sin(t), 2.33), (1, 0, 0), (0, 0, 1)) for t in np.linspace(-0.5, math.pi + 0.5, 15)], (0.024, 0.016, 0.024), nail)
        many([((x + s * 0.19, y, 2.31), (1, 0, 0), (0, 0, 1)) for s in (-1, 1) for y in np.arange(0.5, 1.55, 0.095)], (0.024, 0.016, 0.024), nail)
        for z in (0.35, 2.1):
            lathe((x * 0.95, 0, z), [(0.001, 0), (0.07, 0), (0.12, 0.08), (0.13, 0.2), (0.08, 0.3), (0.13, 0.36), (0.001, 0.36)], foot, sides=24)
    many([((x, 0.42, 2.255), (1, 0, 0), (0, 0, 1)) for x in np.arange(-width / 2 + 0.3, width / 2 - 0.25, 0.095)], (0.024, 0.016, 0.024), nail)
    count = 2
    for i in range(count):
        w = (width - 0.5) / count
        x = (i - (count - 1) / 2) * w
        box((x, 1.06, 1.38), (w - 0.02, 0.36, 1.78), hide, 0.14)
        for y in (1.13, 1.35):
            cord([(x - w / 2 + 0.12, y, 2.275), (x + w / 2 - 0.12, y, 2.275)], 0.016, hide)
    for x, color, other, lean in ((-1.35, YELLOW, "#fff3c4", 12), (1.3, BLUE, "#9cc4ff", -10)):
        cushion((x, 1.42, 1.0), 1.02, cloth(color, 46, other), (-20, lean, lean * 0.7))


def cushion(at, size, paint, turn):
    n = 41
    u, v = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n))
    pinch = 1 - 0.1 * (1 - np.abs(v) ** 2) * np.abs(u) ** 3
    pull = 1 - 0.1 * (1 - np.abs(u) ** 2) * np.abs(v) ** 3
    thick = 0.27 * size * ((1 - u ** 4) * (1 - v ** 4)) ** 0.5
    front = np.stack([u * size / 2 * pinch, (v * pull + 1) * size / 2, thick], -1).reshape(-1, 3)
    back = front * [1, 1, -1]
    faces = [(r * n + c, r * n + c + 1, (r + 1) * n + c + 1, (r + 1) * n + c) for r in range(n - 1) for c in range(n - 1)]
    thing = solid(np.concatenate([front, back]), faces + [tuple(i + n * n for i in f[::-1]) for f in faces], at, paint, turn)
    rim = [front[k] for k in (*range(n), *range(2 * n - 1, n * n, n), *range(n * n - 2, n * n - n - 1, -1), *range(n * n - 2 * n, 0, -n))]
    welt = cord([tuple(p) for p in rim], 0.021, matt("#fff8e6", 0.8), closed=True)
    welt.matrix_world = thing.matrix_world.copy()


def fairy_lights(side, start, high, bows=7):
    """Bulbs in the four colours, hanging in bows on one side of the sign."""
    bow, sag, z = 2.7, 0.42, WALL + 0.24
    steps = 28
    cable = [(side * (start + (n + t) * bow), high - sag * 4 * t * (1 - t), z) for n in range(bows) for t in np.linspace(0, 1, steps, endpoint=False)]
    for twist in (0, math.pi):
        cord([(x, y + 0.012 * math.sin(k * 1.9 + twist), z + 0.012 * math.cos(k * 1.9 + twist)) for k, (x, y, z) in enumerate(cable)], 0.012, matt("#1d3324", 0.5))
    for i, (x, y, z) in enumerate(cable[2::4]):
        color, sway = COLORS[i % 4], random.uniform(-9, 9)
        with moved((x, y, z)):
            lathe((0, 0, 0), [(0.001, -0.14), (0.042, -0.14), (0.046, -0.12), (0.046, -0.03), (0.03, 0.01), (0.001, 0.015)], matt("#1d3324", 0.45), (0, 0, sway), 20)
            lathe((0, 0, 0), [(0.001, -0.36), (0.02, -0.352), (0.05, -0.31), (0.068, -0.26), (0.066, -0.21), (0.045, -0.15), (0.035, -0.13)],
                  material(f"bulb {color}", lambda n: n.set({"Base Color": color, "Roughness": 0.08, "Coat Weight": 1, "Emission Color": color, "Emission Strength": n.ramp(n("LayerWeight", {"Blend": 0.35}, "Facing"), 0, 0.8, 5, 0.9)})), (0, 0, sway), 24)
    for n in range(bows + 1):
        lathe((side * (start + n * bow), high, WALL), [(0.001, 0), (0.03, 0), (0.03, 0.2), (0.045, 0.21), (0.045, 0.25), (0.001, 0.25)], GOLD(), (90, 0, 0), 16)


shell()
rug()
table(rx, rz, FLOOR)
at = lambda x, z, turn=0: moved((x, FLOOR, WALL + z), turn)
sign(1.9, 1.7)
for x, name in ((-3.95, "red"), (-2.4, "yellow"), (2.4, "green"), (3.95, "blue")):
    poster(x, 0.95, name, 1.0)
fairy_lights(1, 0.95, 3.3, 3), fairy_lights(-1, 0.95, 3.3, 2)
with at(-8.3, 0.12):
    shelf()
with at(-5.5, 0.95):
    plant(0.95, 24, 1.15)
for x, turn in ((6.4, -9), (8.9, -13)):
    with at(x, 1.35, turn):
        arcade()
with facing(-90):
    # Your right: somewhere to sit when you are out of the game
    with at(1.2, 0.2):
        sofa(5.2)
    with at(-2.7, 0.9):
        lamp()
    for x, name in ((0.15, "yellow"), (2.25, "blue")):
        poster(x, 1.35, name, 1.15)
    with at(5.6, 1.0):
        plant(1.0, 24, 1.2)
with facing(90):
    window(0.6)
    with at(0.6, 0.1):
        sideboard()
    dartboard(-4.2, 2.3)
with facing(180):
    door(-6.2), poster(-2.6, 1.0, "green", 1.15), poster(2.4, 1.0, "red", 1.15)
    with at(7.2, 0.12):
        shelf()

# Two lamps over the table, and a softer light on every wall
for x in (-rx / 2, rx / 2):
    light((x, 6.0, 0.4), (x, 0, -0.3), 2.6, 205, (1, 0.93, 0.82))
    light((x, 5.5, -0.4), (x, 0, -0.2), 0.9, 75, (1, 0.9, 0.74), 70)
for x, power, color in ((0, 230, (1, 0.93, 0.86)), (-7.5, 230, (1, 0.9, 0.78)), (7.5, 230, (1, 0.93, 0.86))):
    light((x, 5.9, WALL + 4.4), (x, 0.6, WALL), 4, power, color)
for side in (-1, 1):
    light((side * (SIDE - 4.4), 5.9, 1.6), (side * SIDE, 0.2, 1.6), 4.5, 290, (1, 0.91, 0.8))
light((0, 5.9, FRONT - 4), (0, 0.4, FRONT), 5, 260, (1, 0.92, 0.84))
world = scene.world = bpy.data.worlds.new("world")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (1, 0.96, 0.91, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.26

# The eye sees everything around it: every degree of the picture is as wide and as high as another
picture_, eye = view["picture"], view["eye"]
lens = bpy.data.cameras.new("camera")
lens.clip_start = 0.05
if LOOK:
    turn, tilt, lens.angle = (math.radians(n) for n in LOOK)
else:
    turn = tilt = 0
    lens.type, lens.panorama_type = "PANO", "EQUIRECTANGULAR"
    lens.longitude_min, lens.longitude_max = math.radians(-picture_["side"]), math.radians(picture_["side"])
    lens.latitude_min, lens.latitude_max = math.radians(-picture_["down"]), math.radians(picture_["up"])
camera = scene.camera = bpy.data.objects.new("camera", lens)
scene.collection.objects.link(camera)
camera.matrix_world = TO_BLENDER @ Matrix.Translation((0, eye["y"], eye["z"])) @ Matrix.Rotation(-turn, 4, "Y") @ Matrix.Rotation(tilt, 4, "X")

r = scene.render
r.engine = "CYCLES"
cycles = bpy.context.preferences.addons["cycles"].preferences
cycles.compute_device_type = "METAL"
cycles.get_devices()
for device in cycles.devices:
    device.use = device.type == "METAL"
scene.cycles.device, scene.cycles.samples, scene.cycles.use_denoising = "GPU", SAMPLES, True
scene.cycles.sample_clamp_indirect = 4
r.resolution_x, r.resolution_y = (round(LOOK[2] * PIXELS), round(LOOK[2] * PIXELS * 0.62)) if LOOK else (round(2 * picture_["side"] * PIXELS), round((picture_["up"] + picture_["down"]) * PIXELS))
r.use_persistent_data = True
scene.view_settings.view_transform = "Standard"
r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGB"
r.filepath = OUT + ".png"


def shoot(tone):
    for paint, share in walls:
        paint.outputs[0].default_value = (tone * share,) * 3 + (1,)
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(r.filepath)
    pixels = np.empty(r.resolution_x * r.resolution_y * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    os.remove(r.filepath)
    return pixels.reshape(r.resolution_y, r.resolution_x, 4)[..., :3]


if LOOK:
    for paint, share in walls:
        paint.outputs[0].default_value = tuple(c * share for c in linear("#0a62c9")[:3]) + (1,)
    r.filepath = OUT
    bpy.ops.render.render(write_still=True)
    print("saved", OUT)
    sys.exit()
white, black = shoot(0.85), shoot(0.0)
through = np.clip((white - black).mean(-1), 0, 1)


def calm(alpha):
    """Averages neighbours that are nearly the same: the edges stay sharp, and the file is a third of the size without the grain."""
    for _ in range(2):
        total, weight = alpha.copy(), np.ones_like(alpha)
        for dy in range(-2, 3):
            for dx in range(-2, 3):
                if dx or dy:
                    other = np.roll(alpha, (dy, dx), (0, 1))
                    near = np.abs(other - alpha) < 0.03
                    total, weight = total + other * near, weight + near
        alpha = total / weight
    return np.round(alpha * 128) / 128


alpha = calm(1 - through)
alpha[alpha > 0.94] = 1
through = 1 - alpha
color = np.clip(np.where(alpha[..., None] > 0.01, np.where(through[..., None] > 0, black, white) / np.maximum(alpha, 0.01)[..., None], 0), 0, 1)
image = bpy.data.images.new("room", r.resolution_x, r.resolution_y, alpha=True)
image.alpha_mode = "STRAIGHT"
image.pixels.foreach_set(np.concatenate([color, alpha[..., None]], -1).astype(np.float32).ravel())
image.file_format, image.filepath_raw = "WEBP", OUT
image.save(quality=75)
print("saved", OUT, os.path.getsize(OUT) // 1024, "KB")
