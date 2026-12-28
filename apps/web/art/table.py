"""A casino card table: cloth in the middle, a ring of varnished wood with cup holders, and a padded leather armrest.
The cross-section matches RIM in src/client/board/models.tsx, which hides and shades the 3D things around it."""
import math
import numpy as np
import bpy
from studio import brushed, cloth, leather, lathe, many, material, matt, place, solid, wood

FELT, STRIP, WOOD, PADDING = -0.8, -0.77, -0.43, -0.42
SIDES = 1440


def edge(angle, rx, rz):
    curve = lambda value: np.sign(value) * np.abs(value) ** 0.86
    return rx * curve(np.cos(angle)), -rz * curve(np.sin(angle))


class Ring:
    """Positions along the table's outline, evenly spread and measured in units."""
    def __init__(self, rx, rz):
        self.rx, self.rz = rx, rz
        angles = np.linspace(-math.pi / 2, 1.5 * math.pi, 20001)
        x, z = edge(angles, rx - 0.3, rz - 0.3)
        self.far = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(z)))]
        self.length, self.angles = self.far[-1], angles

    def angle(self, distance):
        return np.interp(np.asarray(distance) % self.length, self.far, self.angles)

    def at(self, distance, out, y):
        x, z = edge(self.angle(distance), self.rx + out, self.rz + out)
        return np.stack([x, np.broadcast_to(y, x.shape), z], -1)

    def along(self, distance, out, y):
        return self.at(distance + 0.01, out, y) - self.at(distance - 0.01, out, y)

    def sweep(self, profile, paint, closed=False, shape=None):
        """Profile points (out, y) all the way round; `shape(distance, out, y)` may raise or lower them."""
        # The grain starts on the far side, and is shifted by half a board, so no joint is right in front of you
        distance = np.linspace(-self.length / 2, self.length / 2, SIDES + 1)
        rows, uv, long = [], [], 0.0
        for i, (out, y) in enumerate(profile):
            long += math.dist(profile[i - 1], (out, y)) if i else 0
            rows.append(self.at(distance, out, y + (shape(distance % self.length, out, y) if shape else 0)))
            uv.append(np.stack([distance + self.length / 16, np.full_like(distance, long)], -1))
        n, count = SIDES + 1, len(profile)
        faces = [(r * n + i, ((r + 1) % count) * n + i, ((r + 1) % count) * n + i + 1, r * n + i + 1)
                 for r in range(count if closed else count - 1) for i in range(SIDES)]
        return solid(np.concatenate(rows), faces, (0, 0, 0), paint, uv=np.concatenate(uv))


def felt(n):
    """Speed cloth: a fine diagonal weave, loose fibres, and the marks of many games."""
    here = n.at()
    split = n("SeparateXYZ", {0: here}, "X"), n("SeparateXYZ", {0: here}, "Z")
    turned = n("CombineXYZ", {0: n.math("ADD", *split), 1: n.math("SUBTRACT", *split)})
    threads = [n("TexWave", {"Vector": turned, "Scale": 14, "Distortion": 1.2, "Detail": 2, "Detail Scale": 3}, "Fac", bands_direction=axis) for axis in "XY"]
    weave = n.math("MULTIPLY", *threads)
    fibres = n("TexNoise", {"Vector": here, "Scale": 95, "Detail": 4, "Roughness": 0.7})
    marks = n("TexNoise", {"Vector": here, "Scale": 1.1, "Detail": 7, "Roughness": 0.6})
    color = n.mix(n.ramp(weave, 0, 0.7), "#083b2c", "#0f5c43")
    color = n.mix(n.ramp(fibres, 0.42, 0.72, 0, 0.45), color, "#1f7359")
    color = n.mix(n.ramp(marks, 0.4, 0.75, 0, 0.3), color, "#08382b")
    n.set({"Base Color": color, "Roughness": 0.93, "Sheen Weight": 0.08, "Sheen Roughness": 0.5, "Sheen Tint": "#2b8a6c",
           "Normal": n.bump(fibres, 0.004, n.bump(weave, 0.005))})


