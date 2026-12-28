"""The players as toy dolls, for the start screens and the lobby. Their looks come from src/client/avatar/looks.json,
which also builds the simpler dolls at the 3D table.

    blender -b --factory-startup --python dolls.py -- <picture> <folder from cards.mjs> <out.webp> [samples] [scale]

Pictures: people and bots (one row with all of them), room, join, bot and help (one group each).
Everything is in the coordinates of the 3D table: x right, y up, z towards the viewer."""
import json, math, os, sys
import bpy, bmesh, numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
LOOKS = json.load(open(os.path.join(HERE, "../src/client/avatar/looks.json")))
picture, CARDS, OUT, *rest = sys.argv[sys.argv.index("--") + 1:]
SAMPLES = int(rest[0]) if rest else 160
SCALE = float(rest[1]) if len(rest) > 1 else 1

TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
HEAD, HEAD_Y = 0.4, 1.05
INK = "#17151f"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# Materials

def linear(color):
    parts = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in parts) + (1,)


materials = {}


def material(name, make):
    if name not in materials:
        m = materials[name] = bpy.data.materials.new(name)
        m.use_nodes = True
        make(m.node_tree, m.node_tree.nodes["Principled BSDF"])
    return materials[name]


def vinyl(color, roughness=0.42):
    def make(_, p):
        p.inputs["Base Color"].default_value = linear(color)
        p.inputs["Roughness"].default_value = roughness
        p.inputs["Coat Weight"].default_value = 0.12
        p.inputs["Coat Roughness"].default_value = 0.25
    return material(f"vinyl {color} {roughness}", make)


def skin(color, cheeks=False):
    def make(tree, p):
        p.inputs["Base Color"].default_value = linear(color)
        p.inputs["Roughness"].default_value = 0.48
        p.inputs["Subsurface Weight"].default_value = 0.25
        p.inputs["Subsurface Radius"].default_value = (1, 0.4, 0.25)
        p.inputs["Subsurface Scale"].default_value = 0.05
        if not cheeks:
            return
        nodes, links = tree.nodes, tree.links
        at = nodes.new("ShaderNodeTexCoord").outputs["Object"]
        mirror = nodes.new("ShaderNodeVectorMath"); mirror.operation = "ABSOLUTE"
        links.new(at, mirror.inputs[0])
        near = nodes.new("ShaderNodeVectorMath"); near.operation = "DISTANCE"
        links.new(mirror.outputs[0], near.inputs[0])
        near.inputs[1].default_value = (0.6, 0.2, 0.77)
        blush = nodes.new("ShaderNodeMapRange"); blush.interpolation_type = "SMOOTHERSTEP"
        links.new(near.outputs["Value"], blush.inputs[0])
        blush.inputs[1].default_value, blush.inputs[2].default_value = 0.08, 0.3
        blush.inputs[3].default_value, blush.inputs[4].default_value = 0.55, 0
        # The mirrored distance also finds the forehead, so only the lower half blushes
        apart = nodes.new("ShaderNodeSeparateXYZ"); links.new(at, apart.inputs[0])
        low = nodes.new("ShaderNodeMath"); low.operation = "LESS_THAN"; low.inputs[1].default_value = 0
        links.new(apart.outputs["Y"], low.inputs[0])
        both = nodes.new("ShaderNodeMath"); both.operation = "MULTIPLY"
        links.new(blush.outputs[0], both.inputs[0]); links.new(low.outputs[0], both.inputs[1])
        mix = nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
        links.new(both.outputs[0], mix.inputs[0])
        mix.inputs[6].default_value, mix.inputs[7].default_value = linear(color), linear("#e8604f")
        links.new(mix.outputs[2], p.inputs["Base Color"])
    return material(f"skin {color} {cheeks}", make)


def glow(color, strength=1.6):
    def make(_, p):
        p.inputs["Base Color"].default_value = linear(color)
        p.inputs["Emission Color"].default_value = linear(color)
        p.inputs["Emission Strength"].default_value = strength
    return material(f"glow {color}", make)


