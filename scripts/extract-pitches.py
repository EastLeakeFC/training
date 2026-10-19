#!/usr/bin/env python3
"""Turn spreadsheet pitch images into marker layouts and a cropped trace."""

import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path("/workspace/public/drills")
OUT = Path("/tmp/pitch-detect.json")

BIB_HUE = (
    ("red", 345, 360),
    ("red", 0, 16),
    ("orange", 16, 42),
    ("yellow", 42, 70),
    ("green", 70, 165),
    ("blue", 165, 255),
    ("purple", 255, 330),
)


def hue_image(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    arr = rgb.astype(np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    mx = arr.max(axis=2)
    mn = arr.min(axis=2)
    sat = mx - mn
    hue = np.zeros(mx.shape, dtype=np.float32)
    mask = sat > 0
    rmax = mask & (mx == r)
    gmax = mask & (mx == g)
    bmax = mask & (mx == b)
    hue[rmax] = ((g[rmax] - b[rmax]) / sat[rmax]) % 6
    hue[gmax] = (b[gmax] - r[gmax]) / sat[gmax] + 2
    hue[bmax] = (r[bmax] - g[bmax]) / sat[bmax] + 4
    return hue * 60, sat, mx


def name_color(h: float, s: float, v: float) -> str:
    if s < 35:
        if v > 200:
            return "white"
        if v < 70:
            return "black"
        return "gray"
    hh = h % 360
    for name, lo, hi in BIB_HUE:
        if lo <= hh < hi:
            return name
    return "red"


def components(mask: np.ndarray, min_px: int):
    labeled, count = ndimage.label(mask)
    found = []
    for index in range(1, count + 1):
        ys, xs = np.where(labeled == index)
        if xs.size < min_px:
            continue
        found.append((xs, ys))
    return found


def bbox(xs, ys):
    return int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())


def analyse(path: Path) -> dict | None:
    rgb = np.array(Image.open(path).convert("RGB"))
    height, width = rgb.shape[:2]
    hue, sat, mx = hue_image(rgb)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    pitch_green = (g > 145) & (g.astype(int) > r.astype(int) + 30) & (g.astype(int) > b.astype(int) + 18)
    if pitch_green.sum() < 2500:
        return None
    closed = ndimage.binary_closing(pitch_green, iterations=3)
    labeled, count = ndimage.label(closed)
    if count == 0:
        return None
    sizes = ndimage.sum(pitch_green, labeled, range(1, count + 1))
    region = labeled == (int(np.argmax(sizes)) + 1)
    ys, xs = np.where(region)
    x0, x1, y0, y1 = bbox(xs, ys)
    pw, ph = x1 - x0 + 1, y1 - y0 + 1
    if pw < 40 or ph < 40:
        return None

    def patch_green(px, py, size):
        xa, xb = max(0, px), min(width, px + size)
        ya, yb = max(0, py), min(height, py + size)
        if xa >= xb or ya >= yb:
            return 0
        return float(region[ya:yb, xa:xb].mean())

    corner = int(min(pw, ph) * 0.12)
    corners = [
        patch_green(x0, y0, corner),
        patch_green(x1 - corner, y0, corner),
        patch_green(x0, y1 - corner, corner),
        patch_green(x1 - corner, y1 - corner, corner),
    ]
    mids = [
        patch_green(x0 + pw // 2 - corner // 2, y0, corner),
        patch_green(x0 + pw // 2 - corner // 2, y1 - corner, corner),
        patch_green(x0, y0 + ph // 2 - corner // 2, corner),
        patch_green(x1 - corner, y0 + ph // 2 - corner // 2, corner),
    ]
    fill = float(region[y0 : y1 + 1, x0 : x1 + 1].mean())
    diamond = fill < 0.62 and max(corners) < 0.25 and min(mids) > 0.4

    inside = np.zeros_like(region)
    inside[y0 : y1 + 1, x0 : x1 + 1] = True
    # Keep markers that sit on the grass, with a little bleed past the edge.
    near = ndimage.binary_dilation(region, iterations=14)

    marker_green = (g > 70) & (g < 150) & (g.astype(int) > r.astype(int) + 12) & (sat > 45) & ~pitch_green
    colored = (sat > 55) & (mx > 70) & ~pitch_green
    interesting = (colored | marker_green | ((mx < 55) & (sat < 40))) & near & inside

    pitch_area = pw * ph
    players = []
    balls = []
    outline_zones = []
    for xs, ys in components(interesting, 12):
        bx0, bx1, by0, by1 = bbox(xs, ys)
        bw, bh = bx1 - bx0 + 1, by1 - by0 + 1
        area = int(xs.size)
        aspect = bw / max(bh, 1)
        density = area / max(bw * bh, 1)
        share = area / pitch_area
        cx = float(xs.mean())
        cy = float(ys.mean())
        sample = rgb[ys[::2], xs[::2]]
        sh, ss, sv = hue_image(sample.reshape(-1, 1, 3))
        color = name_color(float(np.median(sh)), float(np.median(ss)), float(np.median(sv)))
        if color == "gray":
            continue
        # A coloured square outline is a zone, not a player.
        if density < 0.4 and min(bw, bh) >= 36 and bw < pw * 0.55 and bh < ph * 0.55:
            outline_zones.append((bx0, by0, bw, bh, area))
            continue
        if not (0.55 <= aspect <= 1.85):
            continue
        if color == "white":
            continue
        if color == "black" and 8 <= area <= 80:
            balls.append((cx, cy, area))
            continue
        if color == "green" and area < 30:
            continue
        if 12 <= area <= pitch_area * 0.02:
            players.append((cx, cy, color, area))

    def dedupe(points, gap):
        kept = []
        for point in sorted(points, key=lambda item: -item[-1]):
            if any(abs(point[0] - other[0]) < gap and abs(point[1] - other[1]) < gap for other in kept):
                continue
            kept.append(point)
        return kept

    players = dedupe(players, max(8, min(pw, ph) * 0.018))
    balls = [
        ball
        for ball in balls
        if not any(abs(ball[0] - player[0]) < 14 and abs(ball[1] - player[1]) < 14 for player in players)
    ]

    gray = (sat < 32) & (mx > 105) & (mx < 205) & near & inside
    goals = []
    for xs, ys in components(ndimage.binary_dilation(gray, iterations=2), 80):
        bx0, bx1, by0, by1 = bbox(xs, ys)
        bw, bh = bx1 - bx0 + 1, by1 - by0 + 1
        aspect = bw / max(bh, 1)
        if min(bw, bh) < 8:
            continue
        if not (aspect < 0.45 or aspect > 2.2):
            continue
        if xs.size < pitch_area * 0.004:
            continue
        goals.append((bx0, by0, bw, bh))

    black = (mx < 55) & (sat < 50) & inside & ~region
    zones = list(outline_zones)
    lines = []
    dilated = ndimage.binary_dilation(black, iterations=4)
    for xs, ys in components(dilated, 40):
        bx0, bx1, by0, by1 = bbox(xs, ys)
        bw, bh = bx1 - bx0 + 1, by1 - by0 + 1
        density = float(black[by0 : by1 + 1, bx0 : bx1 + 1].mean())
        if bw > pw * 0.15 and bh > ph * 0.08 and 0.2 < bw / bh < 5 and density < 0.2:
            zones.append((bx0, by0, bw, bh, int(xs.size)))

    def overlaps(left, right) -> bool:
        ax, ay, aw, ah = left[:4]
        bx, by, bw, bh = right[:4]
        ix = max(0, min(ax + aw, bx + bw) - max(ax, bx))
        iy = max(0, min(ay + ah, by + bh) - max(ay, by))
        inter = ix * iy
        return inter > 0.55 * min(aw * ah, bw * bh)

    kept_zones = []
    for zone in sorted(zones, key=lambda item: item[2] * item[3]):
        if any(overlaps(zone, other) for other in kept_zones):
            continue
        if zone[2] > pw * 0.92 and zone[3] > ph * 0.92:
            continue
        kept_zones.append(zone)
    zones = kept_zones

    if len(players) < 2 and not goals:
        return None

    def nx(x):
        return round((x - x0) / pw * 100, 1)

    def ny(y):
        return round((y - y0) / ph * 100, 1)

    items = []
    for index, (cx, cy, color, _area) in enumerate(players):
        items.append({"id": f"p{index}", "type": "player", "x": nx(cx), "y": ny(cy), "color": color})
    for index, (cx, cy, _area) in enumerate(balls):
        items.append({"id": f"b{index}", "type": "ball", "x": nx(cx), "y": ny(cy)})
    for index, (gx, gy, gw, gh) in enumerate(goals):
        items.append(
            {
                "id": f"g{index}",
                "type": "goal",
                "x": nx(gx),
                "y": ny(gy),
                "w": round(gw / pw * 100, 1),
                "h": round(gh / ph * 100, 1),
            }
        )
    for index, zone in enumerate(zones):
        zx, zy, zw, zh = zone[:4]
        items.append(
            {
                "id": f"z{index}",
                "type": "zone",
                "x": nx(zx),
                "y": ny(zy),
                "w": round(zw / pw * 100, 1),
                "h": round(zh / ph * 100, 1),
            }
        )
    for index, (lx, ly, lx2, ly2) in enumerate(lines):
        items.append(
            {"id": f"l{index}", "type": "line", "x": nx(lx), "y": ny(ly), "x2": nx(lx2), "y2": ny(ly2)}
        )

    pad = 6
    slug = path.parent.name
    return {
        "file": path.name,
        "shape": "diamond" if diamond else "rect",
        "box": [x0, y0, x1, y1],
        "crop": [max(0, x0 - pad), max(0, y0 - pad), min(width, x1 + pad), min(height, y1 + pad)],
        "width": width,
        "height": height,
        "items": items,
        "players": len(players),
        "trace": f"/drills/{slug}/pitch.png",
    }


def pitch_area(found: dict) -> int:
    x0, y0, x1, y1 = found["box"]
    return (x1 - x0 + 1) * (y1 - y0 + 1)


def prefer(found: dict, current: dict | None) -> bool:
    if current is None:
        return True
    if found["players"] != current["players"]:
        return found["players"] > current["players"]
    # Same headcount: keep the larger diagram, not a second thumbnail of it.
    return pitch_area(found) > pitch_area(current)


def main():
    result = {}
    images = sorted(ROOT.glob("*/*.png"))
    images = [path for path in images if path.name != "pitch.png"]
    for index, path in enumerate(images):
        slug = path.parent.name
        try:
            found = analyse(path)
        except Exception as error:
            print("fail", path, error)
            continue
        if not found:
            continue
        if not prefer(found, result.get(slug)):
            continue
        crop_box = found.pop("crop")
        result[slug] = found
        Image.open(path).convert("RGB").crop(tuple(crop_box)).save(path.parent / "pitch.png")
        if index % 20 == 0:
            print(index, slug, found["players"], "players")
    OUT.write_text(json.dumps(result))
    print("pitches", len(result), "of", len({p.parent.name for p in images}))


if __name__ == "__main__":
    main()
