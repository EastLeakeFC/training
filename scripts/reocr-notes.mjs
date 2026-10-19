import { createWorker } from "tesseract.js";
import { readFile, writeFile } from "node:fs/promises";

const crops = JSON.parse(await readFile("/tmp/note-crops.json", "utf8"));
const layouts = JSON.parse(await readFile("/workspace/src/data/layouts.json", "utf8"));
const catalogue = JSON.parse(await readFile("/workspace/src/data/drills.json", "utf8"));
const names = Object.fromEntries(catalogue.drills.map((drill) => [drill.slug, `${drill.name} ${drill.short}`]));

const HEADINGS = [
  [/^organi[sz]ation\b/i, "Organisation"],
  [/^description\b/i, "Description"],
  [/^scoring( method)?\b/i, "Scoring"],
  [/^things to consider\b/i, "Things to consider"],
  [/^coaching points?\b/i, "Coaching points"],
  [/^key points?\b/i, "Coaching points"],
  [/^progressions?\b/i, "Progressions"],
  [/^progression( with goals)?\b/i, "Progressions"],
  [/^progress to\b/i, "Progressions"],
  [/^challenges?\b/i, "Challenges"],
  [/^harder\b/i, "Harder"],
  [/^easier\b/i, "Easier"],
  [/^start\b/i, "Start"],
  [/^set[- ]?up\b/i, "Organisation"],
];

function cleanLine(line) {
  const next = line.replace(/[|]/g, " ").replace(/\s+/g, " ").trim();
  if (/^[•·∙●○*+®©]/.test(next)) return next.replace(/^[•·∙●○*+®©\s]+/, "• ");
  if (/^[–—-]/.test(next) && next.length < 88 && !/[.!?]$/.test(next)) {
    return next.replace(/^[–—-\s]+/, "• ");
  }
  return next;
}

