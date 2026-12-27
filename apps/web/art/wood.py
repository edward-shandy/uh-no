"""A tileable table top of walnut planks: blender -b --factory-startup --python wood.py -- <out.webp> [pixels]"""
import os, sys
import bpy, numpy as np

args = sys.argv[sys.argv.index("--") + 1:]
OUT, N = args[0], int(args[1]) if len(args) > 1 else 1024
PLANKS = 5
rng = np.random.default_rng(7)
fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.rfftfreq(N) * N, indexing="ij")


def noise(across, along):
    """Smooth noise that repeats at the edges; `across` and `along` are how many blobs fit in the picture."""
    f = np.fft.rfft2(rng.standard_normal((N, N))) * np.exp(-((fx / across) ** 2 + (fy / along) ** 2))
    n = np.fft.irfft2(f, (N, N))
    return n / n.std()


y, x = np.mgrid[0:N, 0:N] / N
plank = np.floor(x * PLANKS).astype(int)
inside = x * PLANKS - plank
# Every plank is cut from another part of the tree
shift = rng.integers(0, N, PLANKS)
rows = (np.arange(N)[:, None] + shift[plank]) % N
cols = np.arange(N)[None, :].repeat(N, 0)
pick = lambda field: field[rows, cols]
bend, fibre, pore, cloud = pick(noise(5, 1.6)), pick(noise(260, 7)), pick(noise(300, 30)), pick(noise(9, 2.5))

rings = 0.5 + 0.5 * np.sin(2 * np.pi * (inside * (2.6 + rng.random(PLANKS)[plank] * 2.2) + bend * 0.62 + rng.random(PLANKS)[plank]))
tone = 0.46 + 0.2 * (rings - 0.5) + 0.1 * fibre * 0.6 + 0.07 * cloud + (rng.random(PLANKS)[plank] - 0.5) * 0.2
tone -= 0.13 * np.clip(pore - 1.5, 0, 1.2)
edge = np.minimum(inside, 1 - inside) * N / PLANKS
tone -= 0.42 * np.exp(-((edge / 1.3) ** 2)) + 0.06 * np.exp(-((edge / 7) ** 2))

stops = np.array([[0x3f, 0x24, 0x17], [0x7a, 0x4a, 0x2d], [0xa8, 0x6c, 0x43]]) / 255
t = np.clip(tone, 0, 1)[..., None] * 2
rgb = np.where(t < 1, stops[0] + (stops[1] - stops[0]) * t, stops[1] + (stops[2] - stops[1]) * (t - 1))
im = bpy.data.images.new("wood", N, N, alpha=False)
im.pixels.foreach_set(np.concatenate([rgb, np.ones((N, N, 1))], -1).astype(np.float32).ravel())
im.file_format, im.filepath_raw = "WEBP", OUT
im.save(quality=62)
print("saved", OUT, os.path.getsize(OUT) // 1024, "KB")
