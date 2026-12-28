"""A left hand holding a fan of cards, seen from the player's own eyes. Millimetres.
Origin: the pinch point, where thumb and index finger press the cards together.
x right, y up, z towards the player; the cards are in the plane z = 0.

hand.npz is the left hand of "GEO-body_male_realistic" from Blender Studio's Human Base Meshes 1.4.1 (CC0, so free to use):
https://www.blender.org/download/demo-files/. Here it gets bones, and BENDS puts it around the cards."""
import os
import bpy
import numpy as np
from mathutils import Matrix, Vector

S = 0.01  # Blender units per mm


def v(*a):
    return np.array(a, float)


def unit(a):
    return a / np.linalg.norm(a)


# Where the bones meet in the open hand of the model: base, knuckle, last joint and tip of the thumb;
# knuckle, middle joint, last joint and tip of each finger. Its palm looks towards -x, its fingers point down.
JOINTS = {
    "thumb": [v(370, -93, 875), v(367.5, -128, 848), v(369.5, -152, 825), v(368.7, -177, 811.5)],
    "index": [v(409, -130, 814), v(419, -147.5, 782), v(420, -158.5, 763), v(418.5, -166.5, 743)],
    "middle": [v(412, -110, 808), v(430.6, -125, 765), v(432, -135.5, 741), v(433, -143.5, 720)],
    "ring": [v(413, -87, 800), v(429.5, -98, 760), v(428.5, -105, 738), v(426.5, -112.5, 714)],
    "little": [v(408, -64, 794), v(420, -63.5, 760), v(423.3, -62.5, 744), v(425, -63, 723)],
}
WRIST, ELBOW, MIDDLE = v(376, -66, 885), v(320, -17, 1040), v(400, -120, 830)

# How the whole hand is turned and where it is held; then every joint, in degrees. Found by letting the thumb and
# the index finger meet at the pinch point while no joint bends further than a real one can.
TURNED, HELD = (-22.3, 35.5, -164.7), (-49.5, -57.1, -15.3)
BENDS = {
    # to the side, up
    "wrist": (29.6, -20.9),
    # at the base, to the side, around itself, next joint, last joint
    "thumb": (14.4, 19.8, 29.1, -6.6, 12.8),
    "index": (63.2, 8.2, 0, 2.7, -0.2),
    "middle": (51.5, -12.8, 0, 45.2, 27.1),
    "ring": (48.4, -12.6, 0, 47.5, 29.6),
    "little": (40.6, 12.6, 0, 73.6, 39.8),
}


def turn(axis, degrees):
    return Matrix.Rotation(np.radians(degrees), 4, Vector(axis))


def about(point, rotation):
    return Matrix.Translation(point) @ rotation @ Matrix.Translation(-Vector(point))


def inward(name, k):
    """The direction of bone k, and the side with the finger's pad, which it bends towards."""
    along = unit(JOINTS[name][k + 1] - JOINTS[name][k])
    pad = v(0, 0.6, -0.78) if name == "thumb" else v(-1, 0, 0)
    return along, unit(pad - (pad @ along) * along)


def bones():
    """Where every bone goes, as a matrix from the model to the picture."""
    x, y, z = TURNED
    root = Matrix.Translation(HELD) @ turn((0, 0, 1), z) @ turn((0, 1, 0), y) @ turn((1, 0, 0), x) @ Matrix.Translation(-Vector(MIDDLE))
    to_side, up = BENDS["wrist"]
    placed = {"hand": root, "arm": root @ about(WRIST, turn((0, 1, 0), to_side) @ turn((1, 0, 0), up))}
    for name, joints in JOINTS.items():
        now = root
        first, sideways, twist, *others = BENDS[name]
        for k, bend in enumerate((first, *others)):
            along, pad = inward(name, k)
            bent = turn(np.cross(along, pad), bend)
            if k == 0:
                bent = (bent @ turn(pad, sideways) if name == "thumb" else turn(pad, sideways) @ bent) @ turn(along, twist)
            now = placed[f"{name}{k}"] = now @ about(joints[k], bent)
    return placed


def model():
    file = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), "hand.npz"))
    return file["points"] / 65535 * file["size"] + file["low"], np.cumsum(file["quads"], 0)


def hollows(points, quads, normals):
    """How far the neighbours of every point rise above it: high in creases."""
    edges = np.unique(np.sort(np.concatenate([quads[:, [i, (i + 1) % 4]] for i in range(4)]), 1), axis=0)
    rise, count = np.zeros(len(points)), np.zeros(len(points))
    for i, j in (edges.T, edges.T[::-1]):
        way = points[j] - points[i]
        np.add.at(rise, i, (way * normals[i]).sum(1) / np.linalg.norm(way, axis=1))
        np.add.at(count, i, 1)
    return rise / count


