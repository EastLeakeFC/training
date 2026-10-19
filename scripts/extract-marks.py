#!/usr/bin/env python3
"""Add cones and movement arrows from each pitch crop to src/data/layouts.json.

Runs after extract-pitches.py. Uses the crop in public/drills/<slug>/pitch.png and
the same pitch box as the player pass, so coordinates line up.

- Pass arrows on the sheets are solid steel blue, runs are dashed, dribbles are
  a dashed wave. Each arrow is fitted as a straight segment from tail to head.
- Cones are small white triangles on the grass.
- Steel-blue arrow pixels that the player pass mistook for blue bibs are removed.
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

REPO = Path(__file__).resolve().parent.parent
DRILLS = REPO / "public" / "drills"
LAYOUTS = REPO / "src" / "data" / "layouts.json"


def hsv(rgb):
    arr = rgb.astype(np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    mx, mn = arr.max(axis=-1), arr.min(axis=-1)
    sat = mx - mn
    hue = np.zeros(mx.shape, np.float32)
    m = sat > 0
    for chan, base, a, c in ((r, 0, g, b), (g, 2, b, r), (b, 4, r, g)):
        sel = m & (mx == chan)
        hue[sel] = ((a[sel] - c[sel]) / sat[sel] + base) % 6
    return hue * 60, sat, mx


def pitch_box(rgb):
    r, g, b = (rgb[..., i].astype(int) for i in range(3))
    green = (g > 145) & (g > r + 30) & (g > b + 18)
    labeled, count = ndimage.label(ndimage.binary_closing(green, iterations=3))
    if not count:
        return None, green
    sizes = ndimage.sum(green, labeled, range(1, count + 1))
    region = labeled == int(np.argmax(sizes)) + 1
    ys, xs = np.where(region)
    return (xs.min(), ys.min(), xs.max() - xs.min() + 1, ys.max() - ys.min() + 1), green


def arrow_mask(rgb):
    hue, sat, mx = hsv(rgb)
    b = rgb[..., 2].astype(int)
    return (hue >= 195) & (hue <= 235) & (sat >= 55) & (sat < 145) & (b >= 140) & (b <= 225)


def fit_arrow(xs, ys, raw):
    pts = np.stack([xs, ys], 1).astype(np.float32)
    centre = pts.mean(0)
    _, _, vt = np.linalg.svd(pts - centre, full_matrices=False)
    axis, normal = vt[0], vt[1]
    t = (pts - centre) @ axis
    n = (pts - centre) @ normal
    lo, hi = float(t.min()), float(t.max())
    length = hi - lo
    if length < 22:
        return None
    # Arrowhead end is the wider one.
    k = max(4.0, length * 0.12)
    spread_lo = float(np.ptp(n[t < lo + k])) if (t < lo + k).any() else 0
    spread_hi = float(np.ptp(n[t > hi - k])) if (t > hi - k).any() else 0
    if spread_hi >= spread_lo:
        tail, head = centre + axis * lo, centre + axis * hi
    else:
        tail, head = centre + axis * hi, centre + axis * lo
    # Solid vs dashed: how much of the length the raw stroke covers.
    rp = np.stack(np.where(raw)[::-1], 1).astype(np.float32)
    rt = (rp - centre) @ axis
    bins = np.zeros(int(length) + 1, bool)
    idx = np.clip((rt - lo).astype(int), 0, len(bins) - 1)
    bins[idx] = True
    body = (t > lo + k) & (t < hi - k)
    wobble = float(np.std(n[body])) if body.sum() > 10 else 0.0
    # A pass is one unbroken stroke (shaft plus head); runs and dribbles are dashed.
    _, pieces = ndimage.label(raw)
    if pieces <= 2:
        kind = "pass"
    elif wobble > 2.6 and length > 40:
        kind = "dribble"
    else:
        kind = "run"
    head_ratio = (max(spread_lo, spread_hi) + 1) / (min(spread_lo, spread_hi) + 1)
    return tail, head, kind, length, head_ratio, float(np.ptp(n[body])) if body.any() else 0.0


def analyse(slug, layout):
    path = DRILLS / slug / "pitch.png"
    if not path.exists() or not layout.get("pitch"):
        return None
    rgb = np.array(Image.open(path).convert("RGB"))
    box, green = pitch_box(rgb)
    if box is None:
        return None
    x0, y0, pw, ph = box
    h, w = green.shape
    # Only the saturated PowerPoint pitches use the steel-blue arrow and white
    # cone conventions. Pastel pitches draw boxes and markers in similar colours.
    if float(np.median(rgb[..., 0][green])) > 90:
        return None
    inside = np.zeros_like(green)
    inside[y0 : y0 + ph, x0 : x0 + pw] = True

    def nx(x):
        return round(float((x - x0) / pw * 100), 1)

    def ny(y):
        return round(float((y - y0) / ph * 100), 1)

    hue, sat, mx = hsv(rgb)
    amask = arrow_mask(rgb) & inside

    # Drop "blue players" that sit on steel-blue arrow strokes.
    kept = []
    removed = 0
    for item in layout["items"]:
        if item["type"] == "player" and item.get("color") == "blue":
            px = int(x0 + item["x"] / 100 * pw)
            py = int(y0 + item["y"] / 100 * ph)
            ya, yb, xa, xb = max(0, py - 4), min(h, py + 5), max(0, px - 4), min(w, px + 5)
            patch_sat = sat[ya:yb, xa:xb]
            bright_blue = ((hue[ya:yb, xa:xb] > 195) & (hue[ya:yb, xa:xb] < 240) & (patch_sat >= 150)).sum()
            if bright_blue < 6 and amask[ya:yb, xa:xb].sum() >= 3:
                item = dict(item, _suspect=True)
        kept.append(item)

    lines = []
    # Channel and wall lines run most of the way across the pitch; take them out first.
    for axis_index, span, size in ((1, pw, ph), (0, ph, pw)):
        counts = amask.sum(axis=axis_index)
        hits = np.where(counts > span * 0.45)[0]
        for group in np.split(hits, np.where(np.diff(hits) > 2)[0] + 1):
            if group.size == 0:
                continue
            lo, hi = int(group.min()), int(group.max())
            band = amask[lo : hi + 1, :] if axis_index == 1 else amask[:, lo : hi + 1]
            along = np.where(band.any(axis=0 if axis_index == 1 else 1))[0]
            mid = (lo + hi) / 2
            a0, a1 = int(along.min()), int(along.max())
            run = band.any(axis=0 if axis_index == 1 else 1)[a0 : a1 + 1]
            dashed = bool(run.mean() < 0.85)
            if axis_index == 1:
                lines.append({"type": "line", "x": nx(a0), "y": ny(mid), "x2": nx(a1), "y2": ny(mid), "tone": "blue", "dashed": dashed})
                amask[max(0, lo - 2) : hi + 3, :] = False
            else:
                lines.append({"type": "line", "x": nx(mid), "y": ny(a0), "x2": nx(mid), "y2": ny(a1), "tone": "blue", "dashed": dashed})
                amask[:, max(0, lo - 2) : hi + 3] = False
    for index, line in enumerate(lines):
        line["id"] = f"l{index}"

    arrows = []
    grouped, count = ndimage.label(ndimage.binary_dilation(amask, iterations=4))
    for index in range(1, count + 1):
        comp = grouped == index
        raw = comp & amask
        ys, xs = np.where(raw)
        if xs.size < 18:
            continue
        found = fit_arrow(xs, ys, raw)
        if not found:
            continue
        tail, head, kind = found[:3]
        arrows.append(
            {
                "id": f"a{len(arrows)}",
                "type": "arrow",
                "x": nx(tail[0]),
                "y": ny(tail[1]),
                "x2": nx(head[0]),
                "y2": ny(head[1]),
                "kind": kind,
                "tone": "blue",
            }
        )

    # Black arrows: thin dark strokes with a clear head.
    dark_stroke = (mx < 60) & (sat < 50) & inside & ~green
    black_boxes = []
    grouped, count = ndimage.label(ndimage.binary_dilation(dark_stroke, iterations=2))
    for index, sl in enumerate(ndimage.find_objects(grouped), 1):
        comp = grouped == index
        raw = comp & dark_stroke
        ys, xs = np.where(raw)
        if xs.size < 15:
            continue
        found = fit_arrow(xs, ys, raw)
        if not found:
            continue
        tail, head, kind, length, head_ratio, body_ptp = found
        if length < min(pw, ph) * 0.1 or head_ratio < 1.8 or body_ptp > max(6.0, length * 0.08):
            continue
        black_boxes.append((xs.min(), ys.min(), xs.max(), ys.max()))
        arrows.append(
            {
                "id": f"a{len(arrows)}",
                "type": "arrow",
                "x": nx(tail[0]),
                "y": ny(tail[1]),
                "x2": nx(head[0]),
                "y2": ny(head[1]),
                "kind": kind,
                "tone": "dark",
            }
        )

    # The player pass boxed some black arrows as zones; drop those.
    def zone_is_arrow(item):
        if item["type"] != "zone":
            return False
        zx0 = x0 + item["x"] / 100 * pw
        zy0 = y0 + item["y"] / 100 * ph
        zx1 = zx0 + item["w"] / 100 * pw
        zy1 = zy0 + item["h"] / 100 * ph
        for bx0, by0, bx1, by1 in black_boxes:
            ix = max(0, min(zx1, bx1) - max(zx0, bx0))
            iy = max(0, min(zy1, by1) - max(zy0, by0))
            inter = ix * iy
            # Mutual overlap: the zone is the arrow's own bounding box.
            if inter > 0.6 * (zx1 - zx0) * (zy1 - zy0) and inter > 0.5 * max(1.0, (bx1 - bx0) * (by1 - by0)):
                return True
        return False

    for arrow in arrows:
        if arrow["tone"] != "blue":
            continue
        ax0, ax1 = sorted((x0 + arrow["x"] / 100 * pw, x0 + arrow["x2"] / 100 * pw))
        ay0, ay1 = sorted((y0 + arrow["y"] / 100 * ph, y0 + arrow["y2"] / 100 * ph))
        black_boxes.append((ax0 - 3, ay0 - 3, ax1 + 3, ay1 + 3))
    kept = [item for item in kept if not zone_is_arrow(item)]

    white = (sat < 40) & (mx > 215) & inside
    cluster, ccount = ndimage.label(ndimage.binary_dilation(white, iterations=4))
    wide = np.zeros(ccount + 1, bool)
    for sl_index, sl in enumerate(ndimage.find_objects(cluster), 1):
        if sl is None:
            continue
        if (sl[1].stop - sl[1].start) > pw * 0.08 or (sl[0].stop - sl[0].start) > ph * 0.1:
            wide[sl_index] = True
    dark = mx < 90
    cones = []
    labeled, n = ndimage.label(white)
    for index, sl in enumerate(ndimage.find_objects(labeled), 1):
        comp = labeled[sl] == index
        area = int(comp.sum())
        bh, bw = comp.shape
        if not (8 <= area <= 450 and bh >= max(4, ph * 0.012) and bh <= ph * 0.06 and bw <= bh * 1.8):
            continue
        cy, cx = ndimage.center_of_mass(labeled == index)
        if wide[cluster[int(cy), int(cx)]]:
            continue
        ya, yb = max(0, sl[0].start - 3), min(h, sl[0].stop + 3)
        xa, xb = max(0, sl[1].start - 3), min(w, sl[1].stop + 3)
        around = green[ya:yb, xa:xb]
        if around.mean() < 0.45 or dark[ya:yb, xa:xb].sum() > 2:
            continue
        # Triangles are wider at the base than the top.
        top = comp[: max(1, bh // 3)].sum(1).mean()
        base = comp[-max(1, bh // 3) :].sum(1).mean()
        if base < top * 1.8:
            continue
        if not (3 < nx(cx) < 97 and 3 < ny(cy) < 97):
            continue
        cones.append({"id": f"c{len(cones)}", "type": "cone", "x": nx(cx), "y": ny(cy), "color": "white"})

    def on_edge(seg):
        for key_a, key_b in (("x", "x2"), ("y", "y2")):
            a, b = seg[key_a], seg[key_b]
            if (a < 4 and b < 4) or (a > 96 and b > 96):
                return True
        return False

    arrows = [seg for seg in arrows if not on_edge(seg)]

    def near_stroke(item):
        for seg in lines + arrows:
            ax, ay, bx, by = seg["x"], seg["y"], seg["x2"], seg["y2"]
            vx, vy = bx - ax, by - ay
            t = max(0.0, min(1.0, ((item["x"] - ax) * vx + (item["y"] - ay) * vy) / max(vx * vx + vy * vy, 1e-6)))
            if np.hypot(item["x"] - ax - t * vx, item["y"] - ay - t * vy) < 4.0:
                return True
        return False

    suspects = [item for item in kept if item.get("_suspect")]

    def in_chain(item):
        # Several "players" packed along one stroke are the stroke, not a squad.
        close = [o for o in suspects if o is not item and np.hypot(o["x"] - item["x"], o["y"] - item["y"]) < 6.5]
        return len(close) >= 2

    final = []
    for item in kept:
        if item.pop("_suspect", False) and (near_stroke(item) or in_chain(item)):
            removed += 1
            continue
        final.append(item)
    return final, lines + arrows, cones, removed


def main():
    only = set(sys.argv[1:])
    layouts = json.loads(LAYOUTS.read_text())
    report = {}
    for slug, layout in layouts.items():
        if only and slug not in only:
            continue
        base = [i for i in layout["items"] if i["type"] not in ("arrow", "cone", "line")]
        layout["items"] = base
        found = analyse(slug, layout)
        if not found:
            continue
        kept, arrows, cones, removed = found
        layout["items"] = kept + cones + arrows
        report[slug] = {"arrows": len(arrows), "cones": len(cones), "dropped_blue": removed}
    LAYOUTS.write_text(json.dumps(layouts, separators=(",", ":"), ensure_ascii=False))
    print(json.dumps(report, indent=0))


if __name__ == "__main__":
    main()
