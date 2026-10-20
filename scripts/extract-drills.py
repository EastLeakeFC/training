#!/usr/bin/env python3
"""Extract coaching drills and pitch diagrams from the training workbook."""

import html
import subprocess
import tempfile
import json
import os
import re
import shutil
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

REPO = Path(__file__).resolve().parent.parent
SRC = str(REPO / "attachments" / "FOOTBALL TRAINING FOR WEBSITE CONVERSION.xlsm")
# EMF drawings (One Direction's whole sheet is one) are not web images. A
# converted PNG committed here is used first; otherwise LibreOffice converts it.
EMF_PNG = REPO / "attachments" / "emf-png"
NSM = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
RNS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"

ELEMENTS = [
    ("penetration", "Penetration", "principle", "attack"),
    ("creating-space", "Creating space", "principle", "attack"),
    ("movement", "Movement", "principle", "attack"),
    ("creativity", "Creativity", "principle", "attack"),
    ("control", "Control & restraint", "principle", "attack"),
    ("delay", "Delay", "principle", "defend"),
    ("cover-balance", "Cover & balance", "principle", "defend"),
    ("support", "Support", "principle", "defend"),
    ("press", "Press", "principle", "defend"),
    ("compactness", "Compactness", "principle", "defend"),
    ("passing", "Passing", "technical", "attack"),
    ("receiving", "Receiving", "technical", "attack"),
    ("turning", "Turning", "technical", "attack"),
    ("dribbling", "Dribbling", "technical", "attack"),
    ("finishing", "Finishing", "technical", "attack"),
    ("marking", "Marking", "technical", "defend"),
    ("intercepting", "Intercepting", "technical", "defend"),
    ("pressing", "Pressing", "technical", "defend"),
    ("covering", "Covering", "technical", "defend"),
]


# Display names fixed by hand (typos and duplicate names in the Data sheet).
# Keyed by slug so slugs and links stay the same.
NAME_OVERRIDES = {
    "game-related-practice-break-out": "BREAK-OUT",
    "game-related-practice-break-out-2": "BREAK-OUT 2",
    "advanced-game-related-practice-breakoiut": "BREAKOUT 2",
    "advanced-game-related-practice-juggernought": "JUGGERNAUT",
    "game-related-practice-build-or-break2": "BUILD OR BREAK 2",
    "arrival-activities-pass-and-move": "PASS & MOVE (ARRIVAL)",
    "advanced-game-related-practice-pass-and-move": "PASS & MOVE (ADVANCED)",
}


def unescape(value: str) -> str:
    return html.unescape(value).replace("''", "'")


def col_idx(ref: str) -> int:
    match = re.match(r"([A-Z]+)", ref)
    number = 0
    for char in match.group(1):
        number = number * 26 + ord(char) - 64
    return number


def emf_to_png(archive, path: str):
    """PNG bytes for an EMF in the workbook, or None if it cannot be converted."""
    committed = EMF_PNG / (Path(path).stem + ".png")
    if committed.exists():
        return committed.read_bytes()
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / Path(path).name
        src.write_bytes(archive.read(path))
        try:
            subprocess.run(
                ["soffice", "--headless", "--convert-to", "png", "--outdir", tmp, str(src)],
                check=True,
                capture_output=True,
                timeout=120,
            )
        except (OSError, subprocess.SubprocessError):
            print("could not convert", path, "- commit a PNG to", EMF_PNG)
            return None
        out = src.with_suffix(".png")
        return out.read_bytes() if out.exists() else None


