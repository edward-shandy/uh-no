"""What room.py and table.py share: materials made of nodes, and simple shapes placed in the coordinates of the 3D table.
x right, y up, z towards the player, one unit is about 30 cm, and the table top is y = 0."""
import bmesh, bpy, math, os
from contextlib import contextmanager
import numpy as np
from mathutils import Matrix, Vector

TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
stack = [Matrix.Identity(4)]
materials = {}


def linear(color):
    parts = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in parts) + (1,)


class Nodes:
    """`n("TexNoise", {"Scale": 4}, "Fac")` adds a node and gives one of its outputs; inputs can be such outputs."""
    def __init__(self, tree):
        self.tree, self.shader = tree, tree.nodes["Principled BSDF"]

    def fill(self, node, inputs):
        for key, value in inputs.items():
            if isinstance(value, bpy.types.NodeSocket):
                self.tree.links.new(value, node.inputs[key])
            else:
                node.inputs[key].default_value = linear(value) if isinstance(value, str) else value

    def __call__(self, kind, inputs={}, out=0, **settings):
        node = self.tree.nodes.new("ShaderNode" + kind)
        for key, value in settings.items():
            setattr(node, key, value)
        self.fill(node, inputs)
        return node.outputs[out]

    def set(self, inputs):
        self.fill(self.shader, inputs)

    def at(self, scale=(1, 1, 1), kind="Object"):
        return self("Mapping", {"Vector": self("TexCoord", out=kind), "Scale": scale})

    def math(self, operation, a, b=0.0):
        return self("Math", {0: a, 1: b}, operation=operation)

    def mix(self, amount, a, b, blend="MIX"):
        return self("Mix", {0: amount, 6: a, 7: b}, 2, data_type="RGBA", blend_type=blend)

    def ramp(self, value, low, high, to_low=0.0, to_high=1.0):
        return self("MapRange", {0: value, 1: low, 2: high, 3: to_low, 4: to_high})

    def bump(self, height, distance, below=None):
        return self("Bump", {"Height": height, "Distance": distance, **({"Normal": below} if below else {})})


def material(name, make):
    if name not in materials:
        m = materials[name] = bpy.data.materials.new(name)
        m.use_nodes = True
        make(Nodes(m.node_tree))
    return materials[name]


def matt(color, roughness=0.5, metal=0.0):
    """Paint or plastic, with the faint unevenness that keeps it from looking like a computer drawing."""
    def make(n):
        dust = n("TexNoise", {"Vector": n.at(), "Scale": 5, "Detail": 5})
        n.set({"Base Color": n.mix(n.ramp(dust, 0.35, 0.75, 0, 0.13), color, "#000000"), "Metallic": metal,
               "Roughness": n.ramp(dust, 0.3, 0.7, max(roughness - 0.07, 0.02), roughness + 0.09)})
    return material(f"{color} {roughness} {metal}", make)


def brushed(color="#d8b566", roughness=0.24):
    def make(n):
        lines = n("TexNoise", {"Vector": n.at((9, 70, 9)), "Scale": 2, "Detail": 2})
        n.set({"Base Color": color, "Metallic": 1, "Roughness": n.ramp(lines, 0.3, 0.7, roughness - 0.03, roughness + 0.07)})
    return material(f"brushed {color}", make)


def glow(color, strength):
    return material(f"glow {color} {strength}", lambda n: n.set({"Base Color": "#000000", "Emission Color": color, "Emission Strength": strength}))


def wood(light, dark, along="Y", kind="Object", gloss=0.3, size=1.0, pieces=0.0):
    """Long fibres with darker rings and open pores. `pieces`: the length after which another board starts."""
    def make(n):
        here = n("TexCoord", out=kind)
        shift = None
        if pieces:
            board = n.math("FLOOR", n.math("DIVIDE", n("SeparateXYZ", {0: here}, along), pieces))
            shift = n("TexWhiteNoise", {"W": board}, "Value", noise_dimensions="1D")
            here = n("VectorMath", {0: here, 1: n("CombineXYZ", {i: n.math("MULTIPLY", shift, 19) for i in range(3)})}, operation="ADD")
        scale = lambda long, cross: tuple((long if axis == along else cross) / size for axis in "XYZ")
        bend = n("TexNoise", {"Vector": n("Mapping", {"Vector": here, "Scale": scale(0.35, 1.1)}), "Scale": 1.6, "Detail": 2}, "Color")
        bent = n("VectorMath", {0: n("Mapping", {"Vector": here, "Scale": scale(0.22, 3.2)}), 1: n("VectorMath", {0: bend, "Scale": 1.3}, operation="SCALE")}, operation="ADD")
        rings = n("TexNoise", {"Vector": bent, "Scale": 2.6, "Detail": 7, "Roughness": 0.62})
        fibres = n("TexNoise", {"Vector": n("Mapping", {"Vector": here, "Scale": scale(2.2, 62)}), "Scale": 1.5, "Detail": 3})
        color = n.mix(n.ramp(rings, 0.36, 0.64), dark, light)
        color = n.mix(n.ramp(fibres, 0.35, 0.62, 0.55, 0), color, dark)
        if shift:
            color = n.mix(n.math("MULTIPLY", shift, 0.38), color, dark)
        n.set({"Base Color": color, "Roughness": n.ramp(fibres, 0.3, 0.7, gloss + 0.12, gloss - 0.04), "Normal": n.bump(fibres, 0.0004),
               "Coat Weight": 0.5 if gloss < 0.3 else 0.12, "Coat Roughness": 0.08})
    return material(f"wood {light} {dark} {along} {kind} {gloss} {size} {pieces}", make)