def printed(name):
    def make(tree, p):
        image = tree.nodes.new("ShaderNodeTexImage")
        image.image = bpy.data.images.load(os.path.join(CARDS, f"{name}.png"))
        tree.links.new(image.outputs["Color"], p.inputs["Base Color"])
        p.inputs["Roughness"].default_value = 0.4
        p.inputs["Coat Weight"].default_value = 0.2
    return material(f"card {name}", make)


# Shapes, in the same coordinates as the table

def add(name, vertices, faces, where, paint, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in vertices], [], faces)
    mesh.materials.append(paint)
    if smooth:
        mesh.shade_smooth()
    thing = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(thing)
    thing.matrix_world = TO_BLENDER @ where
    return thing


def lathe(profile, sides=64, arc=1.0):
    """Turns (distance from the y axis, y) points into a round shape."""
    steps = sides if arc == 1 else sides + 1
    vertices = [(r * math.sin(a), y, r * math.cos(a)) for r, y in profile
                for a in (2 * math.pi * arc * i / sides for i in range(steps))]
    faces = [(row * steps + i, row * steps + (i + 1) % steps, (row + 1) * steps + (i + 1) % steps, (row + 1) * steps + i)
             for row in range(len(profile) - 1) for i in range(sides)]
    return vertices, faces


BALL = lathe([(math.sin(a), -math.cos(a)) for a in np.linspace(0, math.pi, 33)])


def tube(size, top):
    """A cylinder of height 1 and radius 1 whose edges are round after it gets its size."""
    round_x, round_y = 0.02 / min(size[0], size[2]), min(0.02 / size[1], 0.45)
    corner = lambda x, y, start: [(max(x - round_x + round_x * math.cos(a), 0), y + round_y * math.sin(a))
                                  for a in np.linspace(start, start + math.pi / 2, 7)]
    return lathe([(0, -0.5), *corner(1, -0.5 + round_y, -math.pi / 2), *corner(max(top, round_x), 0.5 - round_y, 0), (0, 0.5)])


def ring(thin, half):
    rows, columns = 24, 96
    turns = np.linspace(0, math.pi * (1 if half else 2), columns + 1)
    vertices = [((1 + thin * math.cos(b)) * math.cos(a), thin * math.sin(b), -(1 + thin * math.cos(b)) * math.sin(a))
                for a in turns for b in np.linspace(0, 2 * math.pi, rows, endpoint=False)]
    return vertices, [(c * rows + r, c * rows + (r + 1) % rows, (c + 1) * rows + (r + 1) % rows, (c + 1) * rows + r)
                      for c in range(columns) for r in range(rows)]


def box(size, radius):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges, offset=min(radius, min(size) / 2 - 1e-4), segments=10, profile=0.5, affect="EDGES")
    bm.verts.index_update()
    shape = [tuple(v.co) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return shape


def part(where, shape, color, at, size, turn=(0, 0, 0), top=1, thin=0.3, half=False, round=0.1, paint=None):
    """One entry of looks.json, drawn like partGeometry in models.tsx."""
    x, y, z = (Matrix.Rotation(a, 4, axis) for a, axis in zip(turn, "XYZ"))
    local = where @ Matrix.Translation(at) @ z @ y @ x
    if shape != "box":
        local = local @ Matrix.Diagonal((*size, 1))
    shapes = {"ball": lambda: BALL, "tube": lambda: tube(size, top), "ring": lambda: ring(thin, half), "box": lambda: box(size, round)}
    return add(shape, *shapes[shape](), local, paint or vinyl(color))


def cord(where, points, radius, paint, ends=True):
    """A soft round line through the points."""
    curve = bpy.data.curves.new("cord", "CURVE")
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution, curve.resolution_u = "3D", radius, 8, 24
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for knot, point in zip(spline.bezier_points, points):
        knot.co = point
        knot.handle_left_type = knot.handle_right_type = "AUTO"
    curve.materials.append(paint)
    thing = bpy.data.objects.new("cord", curve)
    scene.collection.objects.link(thing)
    thing.matrix_world = TO_BLENDER @ where
    if ends:
        for point in (points[0], points[-1]):
            part(where, "ball", None, point, (radius,) * 3, paint=paint)


def on_face(x, y, lift=0.0):
    """A point on the front of the head."""
    return x, y, math.sqrt(HEAD ** 2 - x ** 2 - (y - HEAD_Y) ** 2) + lift


def card_outline(width):
    height, r = width * 1.4, width * 0.13
    corners = [(sx * (width / 2 - r), sy * (height / 2 - r), start) for sx, sy, start in
               ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, 3 * math.pi / 2))]
    return [(x + r * math.cos(a), y + r * math.sin(a), 0) for x, y, start in corners for a in np.linspace(start, start + math.pi / 2, 10)]


