"""Your hand, in two pictures: one that goes behind the cards and one with the thumb and its shadow in front of them.

    blender -b --factory-startup --python hand.py -- <out folder> [samples] [pixels per mm]

Both pictures show LEFT..RIGHT by BOTTOM..TOP in mm around the pinch point; Hand.tsx places them by the same numbers."""
import os, sys
import bpy, numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hand_check, hand_shape
from hand_shape import S
from studio import material

OUT, *rest = sys.argv[sys.argv.index("--") + 1:]
SAMPLES, PIXELS = int(rest[0]) if rest else 128, float(rest[1]) if len(rest) > 1 else 6
LEFT, RIGHT, BOTTOM, TOP = -74, 46, -134, 26
WIDE, HIGH = round((RIGHT - LEFT) * PIXELS), round((TOP - BOTTOM) * PIXELS)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

hand = hand_shape.hold(scene)
bent = hand.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
points = np.empty(len(bent.vertices) * 3, np.float32)
bent.vertices.foreach_get("co", points)
hand_check.check(points.reshape(-1, 3) / S, np.array([face.vertices[:] for face in bent.polygons]))


def skin(n):
    painted = lambda name: n("Attribute", out="Fac", attribute_name=name)
    # Everything is drawn on the open hand, so it bends along with the skin
    at = n("Attribute", out="Vector", attribute_name="open")
    noise = lambda scale, detail=3, rough=0.55: n("TexNoise", {"Vector": at, "Scale": scale, "Detail": detail, "Roughness": rough})
    nail, palm = painted("nail"), painted("palm")
    flesh = n.math("SUBTRACT", 1.0, nail)

    # The tiny diamonds between the skin's lines: smaller ones inside larger ones, stronger in some places
    bent = n("VectorMath", {0: at, 1: n("VectorMath", {0: n("TexNoise", {"Vector": at, "Scale": 22, "Detail": 3}, "Color"), "Scale": 0.03}, operation="SCALE")}, operation="ADD")
    net = lambda size, width: n.ramp(n("TexVoronoi", {"Vector": bent, "Scale": 1 / (size * S)}, "Distance", feature="DISTANCE_TO_EDGE"), 0, width)
    large, small = net(1.5, 0.16), net(0.75, 0.22)
    pores = n.ramp(n("TexVoronoi", {"Vector": at, "Scale": 1 / (1.1 * S)}, "Distance"), 0, 0.22)
    soft = noise(28, 5)
    where = n.math("MULTIPLY", flesh, n.ramp(noise(6, 2), 0.3, 0.7, 0.35, 1))

    # Wrinkles over the thumb's joint: long across it, close together along it, and gone on the pad's side
    along, pad = hand_shape.inward("thumb", 2)
    axes = [Vector(along), Vector(np.cross(along, pad)), Vector(-pad)]
    here = n("VectorMath", {0: at, 1: Vector(hand_shape.JOINTS["thumb"][2] * S)}, operation="SUBTRACT")
    here = [n("VectorMath", {0: here, 1: axis}, "Value", operation="DOT_PRODUCT") for axis in axes]
    bow = n.math("ADD", here[0], n.math("MULTIPLY", n.math("MULTIPLY", here[1], here[1]), 1.1))
    crossed = n("CombineXYZ", {0: n.math("DIVIDE", bow, 1.5 * S), 1: n.math("DIVIDE", here[1], 11 * S)})
    folds = n.ramp(n.math("ABSOLUTE", n.math("SUBTRACT", n("TexNoise", {"Vector": crossed, "Scale": 1, "Detail": 2, "Roughness": 0.5, "Distortion": 0.35}), 0.5)), 0, 0.11)
    fade = lambda value, whole, gone: n.ramp(n.math("ABSOLUTE", value), whole * S, gone * S, 1, 0)
    over = n.math("MULTIPLY", n.math("MULTIPLY", fade(n.math("ADD", here[0], 0.5 * S), 2, 9), fade(here[1], 4, 11)), n.ramp(here[2], 2 * S, 7 * S))

    blotches, patches, specks = noise(9, 6, 0.6), noise(3.2, 3), noise(75, 2)
    color = n.mix(n.ramp(blotches, 0.3, 0.7), "#c58a66", "#d9a27e")
    color = n.mix(n.ramp(patches, 0.42, 0.7, 0, 0.35), color, "#cf8469")
    color = n.mix(n.math("MULTIPLY", palm, 0.6), color, "#e3ab8f")
    color = n.mix(n.math("MULTIPLY", painted("red"), 0.42), color, "#cc6d54")
    color = n.mix(n.ramp(specks, 0.6, 0.8, 0, 0.1), color, "#94512f")
    color = n.mix(n.math("MULTIPLY", painted("creased"), 0.22), color, "#a5573f")
    color = n.mix(n.math("MULTIPLY", over, n.ramp(folds, 0, 1, 0.3, 0)), color, "#96472f")
    color = n.mix(n.math("MULTIPLY", where, n.ramp(large, 0, 1, 0.07, 0)), color, "#8f4a32")
    bed = n.mix(n.math("MULTIPLY", painted("moon"), 0.45), n.mix(n.ramp(blotches, 0.3, 0.7), "#db9a86", "#e6ae9b"), "#f1d3c6")
    color = n.mix(n.math("MULTIPLY", painted("white"), 0.85), n.mix(nail, color, bed), "#f0e3d6")
    ridges = n("TexNoise", {"Vector": n("Mapping", {"Vector": at, "Scale": (130, 5, 5)}), "Scale": 1, "Detail": 1})
    normal = None
    for height, deep, strength in ((folds, 0.26, over), (soft, 0.2, flesh), (large, 0.05, where), (small, 0.05, where), (pores, 0.06, flesh), (ridges, 0.015, nail)):
        normal = n("Bump", {"Height": height, "Distance": deep * S, "Strength": strength, **({"Normal": normal} if normal else {})})
    n.set({"Base Color": color, "Normal": normal,
           "Roughness": n("Mix", {0: nail, 2: n.ramp(blotches, 0.3, 0.7, 0.42, 0.56), 3: 0.24}, 0),
           "Specular IOR Level": 0.42, "Subsurface Weight": 0.28, "Subsurface Radius": (1, 0.36, 0.18), "Subsurface Scale": 1.6 * S})