def slugify(name: str) -> str:
    text = name.lower().replace("&", "and")
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def main() -> None:
    archive = zipfile.ZipFile(SRC)
    shared = ET.fromstring(archive.read("xl/sharedStrings.xml"))
    strings = []
    for item in shared.findall(f"{NSM}si"):
        parts = [node.text or "" for node in item.iter(f"{NSM}t")]
        strings.append("".join(parts))

    workbook = ET.fromstring(archive.read("xl/workbook.xml"))
    sheets = []
    for sheet in workbook.findall(f".//{NSM}sheet"):
        sheets.append((sheet.attrib["name"], sheet.attrib[f"{RNS}id"]))
    relationships = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
    rid_to_target = {rel.attrib["Id"]: rel.attrib["Target"] for rel in relationships}

    summary = archive.read("xl/worksheets/sheet1.xml").decode("utf-8")
    link_by_row = {}
    for ref, location, _display in re.findall(
        r'<hyperlink ref="(A\d+)" location="([^"]+)" display="([^"]*)"',
        summary,
    ):
        row = int(ref[1:])
        cleaned = unescape(location)
        match = re.match(r"'?(.*?)'?!A1", cleaned)
        link_by_row[row] = match.group(1) if match else cleaned

    root = ET.fromstring(archive.read("xl/worksheets/sheet2.xml"))
    drills = []
    seen = set()
    for row in root.findall(f".//{NSM}row"):
        index = int(row.attrib["r"])
        if index == 1:
            continue
        cells = {}
        for cell in row.findall(f"{NSM}c"):
            ref = cell.attrib["r"]
            kind = cell.attrib.get("t")
            value_node = cell.find(f"{NSM}v")
            value = value_node.text if value_node is not None else ""
            if kind == "s" and str(value).isdigit():
                value = strings[int(value)]
            cells[col_idx(ref)] = str(value).strip()
        name = cells.get(1, "")
        if not name:
            continue
        elements = []
        for offset, (element_id, _label, _group, _side) in enumerate(ELEMENTS):
            if cells.get(offset + 2, "0") == "1":
                elements.append(element_id)
        base = slugify(name)
        slug = base
        suffix = 2
        while slug in seen:
            slug = f"{base}-{suffix}"
            suffix += 1
        seen.add(slug)
        upper = name.upper()
        if upper.startswith("ADVANCED"):
            phase = "advanced"
        elif upper.startswith("GAME"):
            phase = "game"
        else:
            phase = "arrival"
        drills.append(
            {
                "slug": slug,
                "name": name.strip(),
                "short": NAME_OVERRIDES.get(slug, name.split(" - ", 1)[-1].strip()),
                "phase": phase,
                "sheet": link_by_row.get(index + 4),
                "elements": elements,
            }
        )

    name_to_file = {}
    for name, rid in sheets:
        target = rid_to_target[rid]
        if target.startswith("worksheets/"):
            name_to_file[name] = target

    out_img = REPO / "public" / "drills"
    if out_img.exists():
        shutil.rmtree(out_img)
    out_img.mkdir(parents=True)

    for drill in drills:
        sheet = drill["sheet"]
        images = []
        if sheet and sheet in name_to_file:
            sheet_path = "xl/" + name_to_file[sheet]
            rel_path = sheet_path.replace("worksheets/", "worksheets/_rels/") + ".rels"
            if rel_path in archive.namelist():
                sheet_rels = ET.fromstring(archive.read(rel_path))
                drawing = None
                for rel in sheet_rels:
                    if rel.attrib["Type"].endswith("/drawing"):
                        drawing = rel.attrib["Target"]
                if drawing:
                    draw_path = os.path.normpath(
                        os.path.join("xl/worksheets", drawing)
                    ).replace("\\", "/")
                    drawing_rels = draw_path.replace("drawings/", "drawings/_rels/") + ".rels"
                    if drawing_rels in archive.namelist():
                        media = []
                        for rel in ET.fromstring(archive.read(drawing_rels)):
                            if rel.attrib["Type"].endswith("/image"):
                                target = os.path.normpath(
                                    os.path.join(os.path.dirname(draw_path), rel.attrib["Target"])
                                ).replace("\\", "/")
                                media.append((rel.attrib["Id"], target))
                        media.sort(key=lambda item: int(re.search(r"\d+", item[0]).group()))
                        dest = out_img / drill["slug"]
                        dest.mkdir(parents=True, exist_ok=True)
                        count = 1
                        for _rid, path in media:
                            ext = os.path.splitext(path)[1].lower()
                            if path not in archive.namelist():
                                continue
                            data = archive.read(path)
                            if ext in (".emf", ".wmf"):
                                data = emf_to_png(archive, path)
                                if data is None:
                                    continue
                                ext = ".png"
                            filename = f"{count}{ext}"
                            (dest / filename).write_bytes(data)
                            images.append(f"/drills/{drill['slug']}/{filename}")
                            count += 1
        drill["images"] = images
        del drill["sheet"]

    # Hand fixes that must survive a rebuild: element tags and sheet notes.
    tag_fixes = json.loads((REPO / "scripts" / "tag-overrides.json").read_text())
    sheet_notes = json.loads((REPO / "scripts" / "sheet-notes.json").read_text())
    order = [element_id for element_id, *_ in ELEMENTS]
    for drill in drills:
        fix = tag_fixes.get(drill["slug"])
        if fix:
            chosen = set(fix["set"]) if "set" in fix else set(drill["elements"]) | set(fix.get("add", []))
            drill["elements"] = [element_id for element_id in order if element_id in chosen]
        if drill["slug"] in sheet_notes:
            drill["sheetNote"] = sheet_notes[drill["slug"]]

    payload = {
        "elements": [
            {"id": element_id, "label": label, "group": group, "side": side}
            for element_id, label, group, side in ELEMENTS
        ],
        "drills": drills,
    }
    out = REPO / "src" / "data" / "drills.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, indent=2))
    print(
        "drills",
        len(drills),
        "with images",
        sum(1 for drill in drills if drill["images"]),
        "files",
        sum(1 for path in out_img.rglob("*") if path.is_file()),
    )


if __name__ == "__main__":
    main()