def card(where, name, width):
    outline = card_outline(width)
    thing = add("card", outline, [tuple(range(len(outline)))], where, printed(name), smooth=False)
    uv = thing.data.uv_layers.new()
    for loop in thing.data.loops:
        x, y, _ = outline[loop.vertex_index]
        uv.data[loop.index].uv = x / width + 0.5, y / (width * 1.4) + 0.5
    thing.data.materials.append(vinyl("#ffffff"))
    solid = thing.modifiers.new("thick", "SOLIDIFY")
    solid.thickness, solid.offset, solid.material_offset, solid.material_offset_rim = width * 0.018, -1, 1, 1


class Fan:
    """Cards turned around a point below them, the last one in front. `at` is their place in the doll's coordinates.
    `hands` tells where along the lower edge the left (-1) and right (1) hand hold them. `shown` cards face the viewer,
    so of the hand only the thumb is in front; otherwise the thumb is behind and the fingers are in front."""
    def __init__(self, at, names, width, hands, spread=13, gap=0.2, shown=False):
        self.at, self.names, self.width, self.hands, self.shown = at, names, width, hands, shown
        pivot = width * gap / math.radians(spread)
        self.places = [Matrix.Translation((0, -pivot, i * width * 0.035)) @ Matrix.Rotation(math.radians((len(names) - 1) / 2 - i) * spread, 4, "Z")
                       @ Matrix.Translation((0, pivot + width * 0.6, 0)) for i in range(len(names))]
        self.front, self.back = (len(names) - 1) * width * 0.035, -width * 0.018

    def draw(self, where):
        for place, name in zip(self.places, self.names):
            card(where @ self.at @ place, name, self.width)

    def edge(self, x, reach):
        """The lowest point of the cards within `reach` of x."""
        lowest = []
        for place in self.places:
            points = [place @ Vector(p) for p in card_outline(self.width)]
            for a, b in zip(points, points[1:] + points[:1]):
                lowest += [a.y + (b.y - a.y) * t for t in np.linspace(0, 1, 40) if abs(a.x + (b.x - a.x) * t - x) <= reach]
        return min(lowest)


PALM = (0.118, 0.112, 0.1)


def grip(where, fan, side, x, paint):
    """A hand under and behind the cards, whose fingers or thumb curl around the lower edge to the front.
    Returns the middle of the palm in the doll's coordinates, for the arm."""
    here = where @ fan.at
    palm = Vector((x, fan.edge(x, 0.1) - 0.035, fan.back - PALM[2] - 0.012))
    part(here, "ball", None, palm, PALM, paint=paint)
    thumb = [(x - side * 0.02, 0.047, 0.15, -side * 0.05)]
    fingers = [(x + (i - 1.5) * 0.062, 0.034, 0.115 - 0.012 * abs(i - 1.3), 0) for i in range(4)]
    for at, thick, long, lean in thumb if fan.shown else fingers:
        low, front = fan.edge(at, thick + abs(lean)) - thick - 0.006, fan.front + thick + 0.006
        cord(here, [(at, palm.y - 0.02, palm.z + 0.03), (at, low - 0.004, fan.back - 0.01), (at, low, (fan.back + front) / 2),
                    (at + lean * 0.2, low + thick * 0.9, front + 0.012), (at + lean, low + long, front + 0.004)], thick, paint)
    return fan.at @ palm


