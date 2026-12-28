"""Stops the render if any card would go through the hand. With more than 15 cards their lowest corners rest on the soft skin
between thumb and index finger, as real cards do, so that is as far as this looks."""
import numpy as np
from mathutils.bvhtree import BVHTree

# The same fan as src/client/hand/fan.ts, with cards 62 mm wide and 0.25 mm thick
WIDTH, PINCH, STRIP, STRIP_AT, MAX_STEP, MAX_SPREAD = 62, 0.25, 0.17, 1.1, 18, 104
# The thumb and index finger press this deep into the cards around the pinch point
PRESSED = 14


def check(points, faces):
    hand = BVHTree.FromPolygons(points.tolist(), faces.tolist())
    across, up = np.meshgrid(np.arange(-31, 31.1, 2), np.arange(0, 60, 2))
    rows, columns = across.shape
    corner = 8
    inside = np.maximum(np.abs(across) - 31 + corner, 0) ** 2 + np.maximum(corner - up, 0) ** 2 <= corner ** 2
    for count in range(1, 16):
        step = min(MAX_STEP, MAX_SPREAD / max(count - 1, 1))
        pivot = max(STRIP / np.radians(step) - STRIP_AT, -PINCH) * WIDTH
        for i in range(count):
            turn = np.radians((i - (count - 1) / 2) * step)
            y = up + pivot
            card = np.stack([
                across * np.cos(turn) + y * np.sin(turn),
                y * np.cos(turn) - across * np.sin(turn) - pivot - PINCH * WIDTH,
                np.full_like(y, -0.25 * (count - 1 - i)),
            ], -1)
            free = inside & (np.linalg.norm(card[..., :2], axis=-1) > PRESSED)
            squares = [[r * columns + c, r * columns + c + 1, (r + 1) * columns + c + 1, (r + 1) * columns + c]
                       for r in range(rows - 1) for c in range(columns - 1) if free[r:r + 2, c:c + 2].all()]
            card = card.reshape(-1, 3)
            hits = BVHTree.FromPolygons(card.tolist(), squares).overlap(hand)
            if hits:
                raise SystemExit(f"card {i + 1} of {count} goes through the hand at {card[squares[hits[0][0]][0]].round(1)}")