hand.data.materials.append(material("skin", skin))


def light(at, size, power, color):
    data = bpy.data.lights.new("light", "AREA")
    data.size, data.energy, data.color = size, power, color
    lamp = bpy.data.objects.new("light", data)
    scene.collection.objects.link(lamp)
    lamp.location = at
    lamp.rotation_euler = (-Vector(at)).to_track_quat("-Z", "Y").to_euler()


light((2.2, 4.0, 2.6), 1.6, 230, (1, 0.96, 0.9))
light((-4, 0.6, 3.5), 3, 38, (0.9, 0.94, 1))
light((2.5, 1.5, -3), 2, 70, (1, 0.95, 0.9))
world = scene.world = bpy.data.worlds.new("world")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.9, 0.93, 1, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.32

lens = bpy.data.cameras.new("camera")
camera = scene.camera = bpy.data.objects.new("camera", lens)
scene.collection.objects.link(camera)
# As far away as your own hand, looking straight at the pinch point; the shift moves the frame, not the view
camera.location = (0, 0, 4.6)
lens.sensor_fit, lens.sensor_height = "VERTICAL", 36
lens.lens = 36 * 4.6 / ((TOP - BOTTOM) * S)
lens.shift_x, lens.shift_y = (LEFT + RIGHT) / 2 / (TOP - BOTTOM), (TOP + BOTTOM) / 2 / (TOP - BOTTOM)

render = scene.render
render.engine = "CYCLES"
cycles = bpy.context.preferences.addons["cycles"].preferences
cycles.compute_device_type = "METAL"
cycles.get_devices()
for device in cycles.devices:
    device.use = device.type == "METAL"
scene.cycles.device, scene.cycles.samples, scene.cycles.use_denoising = "GPU", SAMPLES, True
render.resolution_x, render.resolution_y = WIDE, HIGH
render.film_transparent = True
scene.view_settings.view_transform = "Standard"
render.image_settings.file_format, render.image_settings.color_mode = "PNG", "RGBA"
render.filepath = os.path.join(OUT, "shot.png")


def shoot():
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(render.filepath)
    pixels = np.empty(WIDE * HIGH * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    os.remove(render.filepath)
    return pixels.reshape(HIGH, WIDE, 4)


def save(pixels, name):
    image = bpy.data.images.new(name, WIDE, HIGH, alpha=True)
    image.alpha_mode = "STRAIGHT"
    image.pixels.foreach_set(np.clip(pixels, 0, 1).astype(np.float32).ravel())
    image.file_format, image.filepath_raw = "WEBP", os.path.join(OUT, f"{name}.webp")
    image.save(quality=84)
    print("saved", image.filepath_raw, os.path.getsize(image.filepath_raw) // 1024, "KB")


def card(turn, z):
    """An unseen card that only throws its shadow on the hand."""
    corners = [Vector((x, y, 0)) for x, y in ((-31, -15.5), (31, -15.5), (31, 71.3), (-31, 71.3))]
    spin = Matrix.Rotation(np.radians(-turn), 3, "Z")
    data = bpy.data.meshes.new("card")
    data.from_pydata([(spin @ c + Vector((0, 0, z))) * S for c in corners], [], [(0, 1, 2, 3)])
    thing = bpy.data.objects.new("card", data)
    scene.collection.objects.link(thing)
    thing.visible_camera = False
    return thing


fan = [card(turn, -0.2 * i) for i, turn in enumerate(range(45, -46, -15))]
save(shoot(), "back")
# A plane where the cards are hides everything behind them, so only the thumb is left
bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0.3 * S))
cards = bpy.context.object
cards.is_holdout = True
for ray in ("diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
    setattr(cards, "visible_" + ray, False)
thumb = shoot()
for thing in fan:
    bpy.data.objects.remove(thing)
cards.is_holdout, cards.location.z, cards.is_shadow_catcher = False, 0, True
hand.visible_camera = False
shade = shoot()[..., 3]
# The shadow falls on the cards only, and there are none far below the pinch point
y, x = np.mgrid[0:HIGH, 0:WIDE] / PIXELS + np.array([BOTTOM, LEFT])[:, None, None]
shade *= np.clip((36 - np.hypot(x, np.minimum(y, 0))) / 14, 0, 1) * 0.85
alpha = thumb[..., 3:]
total = alpha + shade[..., None] * (1 - alpha)
color = np.where(total > 1e-4, thumb[..., :3] * alpha / np.maximum(total, 1e-4), 0)
save(np.concatenate([color, total], -1), "front")