def check_cards():
    """Nothing may go through a card."""
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    def tree(thing):
        shape = thing.evaluated_get(depsgraph)
        mesh = shape.to_mesh()
        found = BVHTree.FromPolygons([thing.matrix_world @ v.co for v in mesh.vertices], [tuple(f.vertices) for f in mesh.polygons])
        shape.to_mesh_clear()
        return found
    things = [(thing.name, tree(thing)) for thing in scene.objects if thing.type in ("MESH", "CURVE")]
    for i, (name, shape) in enumerate(things):
        for other, more in things[i + 1:]:
            if ("card" in name or "card" in other) and shape.overlap(more):
                raise SystemExit(f"{name} goes through {other}")


# Dolls

def smooth(points, steps=10):
    """Extra points along a curve through all points."""
    p = np.array([points[0], *points, points[-1]], float)
    t = np.linspace(0, 1, steps, endpoint=False)[:, None]
    curve = [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)
             for a, b, c, d in zip(p, p[1:], p[2:], p[3:])]
    return [tuple(map(float, q)) for q in np.concatenate([*curve, p[-1:]])]


BODY = lathe(smooth(LOOKS["body"]))


def in_hands():
    return Fan(Matrix.Translation((0, 0.2, 0.76)) @ Matrix.Rotation(math.radians(-12), 4, "X"), ["back"] * 5, 0.4, {-1: -0.15, 1: 0.15})


def doll(kind, index, at=(0, 0, 0), facing=0, tilt=0, fans=None, free={}, mouth="smile"):
    """`fans`: the cards it holds. `free`: where a hand without cards is, by side (-1 is left, 1 is right)."""
    color = LOOKS["colors"][index]
    where = Matrix.Translation(at) @ Matrix.Rotation(math.radians(facing), 4, "Y")
    add("body", *BODY, where, vinyl(color, 0.55))
    # The head tilts around the neck
    neck = Matrix.Translation((0, 0.7, 0))
    head = where @ neck @ Matrix.Rotation(math.radians(tilt), 4, "Z") @ neck.inverted()
    if kind == "bot":
        for piece in LOOKS["robot"]:
            part(head, **{**piece, "color": color if piece["color"] == "body" else piece["color"]})
        for side in (-1, 1):
            part(head, "ball", None, (side * 0.14, 1.09, 0.352), (0.06, 0.08, 0.02), paint=glow("#6ff2e4"))
        cord(head, [(-0.07, 0.965, 0.352), (0, 0.94, 0.352), (0.07, 0.965, 0.352)], 0.011, glow("#6ff2e4"))
        hand_paint, arm_paint = vinyl("#aab0bf", 0.35), vinyl("#d9dde6", 0.35)
    else:
        person = LOOKS["people"][index]
        hand_paint, arm_paint = skin(person["skin"]), vinyl(color, 0.55)
        part(head, "ball", None, (0, HEAD_Y, 0), (HEAD,) * 3, paint=skin(person["skin"], cheeks=True))
        part(head, "ball", None, on_face(0, 1.0, 0.005), (0.036, 0.029, 0.03), paint=skin(person["skin"]))
        for piece in person["parts"]:
            part(head, **{**piece, "color": color if piece["color"] == "body" else piece["color"]})
        hair = person["parts"][0]["color"] if person["parts"][0]["color"] != "body" else "#3a2a22"
        for side in (-1, 1):
            part(head, "ball", None, (side * 0.14, 1.07, 0.365), (0.055, 0.075, 0.03), paint=vinyl(INK, 0.12))
            part(head, "ball", None, (side * 0.14 + 0.018, 1.1, 0.391), (0.017, 0.019, 0.009), paint=glow("#ffffff", 1))
            cord(head, [on_face(side * x, y, 0.004) for x, y in ((0.09, 1.197), (0.145, 1.208), (0.195, 1.182))], 0.0125, vinyl(hair))
        if mouth == "smile":
            cord(head, [on_face(x, y, 0.002) for x, y in ((-0.07, 0.94), (0, 0.912), (0.07, 0.94))], 0.0105, vinyl("#6b2a20"))
        else:
            laugh(head)
    hands = dict(free)
    for hand in free.values():
        part(where, "ball", None, hand, (0.118, 0.112, 0.11), paint=hand_paint)
    for fan in [in_hands()] if fans is None else fans:
        fan.draw(where)
        for side, x in fan.hands.items():
            hands[side] = grip(where, fan, side, x, hand_paint)
    for side, (x, y, z) in hands.items():
        out = 0.16 if y < 0.5 else 0.3
        elbow = ((side * 0.36 + x) / 2 + side * out, min((0.42 + y) / 2 - 0.13, 0.25), (0.05 + z) / 2 + 0.04)
        cord(where, [(side * 0.3, 0.43, 0.04), elbow, (x, y, z)], 0.09, arm_paint)