def leather(color, grain=26.0, gloss=0.38):
    """Pebbled skin: cells of different sizes, wider folds, and a shine that is worn in places."""
    def make(n):
        here = n.at()
        wobble = n("VectorMath", {0: here, 1: n("VectorMath", {0: n("TexNoise", {"Vector": here, "Scale": grain * 0.8, "Detail": 2}, "Color"), "Scale": 0.35 / grain}, operation="SCALE")}, operation="ADD")
        cells = n.ramp(n("TexVoronoi", {"Vector": wobble, "Scale": grain}, "Distance", feature="DISTANCE_TO_EDGE"), 0, 0.4)
        small = n.ramp(n("TexVoronoi", {"Vector": wobble, "Scale": grain * 2.7}, "Distance", feature="DISTANCE_TO_EDGE"), 0, 0.25)
        folds = n("TexNoise", {"Vector": here, "Scale": 3.4, "Detail": 4, "Distortion": 0.8})
        worn = n("TexNoise", {"Vector": here, "Scale": 1.3, "Detail": 5})
        tone = n.mix(n.ramp(worn, 0.35, 0.7, 0, 0.3), color, "#8a6048", "SOFT_LIGHT")
        n.set({"Base Color": n.mix(n.ramp(cells, 0, 1, 0.3, 0), tone, "#000000"),
               "Roughness": n.ramp(worn, 0.3, 0.7, gloss - 0.07, gloss + 0.12),
               "Normal": n.bump(folds, 0.006, n.bump(small, 0.00012, n.bump(cells, 0.0005)))})
    return material(f"leather {color} {grain} {gloss}", make)


def cloth(color, thread=70.0, other=None):
    def make(n):
        here = n.at()
        waves = [n("TexWave", {"Vector": here, "Scale": thread / 6.283 * 2, "Distortion": 0.6, "Detail": 1}, "Fac", bands_direction=axis) for axis in "XY"]
        weave = n.math("MULTIPLY", *waves)
        soft = n("TexNoise", {"Vector": here, "Scale": 4, "Detail": 5})
        n.set({"Base Color": n.mix(n.ramp(weave, 0, 0.6), n.mix(0.35, color, "#000000"), n.mix(n.ramp(soft, 0.3, 0.7, 0, 0.16), color, other or "#ffffff")),
               "Roughness": 0.9, "Sheen Weight": 0.25, "Normal": n.bump(weave, 0.004, n.bump(soft, 0.02))})
    return material(f"cloth {color} {thread}", make)


def picture(folder, name, strength=0.0, roughness=0.4):
    def make(n):
        node = n.tree.nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(os.path.join(folder, f"{name}.png"))
        n.set({"Alpha": node.outputs["Alpha"], "Roughness": roughness, "Coat Weight": 0 if strength else 0.25,
               **({"Base Color": "#000000", "Emission Color": node.outputs["Color"], "Emission Strength": strength} if strength else {"Base Color": node.outputs["Color"]})})
    return material(f"picture {name} {strength}", make)


@contextmanager
def moved(at, turn=0):
    """Everything placed inside stands around `at`, turned around the y axis."""
    stack.append(stack[-1] @ Matrix.Translation(at) @ Matrix.Rotation(math.radians(turn), 4, "Y"))
    yield
    stack.pop()


def place(data, at, turn, paint):
    data.materials.append(paint)
    thing = bpy.data.objects.new("thing", data)
    bpy.context.scene.collection.objects.link(thing)
    x, y, z = (Matrix.Rotation(math.radians(a), 4, axis) for a, axis in zip(turn, "XYZ"))
    thing.matrix_world = TO_BLENDER @ stack[-1] @ Matrix.Translation(at) @ y @ x @ z
    return thing


def solid(vertices, faces, at, paint, turn=(0, 0, 0), smooth=True, uv=None):
    data = bpy.data.meshes.new("solid")
    data.from_pydata([tuple(map(float, p)) for p in vertices], [], faces)
    if uv is not None:
        layer = data.uv_layers.new()
        corners = np.array([v for f in faces for v in f])
        layer.data.foreach_set("uv", np.asarray(uv, np.float32)[corners].ravel())
    data.shade_smooth() if smooth else data.shade_flat()
    return place(data, at, turn, paint)


