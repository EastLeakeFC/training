"""Copy the on-diagram words in scripts/pitch-labels.json into scripts/pitch-overrides.json as text items.

Re-running is safe: each pitch's old text items are replaced. Then run
`python3 scripts/extract-marks.py --overrides-only` to rebuild src/data/layouts.json.
"""
import json
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
LABELS = json.loads((REPO / "scripts" / "pitch-labels.json").read_text())
OV_PATH = REPO / "scripts" / "pitch-overrides.json"
overrides = json.loads(OV_PATH.read_text())
layouts = json.loads((REPO / "src" / "data" / "layouts.json").read_text())
ALL_TYPES = ["player", "ball", "cone", "goal", "zone", "outline", "minigoal", "ring", "line", "arrow"]


def pitches(fix):
    """Item lists in display order, matching how extract-marks.py builds the page."""
    lists = []
    if fix.get("items") or "diagrams" not in fix:
        lists.append(fix.setdefault("items", []))
    lists += [d["items"] for d in fix.get("diagrams", [])]
    return lists


for slug, entries in LABELS.items():
    if slug.startswith("_"):
        continue
    if slug not in layouts:
        raise SystemExit(f"unknown drill {slug}")
    # A drill with no override keeps all its detected marks and gains the labels.
    fix = overrides.setdefault(slug, {"keep": ALL_TYPES, "items": []})
    lists = pitches(fix)
    for items in lists:
        items[:] = [i for i in items if i["type"] != "text"]
    for index, x, y, text, *rest in entries:
        opts = rest[0] if rest else {}
        item = {"type": "text", "x": x, "y": y, "text": text, "pill": opts.get("pill", True)}
        for key in ("size", "angle", "tone"):
            if key in opts:
                item[key] = opts[key]
        lists[index].append(item)

OV_PATH.write_text(json.dumps(overrides, indent=1, ensure_ascii=False) + "\n")
print(f"labels applied to {sum(1 for k in LABELS if not k.startswith('_'))} drills")