def laugh(head):
    """A wide open mouth: a flat top and a round bottom."""
    def flat(size, top, paint, lift):
        w, h = size
        rim = [(w * math.cos(a), top - h * math.sin(a)) for a in np.linspace(0, math.pi, 24)]
        rings = [[(x * k, top - h * 0.35 + (y - top + h * 0.35) * k) for x, y in rim] for k in (0.001, 0.5, 1)]
        vertices = [on_face(x, y, lift) for loop in rings for x, y in loop]
        n = len(rim)
        faces = [(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i) for r in range(2) for i in range(n)]
        add("mouth", vertices, faces, head, paint)
    flat((0.1, 0.105), 0.955, vinyl("#5c1620", 0.6), 0.004)
    flat((0.058, 0.04), 0.89, vinyl("#f0757a", 0.5), 0.008)
    flat((0.075, 0.018), 0.955, vinyl("#ffffff", 0.3), 0.007)


# Studio

def light(at, to, size, power, color):
    data = bpy.data.lights.new("light", "AREA")
    data.size, data.energy, data.color = size, power, color
    thing = bpy.data.objects.new("light", data)
    scene.collection.objects.link(thing)
    a, b = TO_BLENDER @ Vector(at), TO_BLENDER @ Vector(to)
    thing.matrix_world = Matrix.Translation(a) @ (b - a).to_track_quat("-Z", "Y").to_matrix().to_4x4()


def studio():
    light((-5.7, 4.4, 5.2), (0, 0.8, 0), 5.7, 1080, (1, 0.965, 0.92))
    light((10, 2, 4.2), (0, 0.7, 0), 6.5, 260, (0.9, 0.95, 1))
    light((0.6, 4.2, -3.6), (0, 1, 0), 5.2, 910, (1, 1, 1))
    world = scene.world = bpy.data.worlds.new("world")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.4


def shoot(width, bottom, top, pixels, path):
    """Photographs the dolls from `bottom` to `top`; `pixels` is how wide the picture gets."""
    height = top - bottom
    middle = (bottom + top) / 2
    distance = 2.4 * max(width, height)
    data = bpy.data.cameras.new("camera")
    data.sensor_fit, data.sensor_width, data.lens = "HORIZONTAL", 36, 36 * distance / width
    camera = scene.camera = bpy.data.objects.new("camera", data)
    scene.collection.objects.link(camera)
    target = TO_BLENDER @ Vector((0, middle, 0.1))
    at = TO_BLENDER @ Vector((0, middle + distance * 0.13, distance))
    camera.matrix_world = Matrix.Translation(at) @ (target - at).to_track_quat("-Z", "Y").to_matrix().to_4x4()
    r = scene.render
    r.resolution_x, r.resolution_y = round(pixels * SCALE), round(pixels * SCALE * height / width)
    r.filepath = path
    bpy.ops.render.render(write_still=True)


r = scene.render
r.engine = "CYCLES"
cycles = bpy.context.preferences.addons["cycles"].preferences
cycles.compute_device_type = "METAL"
cycles.get_devices()
for device in cycles.devices:
    device.use = device.type == "METAL"
scene.cycles.device, scene.cycles.samples, scene.cycles.use_denoising = "GPU", SAMPLES, True
r.film_transparent = True
r.use_persistent_data = True
scene.view_settings.view_transform = "Standard"
r.image_settings.color_mode = "RGBA"

