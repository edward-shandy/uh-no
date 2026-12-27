"""Signed distance shapes with numpy, and a mesh from them with OpenVDB. Millimetres."""
import numpy as np
import openvdb

F = np.float32


def v(*a):
    return np.array(a, F)


def unit(a):
    a = np.asarray(a, F)
    return a / np.linalg.norm(a)


def along(p, a, b):
    """How far along a..b each point is (0..1), and its distance to that axis."""
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return t, np.linalg.norm(p - (a + t[:, None] * ab), axis=1)


def cone(p, a, b, ra, rb):
    t, d = along(p, a, b)
    return d - (ra + t * (rb - ra))


def ball(p, c, r):
    return np.linalg.norm(p - c, axis=1) - r


def ellipsoid(p, c, r, axes=None):
    q = p - c
    if axes is not None:
        q = q @ np.asarray(axes, F).T
    k0 = np.linalg.norm(q / r, axis=1)
    k1 = np.linalg.norm(q / (np.asarray(r, F) ** 2), axis=1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def frame(axis, facing):
    """Rows: along the axis, across, and out towards `facing`."""
    u = unit(axis)
    n = facing - (facing @ u) * u
    n = unit(n)
    return np.stack([u, np.cross(n, u), n]).astype(F)


def bump(x, width):
    return np.exp(-((x / width) ** 2))


def mesh(shape, low, high, step):
    """Vertices and quads of shape(p) = 0. Only blocks near the surface are worked out in full."""
    low, high = np.asarray(low, F), np.asarray(high, F)
    B = 16
    blocks = np.ceil((high - low) / (step * B)).astype(int)
    size = blocks * B
    idx = np.stack(np.meshgrid(*[np.arange(n) for n in blocks], indexing="ij"), -1).reshape(-1, 3)
    centres = low + (idx * B + (B - 1) / 2).astype(F) * step
    d = shape(centres)
    near = np.abs(d) < step * B * 0.87 * 1.6 + 2
    grid = np.repeat(np.repeat(np.repeat(d.reshape(blocks), B, 0), B, 1), B, 2).astype(F)
    cell = np.stack(np.meshgrid(*[np.arange(B)] * 3, indexing="ij"), -1).reshape(-1, 3)
    for part in np.array_split(idx[near], max(1, near.sum() // 120)):
        at = (part[:, None, :] * B + cell[None]).reshape(-1, 3)
        grid[at[:, 0], at[:, 1], at[:, 2]] = shape(low + at.astype(F) * step)
    g = openvdb.FloatGrid(float(step * 4))
    g.copyFromArray(np.clip(grid, -step * 4, step * 4))
    points, quads = g.convertToQuads(isovalue=0.0)
    print(f"mesh {size} blocks {near.sum()}/{len(idx)} verts {len(points)}")
    return low + points.astype(F) * step, quads
