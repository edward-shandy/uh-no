"""Your hand, in two pictures: one that goes behind the cards and one with the thumb and its shadow in front of them.

    blender -b --factory-startup --python hand.py -- <out folder> [step in mm] [samples] [pixels]

The picture is 160 mm wide and centred on the middle of the bottom edge of the cards, which are 62 mm wide."""
import os, sys
import bpy, numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hand_shape
from sdf import mesh

OUT, *rest = sys.argv[sys.argv.index("--") + 1:]
STEP, SAMPLES, PIXELS = float(rest[0]) if rest else 0.55, int(rest[1]) if len(rest) > 1 else 128, int(rest[2]) if len(rest) > 2 else 960
WIDTH = 160
S = 0.01  # Blender units per mm

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

vertices, quads = mesh(hand_shape.shape, (-70, -125, -52), (78, 92, 40), STEP)
shape = bpy.data.meshes.new("hand")
shape.from_pydata((vertices * S).tolist(), [], quads[:, ::-1].tolist())
shape.shade_smooth()
for name, value in zip(("nail", "edge", "red"), hand_shape.paint(vertices)):
    shape.attributes.new(name, "FLOAT", "POINT").data.foreach_set("value", value.astype(np.float32))
hand = bpy.data.objects.new("hand", shape)
scene.collection.objects.link(hand)
even = hand.modifiers.new("even", "SMOOTH")
even.factor, even.iterations = 0.5, 2


def linear(color):
    parts = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in parts) + (1,)


def skin():
    m = bpy.data.materials.new("skin")
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    p = nodes["Principled BSDF"]

    def painted(name):
        node = nodes.new("ShaderNodeAttribute")
        node.attribute_name = name
        return node.outputs["Fac"]

    def mix(amount, a, b):
        node = nodes.new("ShaderNodeMix")
        node.data_type = "RGBA"
        links.new(amount, node.inputs[0])
        for socket, color in ((node.inputs[6], a), (node.inputs[7], b)):
            if isinstance(color, str):
                socket.default_value = linear(color)
            else:
                links.new(color, socket)
        return node.outputs[2]

    def between(amount, low, high):
        node = nodes.new("ShaderNodeMapRange")
        links.new(amount, node.inputs[0])
        node.inputs[3].default_value, node.inputs[4].default_value = low, high
        return node.outputs[0]

    at = nodes.new("ShaderNodeNewGeometry").outputs["Position"]
    spots = nodes.new("ShaderNodeTexNoise")
    spots.inputs["Scale"].default_value, spots.inputs["Detail"].default_value = 7, 4
    links.new(at, spots.inputs["Vector"])
    color = mix(spots.outputs["Fac"], mix(painted("red"), "#d99a6c", "#d27a59"), "#e0a67c")
    color = mix(painted("edge"), mix(painted("nail"), color, "#eeb5a0"), "#f7e6d8")
    links.new(color, p.inputs["Base Color"])
    links.new(between(painted("nail"), 0.5, 0.22), p.inputs["Roughness"])
    p.inputs["Subsurface Weight"].default_value = 0.35
    p.inputs["Subsurface Radius"].default_value = (1, 0.35, 0.2)
    p.inputs["Subsurface Scale"].default_value = 0.045
    pores = nodes.new("ShaderNodeTexVoronoi")
    pores.inputs["Scale"].default_value = 120
    links.new(at, pores.inputs["Vector"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.004
    links.new(pores.outputs["Distance"], bump.inputs["Height"])
    links.new(between(painted("nail"), 0.1, 0), bump.inputs["Strength"])
    links.new(bump.outputs["Normal"], p.inputs["Normal"])
    return m


shape.materials.append(skin())


def light(at, size, power, color):
    data = bpy.data.lights.new("light", "AREA")
    data.size, data.energy, data.color = size, power, color
    lamp = bpy.data.objects.new("light", data)
    scene.collection.objects.link(lamp)
    lamp.location = at
    lamp.rotation_euler = (-Vector(at)).to_track_quat("-Z", "Y").to_euler()


light((1.4, 4.2, 3.6), 2.2, 210, (1, 0.96, 0.9))
light((-4, 0.6, 3.5), 3, 45, (0.9, 0.94, 1))
light((2.5, 1.5, -3), 2, 70, (1, 0.95, 0.9))
world = scene.world = bpy.data.worlds.new("world")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.9, 0.93, 1, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.45

lens = bpy.data.cameras.new("camera")
camera = scene.camera = bpy.data.objects.new("camera", lens)
scene.collection.objects.link(camera)
camera.location = (0, 0, 3 * WIDTH * S)
lens.sensor_width, lens.lens = 36, 36 * 3

render = scene.render
render.engine = "CYCLES"
cycles = bpy.context.preferences.addons["cycles"].preferences
cycles.compute_device_type = "METAL"
cycles.get_devices()
for device in cycles.devices:
    device.use = device.type == "METAL"
scene.cycles.device, scene.cycles.samples, scene.cycles.use_denoising = "GPU", SAMPLES, True
render.resolution_x = render.resolution_y = PIXELS
render.film_transparent = True
scene.view_settings.view_transform = "Standard"
render.image_settings.file_format, render.image_settings.color_mode = "PNG", "RGBA"
render.filepath = os.path.join(OUT, "shot.png")


def shoot():
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(render.filepath)
    pixels = np.empty(PIXELS * PIXELS * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    os.remove(render.filepath)
    return pixels.reshape(PIXELS, PIXELS, 4)


def save(pixels, name):
    image = bpy.data.images.new(name, PIXELS, PIXELS, alpha=True)
    image.alpha_mode = "STRAIGHT"
    image.pixels.foreach_set(np.clip(pixels, 0, 1).astype(np.float32).ravel())
    image.file_format, image.filepath_raw = "WEBP", os.path.join(OUT, f"{name}.webp")
    image.save(quality=84)
    print("saved", image.filepath_raw, os.path.getsize(image.filepath_raw) // 1024, "KB")


save(shoot(), "back")
# A plane where the cards are hides everything behind them, so only the thumb is left
bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0.6 * S))
cards = bpy.context.object
cards.is_holdout = True
for ray in ("diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
    setattr(cards, "visible_" + ray, False)
thumb = shoot()
cards.is_holdout, cards.location.z, cards.is_shadow_catcher = False, 0, True
hand.visible_camera = False
shade = shoot()[..., 3]
# The shadow falls on the cards only, and there are none below their bottom edges
y = (np.arange(PIXELS) / PIXELS - 0.5) * WIDTH
shade *= np.clip((y + 16) / 14, 0, 1)[:, None] * 0.8
alpha = thumb[..., 3:]
total = alpha + shade[..., None] * (1 - alpha)
color = np.where(total > 1e-4, thumb[..., :3] * alpha / np.maximum(total, 1e-4), 0)
save(np.concatenate([color, total], -1), "front")