def nail(points, normals, hollow, name):
    """How far inside the nail every point is, and how far along it, both in mm. The edge is the crease around it."""
    along, pad = inward(name, 2)
    side = np.cross(along, pad)
    top = JOINTS[name][3] - along * 5
    faces = (normals @ -pad > 0.1) & (np.linalg.norm(points - top, axis=1) < 16)
    middle, angles = np.zeros(2), np.radians(np.arange(0, 360, 5))
    for _ in range(4):
        flat = np.stack([(points - top) @ side, (points - top) @ along], 1) - middle
        far, way = np.linalg.norm(flat, axis=1), np.arctan2(flat[:, 1], flat[:, 0])
        edge = np.full(len(angles), np.nan)
        for i, angle in enumerate(angles):
            near = np.abs((way - angle + np.pi) % (2 * np.pi) - np.pi) < np.radians(6)
            crease = far[near & faces & (hollow > 0.05) & (far > 2.6) & (far < 10.5)]
            if len(crease):
                edge[i] = crease.min()
        known = ~np.isnan(edge)
        edge = np.interp(angles, angles[known], edge[known], period=2 * np.pi)
        ring = np.stack([np.roll(edge, k) for k in range(-3, 4)])
        edge = np.median(ring, 0)
        edge = np.mean([np.roll(edge, k) for k in (-1, 0, 1)], 0)
        middle = middle + np.mean(np.stack([np.cos(angles), np.sin(angles)], 1) * edge[:, None], 0)
    flat = np.stack([(points - top) @ side, (points - top) @ along], 1) - middle
    limit = np.interp(np.arctan2(flat[:, 1], flat[:, 0]) % (2 * np.pi), angles, edge, period=2 * np.pi)
    return np.where(faces, limit - np.linalg.norm(flat, axis=1), -9), flat[:, 1]


def bump(x, width):
    return np.exp(-((x / width) ** 2))


def paint(points, quads, normals):
    """Per point: nail or not, its white edge, the pale moon at its root, how red the skin is, the palm's side, and creases."""
    hollow = hollows(points, quads, normals)
    white, moon, plate = (np.zeros(len(points)) for _ in range(3))
    red = np.zeros(len(points))
    for name, joints in JOINTS.items():
        inside, along = nail(points, normals, hollow, name)
        here = np.clip(inside / 0.5 + 0.4, 0, 1)
        plate = np.maximum(plate, here)
        end, root = along[inside > 0].max(), along[inside > 0].min()
        white = np.maximum(white, here * np.clip((along - end + 1.1) / 0.5, 0, 1))
        moon = np.maximum(moon, here * np.clip((root + 2.4 - along) / 1.6, 0, 1))
        red = red + 0.35 * bump(inside + 0.9, 0.9)
        for k, much in ((1, 0.45), (2, 0.4), (3, 0.75)):
            red = red + much * bump(np.linalg.norm(points - joints[k], axis=1), 14)
        red = red + 0.35 * bump(np.linalg.norm(points - joints[0], axis=1), 16) * (name != "thumb")
    palm = np.clip(-normals[:, 0] * 1.4 + 0.1, 0, 1) * np.clip((905 - points[:, 2]) / 30, 0, 1)
    return {"nail": plate, "white": white, "moon": moon, "red": np.clip(red, 0, 1), "palm": palm,
            "creased": np.clip((hollow - 0.012) / 0.07, 0, 1) * (1 - plate)}


def hold(scene):
    """Adds the hand to the scene, around the cards, with the open hand's coordinates kept for its skin."""
    points, quads = model()
    shape = bpy.data.meshes.new("hand")
    shape.from_pydata((points * S).tolist(), [], quads.tolist())
    shape.shade_smooth()
    normals = np.empty(len(points) * 3, np.float32)
    shape.vertices.foreach_get("normal", normals)
    for name, value in paint(points, quads, normals.reshape(-1, 3)).items():
        shape.attributes.new(name, "FLOAT", "POINT").data.foreach_set("value", value.astype(np.float32))
    shape.attributes.new("open", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", (points * S).astype(np.float32).ravel())
    hand = bpy.data.objects.new("hand", shape)
    scene.collection.objects.link(hand)

    rig = bpy.data.objects.new("rig", bpy.data.armatures.new("rig"))
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    parts = [("arm", ELBOW, WRIST)]
    for name, joints in JOINTS.items():
        parts += [(f"{name}{k}", joints[k], joints[k + 1]) for k in range(3)]
        if name != "thumb":
            parts.append((f"palm {name}", WRIST, joints[0]))
    for name, head, tail in parts:
        bone = rig.data.edit_bones.new(name)
        bone.head, bone.tail = Vector(head * S), Vector(tail * S)
    bpy.ops.object.mode_set(mode="OBJECT")
    hand.select_set(True)
    rig.select_set(True)
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    placed = bones()
    for bone in rig.pose.bones:
        to = placed["hand" if bone.name.startswith("palm") else bone.name].copy()
        to.translation *= S
        bone.matrix = to @ bone.bone.matrix_local
        bpy.context.view_layer.update()
    hand.modifiers[0].use_deform_preserve_volume = True
    # Skin slides over a bent joint instead of folding into itself
    slide = hand.modifiers.new("slide", "CORRECTIVE_SMOOTH")
    slide.factor, slide.iterations = 0.5, 12
    smooth = hand.modifiers.new("smooth", "SUBSURF")
    smooth.levels = smooth.render_levels = 1
    bpy.context.view_layer.update()
    return hand