def armrest(ring, hide, thread):
    """Foam under leather: sewn in pieces, with a seam on each side of the arm's place."""
    corners = np.array([(PADDING, 0.0), (-0.425, 0.05), (-0.40, 0.108), (-0.34, 0.151), (-0.25, 0.17), (-0.15, 0.161), (-0.06, 0.118), (-0.008, 0.05), (0.0, -0.02), (-0.03, -0.12), (-0.09, -0.17)])
    steps = np.linspace(0, len(corners) - 1, 90)
    smooth = np.stack([np.interp(steps, np.arange(len(corners)), corners[:, k]) for k in (0, 1)], 1)
    for _ in range(14):
        smooth[1:-1] = (smooth[:-2] + 2 * smooth[1:-1] + smooth[2:]) / 4
    pieces = max(6, round(ring.length / 2.6))
    joints = (np.arange(pieces) + 0.5) * ring.length / pieces
    seams = (-0.352, -0.085)
    top = lambda out: np.interp(out, smooth[:60, 0], smooth[:60, 1])

    def sewn(distance, out, y):
        gap = np.min(np.abs(distance[:, None] - joints[None]), 1)
        pucker = 0.004 * np.sin(distance * 34 + 5 * np.sin(distance * 3)) * np.exp(-(gap / 0.22) ** 2)
        deep = 0.024 * np.exp(-(gap / 0.011) ** 2) - 0.007 * np.exp(-(gap / 0.06) ** 2)
        for seam in seams:
            deep = deep + 0.016 * np.exp(-((out - seam) / 0.009) ** 2) - 0.004 * np.exp(-((out - seam) / 0.03) ** 2)
        return (pucker - deep) * np.clip((y + 0.02) / 0.08, 0, 1)

    fine = np.sort(np.concatenate([np.linspace(0, len(smooth) - 1, 90), *(np.interp(np.linspace(seam - 0.03, seam + 0.03, 21), smooth[:60, 0], np.arange(60)) for seam in seams)]))
    profile = [tuple(np.interp(t, np.arange(len(smooth)), smooth[:, k]) for k in (0, 1)) for t in fine]
    ring.sweep(profile, hide, shape=sewn)

    stitches = []
    for seam in seams:
        for side in (-0.021, 0.021):
            out = seam + side
            slope = (top(out + 0.004) - top(out - 0.004)) / 0.008
            for d in np.arange(0, ring.length, 0.062):
                if np.min(np.abs(d - joints)) < 0.03:
                    continue
                way = ring.along(np.array(d), out, 0.0)
                outward = ring.at(np.array(d), out + 0.01, 0.0) - ring.at(np.array(d), out, 0.0)
                up = np.array([0, 1, 0]) - slope * outward / 0.01
                stitches.append((ring.at(np.array(d), out, top(out) + 0.004), way, up))
    for joint in joints:
        for side in (-0.028, 0.028):
            for out in np.arange(-0.325, -0.105, 0.05):
                slope = (top(out + 0.004) - top(out - 0.004)) / 0.008
                outward = ring.at(np.array(joint + side), out + 0.01, 0.0) - ring.at(np.array(joint + side), out, 0.0)
                stitches.append((ring.at(np.array(joint + side), out, top(out) + 0.005), outward + [0, slope * 0.01, 0], (0, 1, 0)))
    many(stitches, (0.02, 0.0052, 0.0052), thread)


def table(rx, rz, floor):
    ring = Ring(rx, rz)
    brass = brushed("#d9b15e", 0.22)
    # The cloth, with enough points to follow the outline
    distance = np.linspace(0, ring.length, 361)[:-1]
    cloth_edge = ring.at(distance, FELT + 0.01, 0.0)
    solid([(0, 0, 0), *cloth_edge], [(0, i + 1, (i + 1) % 360 + 1) for i in range(360)], (0, 0, 0), material("felt", felt), smooth=False)
    # A brass strip holds the cloth down
    ring.sweep([(FELT, 0.0), (FELT, 0.022), (FELT + 0.006, 0.029), (STRIP - 0.006, 0.029), (STRIP, 0.024)], brass)
    # The wooden ring is made of curved boards, with a hole for every cup holder
    board = ring.sweep([(STRIP, 0.0), (STRIP, 0.02), (STRIP + 0.008, 0.026), (WOOD - 0.01, 0.026), (WOOD, 0.02), (WOOD, -0.12), (STRIP, -0.12)],
                       wood("#8e3f22", "#3b140b", "X", "UV", gloss=0.16, size=0.42, pieces=ring.length / 8), closed=True)
    middle, cups = (STRIP + WOOD) / 2, round(ring.length / 2.6)
    seats = [ring.at(np.array((i + 0.0) * ring.length / cups + 0.9), middle, 0.0) for i in range(cups)]
    angles = np.linspace(0, 2 * math.pi, 64, endpoint=False)
    vertices, faces = [], []
    for x, _, z in seats:
        start = len(vertices)
        vertices += [(x + 0.128 * math.cos(a), y, z + 0.128 * math.sin(a)) for y in (-0.3, 0.2) for a in angles]
        faces += [tuple(start + i for i in range(64)), tuple(start + 127 - i for i in range(64))]
        faces += [(start + (i + 1) % 64, start + i, start + 64 + i, start + 64 + (i + 1) % 64) for i in range(64)]
    drill = solid(vertices, faces, (0, 0, 0), matt("#120a08"), smooth=False)
    drill.hide_render = True
    hole = board.modifiers.new("cups", "BOOLEAN")
    hole.object, hole.operation, hole.solver = drill, "DIFFERENCE", "EXACT"
    steel = brushed("#dcdde0", 0.2)
    for seat in seats:
        lathe(tuple(seat), [(0.001, -0.42), (0.1, -0.42), (0.112, -0.40), (0.119, 0.0), (0.121, 0.03), (0.127, 0.036), (0.147, 0.0335), (0.153, 0.026)], steel)
    # Upholstery nails where the leather is fixed to the wood
    nails = []
    for d in np.linspace(0, ring.length, round(ring.length / 0.125), endpoint=False):
        nails.append((ring.at(np.array(d), WOOD - 0.012, 0.027), ring.along(np.array(d), WOOD, 0.0), (0, 1, 0)))
    many(nails, (0.021, 0.014, 0.021), brass)
    armrest(ring, leather("#33201a", 52, 0.36), matt("#c9a16a", 0.6))
    # The side of the table, down to its foot
    dark = wood("#5c2a18", "#241009", "X", "UV", gloss=0.24, size=0.6)
    ring.sweep([(-0.08, -0.15), (-0.08, -0.62), (-0.12, -0.66), (-0.3, -0.68)], dark)
    ring.sweep([(-0.075, -0.2), (-0.06, -0.21), (-0.06, -0.235), (-0.075, -0.245)], brass)
    ring.sweep([(-1.2, -0.6), (-1.25, floor + 0.3), (-1.1, floor + 0.2), (-1.1, floor)], dark)
