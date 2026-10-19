#!/usr/bin/env python3
"""Probe pitch detection on a few drills and write overlay images."""

from pathlib import Path

from PIL import Image, ImageDraw

SAMPLES = [
    "arrival-activities-team-tag/1.png",
    "game-related-practice-build-or-break/1.png",
    "advanced-game-related-practice-007-shoot-to-kill/1.png",
    "advanced-game-related-practice-diamond-gate/1.png",
    "arrival-activities-handall-endzones/1.png",
    "game-related-practice-diamonds/1.png",
    "advanced-game-related-practice-driving-school/1.png",
    "arrival-activities-football-tennis/1.png",
]

OUT = Path("/tmp/pitch-probes")
ROOT = Path("/workspace/public/drills")


def classify(r, g, b):
    mx, mn = max(r, g, b), min(r, g, b)
    sat = mx - mn
    if g > 90 and g > r + 25 and g > b + 15 and sat > 30:
        return "green"
    if sat < 28:
        if mx > 210:
            return "white"
        if 90 < mx < 190:
            return "gray"
        if mx < 70:
            return "black"
        return "gray"
    # hue
    if r >= g and r >= b:
        hue = (g - b) / (sat or 1)
        hue = hue % 6
    elif g >= r and g >= b:
        hue = (b - r) / (sat or 1) + 2
    else:
        hue = (r - g) / (sat or 1) + 4
    hue *= 60
    if hue < 0:
        hue += 360
    if 15 <= hue < 45 and r > 160 and g > 80:
        return "orange"
    if hue < 18 or hue >= 345:
        return "red"
    if 18 <= hue < 45:
        return "orange"
    if 45 <= hue < 70:
        return "yellow"
    if 70 <= hue < 170:
        return "green"
    if 170 <= hue < 250:
        return "blue"
    if 250 <= hue < 320:
        return "purple"
    return "red"


def flood(mask, x, y, seen):
    h, w = len(mask), len(mask[0])
    stack = [(x, y)]
    cells = []
    while stack:
        cx, cy = stack.pop()
        if cx < 0 or cy < 0 or cx >= w or cy >= h or seen[cy][cx] or not mask[cy][cx]:
            continue
        seen[cy][cx] = True
        cells.append((cx, cy))
        stack.extend(((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)))
    return cells


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for rel in SAMPLES:
        path = ROOT / rel
        im = Image.open(path).convert("RGB")
        w, h = im.size
        pix = im.load()
        green = [[False] * w for _ in range(h)]
        colors = [[None] * w for _ in range(h)]
        for y in range(h):
            for x in range(w):
                kind = classify(*pix[x, y])
                colors[y][x] = kind
                if kind == "green":
                    green[y][x] = True
        seen = [[False] * w for _ in range(h)]
        regions = []
        for y in range(0, h, 2):
            for x in range(0, w, 2):
                if green[y][x] and not seen[y][x]:
                    cells = flood(green, x, y, seen)
                    if len(cells) > 800:
                        regions.append(cells)
        if not regions:
            print(rel, "NO GREEN")
            continue
        cells = max(regions, key=len)
        xs = [c[0] for c in cells]
        ys = [c[1] for c in cells]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        # diamond?
        corners = [
            colors[y0 + 2][x0 + 2] if y0 + 2 < h and x0 + 2 < w else None,
            colors[y0 + 2][x1 - 2] if y0 + 2 < h else None,
            colors[y1 - 2][x0 + 2] if y1 - 2 >= 0 else None,
            colors[y1 - 2][x1 - 2] if y1 > 2 else None,
        ]
        mids = [
            colors[(y0 + y1) // 2][x0 + 4],
            colors[(y0 + y1) // 2][x1 - 4],
            colors[y0 + 4][(x0 + x1) // 2],
            colors[y1 - 4][(x0 + x1) // 2],
        ]
        diamond = all(c != "green" for c in corners) and sum(m == "green" for m in mids) >= 3
        inside = set(cells)
        # non-green components inside pitch bbox, near green
        interest = [[False] * w for _ in range(h)]
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if (x, y) in inside:
                    continue
                # only pixels surrounded by the pitch: within bbox and not white margin
                if colors[y][x] not in ("white",):
                    interest[y][x] = True
        seen2 = [[False] * w for _ in range(h)]
        blobs = []
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if interest[y][x] and not seen2[y][x]:
                    comp = flood(interest, x, y, seen2)
                    if 12 < len(comp) < 8000:
                        blobs.append(comp)
        draw = im.copy()
        d = ImageDraw.Draw(draw)
        d.rectangle([x0, y0, x1, y1], outline="magenta", width=2)
        print(f"\n{rel} pitch {x1-x0}x{y1-y0} diamond={diamond} blobs={len(blobs)}")
        for comp in blobs:
            bx = [p[0] for p in comp]
            by = [p[1] for p in comp]
            bw, bh = max(bx) - min(bx) + 1, max(by) - min(by) + 1
            cx, cy = sum(bx) / len(comp), sum(by) / len(comp)
            votes = {}
            for px, py in comp[::3]:
                votes[colors[py][px]] = votes.get(colors[py][px], 0) + 1
            kind = max(votes, key=votes.get)
            aspect = bw / max(bh, 1)
            print(f"  {kind:7} n={len(comp):4} {bw:3}x{bh:<3} aspect={aspect:.2f} @ {cx:.0f},{cy:.0f}")
            d.ellipse([min(bx) - 1, min(by) - 1, max(bx) + 1, max(by) + 1], outline="white", width=1)
        out = OUT / rel.replace("/", "_")
        draw.save(out)
        print("  wrote", out)


if __name__ == "__main__":
    main()