studio()
if picture in ("people", "bots"):
    cells = []
    r.image_settings.file_format = "PNG"
    for index in range(10):
        before = set(scene.objects)
        doll("bot" if picture == "bots" else "person", index)
        check_cards()
        shoot(1.5, -0.13, 1.82, 420, f"{OUT}.png")
        image = bpy.data.images.load(f"{OUT}.png")
        w, h = image.size
        cell = np.empty(w * h * 4, np.float32)
        image.pixels.foreach_get(cell)
        cells.append(cell.reshape(h, w, 4))
        bpy.data.images.remove(image)
        for thing in set(scene.objects) - before:
            bpy.data.objects.remove(thing)
    os.remove(f"{OUT}.png")
    row = np.concatenate(cells, 1)
    sheet = bpy.data.images.new("row", row.shape[1], row.shape[0], alpha=True)
    sheet.alpha_mode = "STRAIGHT"
    sheet.pixels.foreach_set(row.ravel())
    sheet.file_format, sheet.filepath_raw = "WEBP", OUT
    sheet.save(quality=82)
else:
    r.image_settings.file_format, r.image_settings.quality = "WEBP", 84
    turned = lambda x, y, z, turn=0, lean=-10: (
        Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, "Z") @ Matrix.Rotation(math.radians(lean), 4, "X"))
    if picture == "room":
        width, top = 3.5, 2.02
        doll("person", 1, (-1.16, 0.02, -0.5), 16, 4)
        doll("person", 6, (1.22, 0.02, -0.5), -16, -4)
        doll("person", 2, (0, 0, 0.35), 0, 3, mouth="laugh", fans=[
            Fan(turned(0.72, 1.17, 0.42, -9, -4), ["wild4"], 0.5, {1: 0}, shown=True),
            Fan(turned(-0.13, 0.2, 0.76), ["back"] * 4, 0.4, {-1: 0})])
    elif picture == "join":
        width, top = 3.1, 1.9
        doll("person", 5, (-0.38, 0, 0.2), 10, 5, mouth="laugh", free={-1: (-0.78, 1.16, 0.3), 1: (0.16, 0.18, 0.64)}, fans=[])
        # The waving hand: four fingers and a thumb
        waving = Matrix.Translation((-0.38, 0, 0.2)) @ Matrix.Rotation(math.radians(10), 4, "Y") @ Matrix.Translation((-0.78, 1.16, 0.3)) @ Matrix.Rotation(0.12, 4, "Z")
        for x, long, lean in ((-0.082, 0.17, -0.035), (-0.028, 0.2, -0.012), (0.028, 0.195, 0.012), (0.08, 0.165, 0.035)):
            cord(waving, [(x * 0.8, 0.03, 0.01), (x + lean * 0.5, 0.11, 0.03), (x + lean, long, 0.025)], 0.036, skin(LOOKS["people"][5]["skin"]))
        cord(waving, [(0.05, -0.03, 0.04), (0.12, 0.0, 0.06), (0.16, 0.07, 0.06)], 0.038, skin(LOOKS["people"][5]["skin"]))
        doll("person", 7, (0.86, 0.02, -0.15), -14, -5)
    elif picture == "bot":
        width, top = 3.5, 1.86
        doll("bot", 7, (-1.1, 0.02, -0.25), 16, 5)
        doll("bot", 5, (1.1, 0.02, -0.25), -16, -5)
        doll("bot", 1, (0, 0, 0.35), 0, 3)
    else:
        width, top = 2.7, 1.78
        doll("person", 9, (0, 0, 0), 0, -4, mouth="laugh", fans=[
            Fan(turned(0, 0.17, 0.78, 0, -8), ["skip", "draw2", "wild", "seven", "reverse"], 0.52, {-1: -0.22, 1: 0.22}, spread=18, gap=0.36, shown=True)])
    check_cards()
    shoot(width, -0.3, top, 1100, OUT)
print("saved", OUT, os.path.getsize(OUT) // 1024, "KB")
