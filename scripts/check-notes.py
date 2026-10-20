#!/usr/bin/env python3
"""Flag OCR junk in the coaching notes of src/data/layouts.json.

A line is junk when most of its tokens are not words: stray symbols, one- or
two-letter fragments, or digit/letter mashes. Prints a report; with --strip it
applies scripts/notes-overrides.json (hand transcriptions
read off the sheet images), then removes remaining junk lines from the data and records them in scripts/notes-unreadable.json
so nothing is silently lost. Text is never rewritten or guessed.
"""

import json
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
LAYOUTS = REPO / "src" / "data" / "layouts.json"
RECORD = REPO / "scripts" / "notes-unreadable.json"
NOTES_OVERRIDES = REPO / "scripts" / "notes-overrides.json"
SHORT_OK = {"a", "i", "a.", "to", "in", "on", "of", "up", "be", "if", "it", "is", "at", "as", "or", "by", "go", "do", "no", "so", "we", "an", "1", "2", "3", "4", "5", "6", "v", "x", "gk", "&", "-", "–", "—", "+"}
WORD = re.compile(r"^[A-Za-z][a-z]*(?:['’][a-z]+)?[.,:;!?)]*$|^\(?[A-Za-z][a-z]+[.,:;!?)]*$|^\d+(?:[-–]\d+)?[.,:;%)]*$|^\d+v\d+[.,]?$", re.I)


def junk_score(line: str) -> float:
    tokens = line.split()
    if not tokens:
        return 1.0
    bad = 0
    for tok in tokens:
        t = tok.strip("\u00ab\u00bb•*·\"'“”()[]")
        if not t:
            bad += 1
            continue
        if t.lower() in SHORT_OK:
            continue
        if len(t) <= 2 and not t.isdigit():
            bad += 1
            continue
        if not WORD.match(t):
            bad += 1
    return bad / len(tokens)


# OCR reads the sheets' bullet glyphs as « » ® © §. At the start of a line they
# are a bullet, so show a plain one; mid-line they are left for a hand fix.
BULLET_GLYPH = re.compile(r"^[\u00ab\u00bb\u00ae\u00a9\u00a7]+\s*")


def tidy_bullet(line: str) -> str:
    return BULLET_GLYPH.sub("\u2022 ", line) if BULLET_GLYPH.match(line) else line


def is_junk(line: str) -> bool:
    letters = sum(ch.isalpha() for ch in line)
    if len(line.strip()) < 4:
        return True
    if letters / max(1, len(line)) < 0.5:
        return True
    return junk_score(line) > 0.45


def main():
    strip = "--strip" in sys.argv
    layouts = json.loads(LAYOUTS.read_text())
    record = json.loads(RECORD.read_text()) if RECORD.exists() else {}
    overrides = json.loads(NOTES_OVERRIDES.read_text()) if NOTES_OVERRIDES.exists() else {}
    if strip:
        # Hand transcriptions from the sheet images replace OCR text wholesale.
        for slug, notes in overrides.items():
            if slug in layouts:
                layouts[slug]["notes"] = notes
    flagged = 0
    for slug, layout in layouts.items():
        if slug in overrides:
            continue  # hand transcriptions are trusted as written
        for section in layout.get("notes", []):
            for key in ("paragraphs", "bullets"):
                keep = []
                for line in section.get(key, []):
                    if is_junk(line):
                        flagged += 1
                        print(f"{slug} | {section['heading']} | {line!r}")
                        entry = {"heading": section["heading"], "text": line}
                        bucket = record.setdefault(slug, [])
                        if isinstance(bucket, list) and entry not in bucket:
                            bucket.append(entry)
                        continue
                    keep.append(tidy_bullet(line) if strip else line)
                if strip:
                    section[key] = keep
        if strip:
            layout["notes"] = [s for s in layout.get("notes", []) if s.get("paragraphs") or s.get("bullets")]
    print(f"flagged {flagged} lines")
    if "--suspect" in sys.argv:
        # Words that recur across the notes are real; lines made mostly of
        # one-off words are likely OCR noise that still needs a transcription.
        tok = lambda t: [w.lower() for w in re.findall(r"[A-Za-z']+", t)]
        seen = {}
        for layout in layouts.values():
            for section in layout.get("notes", []):
                for line in section.get("paragraphs", []) + section.get("bullets", []):
                    for w in set(tok(line)):
                        seen[w] = seen.get(w, 0) + 1
        for slug, layout in layouts.items():
            if slug in overrides:
                continue
            for section in layout.get("notes", []):
                for line in section.get("paragraphs", []) + section.get("bullets", []):
                    words = [w for w in tok(line) if len(w) >= 3]
                    if len(words) >= 2 and sum(seen.get(w, 0) >= 3 for w in words) / len(words) < 0.5:
                        print(f"suspect {slug} | {section['heading']} | {line!r}")
    if strip:
        LAYOUTS.write_text(json.dumps(layouts, separators=(",", ":"), ensure_ascii=False))
        RECORD.write_text(json.dumps(record, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