def finish(bm, at, paint, turn, smooth):
    data = bpy.data.meshes.new("shape")
    bm.to_mesh(data)
    bm.free()
    data.shade_smooth() if smooth else data.shade_flat()
    thing = place(data, at, turn, paint)
    if smooth:
        # Big flat faces stay flat and only the rounded edges are shaded round
        thing.modifiers.new("flat faces", "WEIGHTED_NORMAL").keep_sharp = True
    return thing


def box(at, size, paint, round=0.03, turn=(0, 0, 0)):
    """`at`: the middle of its bottom."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, size[1] / 2, 0), verts=bm.verts)
    if round:
        bmesh.ops.bevel(bm, geom=bm.edges, offset=min(round, min(size) / 2.1), segments=4, profile=0.5, affect="EDGES")
    return finish(bm, at, paint, turn, bool(round))


def slab(at, outline, width, paint, round=0.02, turn=(0, 0, 0)):
    """(z, y) points of a side view, given a width along x."""
    bm = bmesh.new()
    sides = [[bm.verts.new((x, y, z)) for z, y in outline] for x in (-width / 2, width / 2)]
    bm.faces.new(sides[0])
    bm.faces.new(sides[1][::-1])
    for i in range(len(outline)):
        j = (i + 1) % len(outline)
        bm.faces.new((sides[0][j], sides[0][i], sides[1][i], sides[1][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if round:
        bmesh.ops.bevel(bm, geom=bm.edges, offset=min(round, width / 2.1), segments=3, profile=0.5, affect="EDGES")
    return finish(bm, at, paint, turn, bool(round))


def lathe(at, profile, paint, turn=(0, 0, 0), sides=64, pleats=0, deep=0.0):
    """(distance from the y axis, y) points turned into a round shape."""
    angles = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    fold = lambda a: 1 + deep * math.cos(a * pleats)
    vertices = [(r * fold(a) * math.sin(a), y, r * fold(a) * math.cos(a)) for r, y in profile for a in angles]
    faces = [(row * sides + i, row * sides + (i + 1) % sides, (row + 1) * sides + (i + 1) % sides, (row + 1) * sides + i)
             for row in range(len(profile) - 1) for i in range(sides)]
    return solid(vertices, faces, at, paint, turn)


def ball(at, r, paint, squash=(1, 1, 1), turn=(0, 0, 0)):
    thing = lathe(at, [(r * math.sin(a), -r * math.cos(a)) for a in np.linspace(0.001, math.pi - 0.001, 24)], paint, turn, 40)
    thing.matrix_world = thing.matrix_world @ Matrix.Diagonal((*squash, 1))
    return thing


def sheet(at, width, height, paint, turn=(0, 0, 0)):
    """A picture; `at`: the middle of its lower edge."""
    w = width / 2
    return solid([(-w, 0, 0), (w, 0, 0), (w, height, 0), (-w, height, 0)], [(0, 1, 2, 3)], at, paint, turn, False, [(0, 0), (1, 0), (1, 1), (0, 1)])


def cord(points, radius, paint, closed=False):
    curve = bpy.data.curves.new("cord", "CURVE")
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution = "3D", radius, 5
    line = curve.splines.new("POLY")
    line.use_cyclic_u, line.use_smooth = closed, True
    line.points.add(len(points) - 1)
    for knot, point in zip(line.points, points):
        knot.co = (*point, 1)
    return place(curve, (0, 0, 0), (0, 0, 0), paint)


def many(places, size, paint):
    """The same little pellet at every (position, direction along x, direction of its top)."""
    rows, sides = 7, 10
    pellet = [(-math.cos(a), math.sin(a) * math.cos(b), math.sin(a) * math.sin(b)) for a in np.linspace(0.02, math.pi - 0.02, rows) for b in np.linspace(0, 2 * math.pi, sides, endpoint=False)]
    pellet = np.sign(pellet) * np.abs(pellet) ** np.array([0.7, 1, 1]) * np.array(size)
    one = [(r * sides + i, r * sides + (i + 1) % sides, (r + 1) * sides + (i + 1) % sides, (r + 1) * sides + i) for r in range(rows - 1) for i in range(sides)]
    vertices, faces = [], []
    for at, x, y in places:
        x = np.asarray(x) / np.linalg.norm(x)
        z = np.cross(x, y)
        z /= np.linalg.norm(z)
        axes = np.stack([x, np.cross(z, x), z])
        faces += [tuple(len(vertices) + k for k in f) for f in one]
        vertices += list(np.asarray(at) + pellet @ axes)
    return solid(vertices, faces, (0, 0, 0), paint)


def light(at, to, size, power, color, spread=180):
    data = bpy.data.lights.new("light", "AREA")
    data.size, data.energy, data.color, data.spread = size, power, color, math.radians(spread)
    thing = bpy.data.objects.new("light", data)
    bpy.context.scene.collection.objects.link(thing)
    a, b = TO_BLENDER @ Vector(at), TO_BLENDER @ Vector(to)
    thing.matrix_world = Matrix.Translation(a) @ (b - a).to_track_quat("-Z", "Y").to_matrix().to_4x4()
