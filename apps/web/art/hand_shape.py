"""A left hand holding cards, palm towards the player. Origin: middle of the bottom edge of the front card.
x right, y up, z towards the player; the cards are in the plane z = 0."""
from sdf import ball, bump, cone, along, ellipsoid, frame, np, smax, smin, unit, v

# Thumb, over the front of the cards
CMC, MCP, IP, TIP = v(-15, -74, -6), v(-35, -36, 11), v(-22, 0, 18.5), v(-6, 21, 11.2)
THUMB = frame(TIP - IP, v(-0.22, 0.1, 1))
NAIL_AT = 1.5

# Knuckle, middle joints and tip of each finger, behind the cards
FINGERS = [
    ([v(-20, -8, -28), v(-19, 35, -27), v(-12, 54, -15), v(-7, 62, -9)], [10.9, 9.8, 8.6, 7.7]),
    ([v(1, -3, -29), v(3, 44, -28), v(10, 62, -15), v(15, 71, -9)], [11.0, 9.8, 8.6, 7.7]),
    ([v(22, -9, -28), v(24.5, 34, -27), v(32, 51, -15), v(37, 59, -9)], [10.4, 9.3, 8.2, 7.3]),
    ([v(40, -21, -24), v(45, 11, -23), v(51, 25, -13), v(55, 32, -8)], [9.2, 8.2, 7.2, 6.5]),
]


def chain(p, points, radii, k=3.0):
    d = None
    for a, b, ra, rb in zip(points, points[1:], radii, radii[1:]):
        c = cone(p, a, b, ra, rb)
        d = c if d is None else smin(d, c, k)
    return d


def palm(p):
    slab = np.abs(p - v(8, -46, -22)) - v(24, 30, 6)
    d = np.linalg.norm(np.maximum(slab, 0), axis=1) + np.minimum(slab.max(axis=1), 0) - 13
    wrist = smin(cone(p, v(-4, -96, -16), v(-10, -190, -14), 19, 25), cone(p, v(17, -96, -18), v(15, -190, -18), 18, 24), 12)
    d = smin(d, wrist, 22)
    d = smin(d, ellipsoid(p, v(30, -62, -12), v(15, 31, 13), np.eye(3)), 12)
    for points, radii in FINGERS:
        d = smin(d, ball(p, points[0] + v(0, -7, 9), radii[0] * 0.86), 9)
    return smax(d, -ball(p, v(7, -34, 52), 60), 14)


def thumb(p):
    d = chain(p, [CMC, MCP, IP, TIP], [15.5, 12.6, 10.4, 8.7], 5)
    muscle = frame(MCP - CMC, v(0.2, 0, 1))
    d = smin(d, ellipsoid(p, (CMC + MCP) / 2 + v(4, -2, 1), v(27, 15.5, 14), muscle), 10)
    return smin(d, ball(p, IP + v(0, 0, 0.6), 10.6), 4)


def nail_plate(p):
    """The nail, and how far outside its outline each point is (seen from above)."""
    q = (p - (TIP + THUMB[0] * NAIL_AT)) @ THUMB.T
    u, a, n = q[:, 0], q[:, 1], q[:, 2]
    r = np.hypot(a, n + 0.0)
    turn = np.arctan2(a, n)
    corner = np.where(u > 0, 5.2, 4.2)
    box = np.stack([np.abs(u) - (7.2 - corner), np.abs(turn * 8.6) - (6.9 - corner)], 1)
    outline = np.linalg.norm(np.maximum(box, 0), axis=1) + np.minimum(box.max(axis=1), 0) - corner
    # Fingers get thinner towards the tip, nails less so
    top = 8.75 - 0.045 * (u + 4) - 0.011 * np.maximum(u - 1, 0) ** 2
    return smax(np.abs(r - top + 0.15) - 0.75, outline, 0.8), outline


def skin(p):
    body = palm(p)
    fingers = np.min([chain(p, *finger) for finger in FINGERS], axis=0)
    d = smin(body, fingers, 9)
    t = thumb(p)
    d = smin(d, t, 13)

    # The fold around the nail
    _, outline = nail_plate(p)
    q = (p - TIP) @ THUMB.T
    top = q[:, 2] > 0
    d = d - np.where(top, 0.75 * bump(outline - 1.5, 1.5) * (q[:, 0] < 6), 0)
    d = d + np.where(top, 0.5 * (outline < 0), 0)

    # Wrinkles over the thumb joint
    q = (p - IP) @ frame(TIP - MCP, v(-0.22, 0.1, 1)).T
    back = np.clip(q[:, 2] / 8, 0, 1) * bump(q[:, 1], 7.5)
    for at, deep in ((-4.4, 0.35), (-2.2, 0.6), (0.2, 0.8), (2.5, 0.55), (4.6, 0.3)):
        d = d + deep * back * bump(q[:, 0] - at + 0.02 * q[:, 1] ** 2, 0.55)

    # Lines of the palm
    for line in (
        [v(-14, -16, -10), v(-3, -30, -10), v(4, -52, -9), v(2, -76, -6)],
        [v(-20, -12, -14), v(4, -20, -14), v(28, -34, -12), v(42, -42, -8)],
        [v(50, -30, -12), v(30, -22, -15), v(12, -12, -16), v(4, -4, -18)],
    ):
        near = np.min([along(p, a, b)[1] for a, b in zip(line, line[1:])], axis=0)
        d = d + 0.5 * bump(near, 1.8) * (t > 1.5)
    # Creases where the fingers bend
    for points, radii in FINGERS:
        for joint, before, after in ((points[1], points[0], points[2]), (points[2], points[1], points[3])):
            axis = unit(unit(joint - before) + unit(after - joint))
            q = (p - joint) @ axis
            near = bump(np.linalg.norm(p - joint, axis=1), 13) * (p[:, 2] > joint[2] + 2)
            d = d + 0.55 * near * (bump(q - 1.2, 0.6) + 0.8 * bump(q + 1.2, 0.6))
    return d


def shape(p):
    return np.minimum(skin(p), nail_plate(p)[0])


def paint(p):
    """Per vertex: nail or not, nail's outer edge, and how red the skin is."""
    plate, outline = nail_plate(p)
    nail = np.clip((skin(p) - plate) / 0.12 + 0.5, 0, 1)
    u = ((p - TIP) @ THUMB.T)[:, 0]
    edge = np.clip((u - NAIL_AT - 5.6 + 0.02 * ((p - TIP) @ THUMB.T)[:, 1] ** 2) / 0.5, 0, 1) * nail
    red = 0.75 * bump(np.linalg.norm(p - IP, axis=1), 13) + 0.9 * bump(np.linalg.norm(p - TIP - THUMB[0] * 5, axis=1), 12)
    for points, _ in FINGERS:
        red = red + 0.9 * bump(np.linalg.norm(p - points[-1], axis=1), 13) + 0.4 * bump(np.linalg.norm(p - points[0], axis=1), 12)
    red = red + 0.35 * bump(np.linalg.norm(p - v(-22, -56, 6), axis=1), 26) + 0.4 * bump(np.linalg.norm(p - v(36, -60, -4), axis=1), 26)
    return nail, edge, np.clip(red, 0, 1)
