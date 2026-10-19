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
    cover = float(bins.mean())
    body = (t > lo + k) & (t < hi - k)
    wobble = float(np.std(n[body])) if body.sum() > 10 else 0.0
    if cover >= 0.86:
        kind = "pass"
    elif wobble > 2.6:
        kind = "dribble"
    else:
        kind = "run"
    return tail, head, kind, length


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
        tail, head, kind, _ = found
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
        cones.append({"id": f"c{len(cones)}", "type": "cone", "x": nx(cx), "y": ny(cy), "color": "white"})

    def near_stroke(item):
        for seg in lines + arrows:
            ax, ay, bx, by = seg["x"], seg["y"], seg["x2"], seg["y2"]
            vx, vy = bx - ax, by - ay
            t = max(0.0, min(1.0, ((item["x"] - ax) * vx + (item["y"] - ay) * vy) / max(vx * vx + vy * vy, 1e-6)))
            if np.hypot(item["x"] - ax - t * vx, item["y"] - ay - t * vy) < 2.5:
                return True
        return False

    final = []
    for item in kept:
        if item.pop("_suspect", False) and near_stroke(item):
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