function isNoise(line, name) {
  const plain = line.replace(/^•\s*/, "").trim();
  if (plain.length < 2) return true;
  if (/^essex county/i.test(plain) || /gp development/i.test(plain)) return true;
  if (/^page \d+/i.test(plain)) return true;
  if (/^[\d\s.,:;|\\/+\-–—*•·]{1,12}$/.test(plain)) return true;
  const folded = plain.toLowerCase().replace(/[^a-z0-9]/g, "");
  const title = (name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (plain.length < 70 && /^(arrivalactivit|gamerelatedpractice|advancedgamerelatedpractice)/.test(folded)) {
    return true;
  }
  if (plain.length < 48 && title && (folded === title || title.endsWith(folded) || folded.endsWith(title))) {
    return true;
  }
  return false;
}

function headingOf(line) {
  const plain = line.replace(/^[^A-Za-z]+/, "").replace(/[:–—-]+\s*$/, "");
  const found = HEADINGS.find(([pattern]) => pattern.test(plain));
  if (!found) return null;
  const rest = plain.replace(found[0], "").replace(/^[\s:–—-]+/, "");
  return { heading: found[1], rest };
}

function repair(text) {
  return text
    .replace(/[¢c]glour|gglour|glour/gi, "colour")
    .replace(/\bQrgani[sz]ation\b/g, "Organisation")
    .replace(/\brecene\b/gi, "receive")
    .replace(/\brecenving\b/gi, "receiving")
    .replace(/\bsothey\b/gi, "so they")
    .replace(/\bat agate\b/gi, "at a gate")
    .replace(/better the 1[%5]\s*score/gi, "better the 1st score")
    .replace(/^[«»]\s*\+/gm, "+");
}

function readable(text) {
  const letters = (text.match(/[A-Za-z]/g) || []).length;
  if (letters < 40) return false;
  const words = text.split(/\s+/).filter((word) => /[A-Za-z]{3,}/.test(word));
  return words.length >= 8;
}

function lineOk(line) {
  const plain = line.replace(/^•\s*/, "").trim();
  if (/^[\s.…·\-–—]+$/.test(plain)) return false;
  const letters = (plain.match(/[A-Za-z]/g) || []).length;
  if (letters < 6) return false;
  const words = plain.split(/\s+/).filter(Boolean);
  const weak = words.filter((word) => !/[A-Za-z]{2,}/.test(word)).length;
  return weak / words.length <= 0.4;
}

function fold(line) {
  return line
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function sectionsFrom(text, name) {
  const rawLines = text
    .split(/\n+/)
    .map(cleanLine)
    .filter((line) => line && !isNoise(line, name));
  const lines = [];
  for (const line of rawLines) {
    const previous = lines.at(-1);
    const continues =
      previous &&
      !line.startsWith("• ") &&
      !headingOf(line) &&
      !headingOf(previous.replace(/^•\s*/, "")) &&
      !/[.!?]$/.test(previous) &&
      /^[a-z(]/.test(line);
    if (continues) lines[lines.length - 1] = `${previous} ${line}`;
    else lines.push(line);
  }
  const kept = lines.filter((line) => headingOf(line.replace(/^•\s*/, "")) || lineOk(line));

  const sections = [];
  let current = { heading: "How to run it", paragraphs: [], bullets: [] };
  const push = () => {
    current.paragraphs = current.paragraphs.map((line) => line.replace(/^[–—-]\s*/, "")).filter(lineOk);
    current.bullets = current.bullets.map((line) => line.replace(/^[–—-]\s*/, "")).filter((line) => lineOk(`x ${line}`) || line.length > 8);
    if (current.paragraphs.length || current.bullets.length) sections.push(current);
  };

  for (const raw of kept) {
    const bullet = raw.match(/^•\s+(.*)$/);
    const line = (bullet ? bullet[1] : raw).trim();
    const heading = !bullet ? headingOf(line) : null;
    if (heading) {
      push();
      current = {
        heading: heading.heading,
        paragraphs: heading.rest ? [heading.rest] : [],
        bullets: [],
      };
      continue;
    }
    if (bullet || /^[+]\s+/.test(line)) current.bullets.push(line.replace(/^[+]\s+/, ""));
    else current.paragraphs.push(line);
  }
  push();

  const seen = [];
  const fresh = (line) => {
    const key = fold(line);
    if (key.length < 12) return true;
    const duplicate = seen.some((other) => other.includes(key) || key.includes(other));
    if (duplicate) return false;
    seen.push(key);
    return true;
  };

  const merged = [];
  for (const section of sections) {
    const next = {
      heading: section.heading,
      paragraphs: section.paragraphs.filter(fresh),
      bullets: section.bullets.filter(fresh),
    };
    if (!next.paragraphs.length && !next.bullets.length) continue;
    const last = merged.at(-1);
    if (last && last.heading === next.heading) {
      last.paragraphs.push(...next.paragraphs);
      last.bullets.push(...next.bullets);
    } else merged.push(next);
  }
  return merged.filter(
    (section) =>
      section.bullets.length > 0 ||
      section.paragraphs.join(" ").length > 40 ||
      section.heading !== "How to run it",
  );
}

function score(notes) {
  return notes.reduce((total, section) => {
    const text = [...section.paragraphs, ...section.bullets].join(" ");
    return total + text.length + section.bullets.length * 24 + (section.heading === "How to run it" ? 0 : 20);
  }, 0);
}

const bySlug = new Map();
for (const crop of crops) {
  const list = bySlug.get(crop.slug) ?? [];
  list.push(crop.file);
  bySlug.set(crop.slug, list);
}

const worker = await createWorker("eng");
await worker.setParameters({
  tessedit_pageseg_mode: "6",
  preserve_interword_spaces: "1",
});

function junk(notes) {
  const text = notes.flatMap((section) => [...section.paragraphs, ...section.bullets]).join(" ");
  return (text.match(/[®©[\]{}|]/g) || []).length;
}

function bulletCount(notes) {
  return notes.reduce((total, section) => total + section.bullets.length, 0);
}

function headingCount(notes) {
  return new Set(notes.map((section) => section.heading)).size;
}

let updated = 0;
let index = 0;
for (const [slug, files] of bySlug) {
  index += 1;
  const chunks = [];
  for (const file of files) {
    const { data } = await worker.recognize(file);
    const text = repair((data.text || "").trim());
    if (!readable(text)) continue;
    const known = chunks.join("\n").toLowerCase();
    const lines = text.split(/\n/).map((line) => line.trim()).filter(Boolean);
    const fresh = lines.filter((line) => {
      const key = fold(line).slice(0, 48);
      return key.length < 12 || !known.includes(key);
    });
    if (fresh.length === 0) continue;
    chunks.push(fresh.length < lines.length * 0.55 ? fresh.join("\n") : text);
  }
  const notes = sectionsFrom(chunks.join("\n"), names[slug] || "");
  const previous = layouts[slug]?.notes ?? [];
  const nextScore = score(notes);
  const prevScore = score(previous);
  const replace =
    notes.length > 0 &&
    nextScore > 70 &&
    (previous.length === 0 ||
      (nextScore > prevScore && junk(notes) <= junk(previous) + 1) ||
      (bulletCount(notes) > bulletCount(previous) && nextScore > prevScore * 0.8) ||
      (headingCount(notes) > headingCount(previous) && nextScore > prevScore * 0.75) ||
      (junk(notes) + 2 < junk(previous) && nextScore > prevScore * 0.5));
  if (replace) {
    if (!layouts[slug]) {
      layouts[slug] = { shape: "rect", ratio: 1.45, items: [], trace: null, notes };
    } else {
      layouts[slug].notes = notes;
    }
    updated += 1;
  }
  if (process.env.DEBUG_OCR) {
    console.log(slug, "prev", prevScore, "next", nextScore, "b", bulletCount(previous), bulletCount(notes), replace);
  }
}

await worker.terminate();
await writeFile("/workspace/src/data/layouts.json", JSON.stringify(layouts));
console.log("updated", updated, "of", bySlug.size);
