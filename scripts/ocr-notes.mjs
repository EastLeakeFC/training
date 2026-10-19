import { createWorker } from "tesseract.js";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = "/workspace/public/drills";
const detect = JSON.parse(await readFile("/tmp/pitch-detect.json", "utf8"));

const HEADINGS = [
  [/^(organisation|organization)\b/i, "Organisation"],
  [/^description\b/i, "Description"],
  [/^scoring( method)?\b/i, "Scoring"],
  [/^things to consider\b/i, "Things to consider"],
  [/^coaching points?\b/i, "Coaching points"],
  [/^progress(ions?|ion| to)?\b/i, "Progressions"],
  [/^challenges?\b/i, "Challenges"],
  [/^start\b/i, "Start"],
  [/^(harder|easier)\b/i, "Challenges"],
];

function cleanLine(line) {
  return line
    .replace(/[|]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s•·\-–—*]+/, (mark) => (mark.trim() ? "• " : ""))
    .trim();
}

function isNoise(line) {
  const plain = line.replace(/^•\s*/, "");
  if (plain.length < 2) return true;
  if (/^essex county/i.test(plain)) return true;
  if (/gp development/i.test(plain)) return true;
  if (/^page \d+/i.test(plain)) return true;
  return false;
}

function sectionsFrom(text) {
  const lines = text
    .split(/\n+/)
    .map(cleanLine)
    .filter((line) => line && !isNoise(line));
  const sections = [];
  let current = { heading: "How to run it", paragraphs: [], bullets: [] };
  const push = () => {
    if (current.paragraphs.length || current.bullets.length) sections.push(current);
  };
  for (const raw of lines) {
    const bullet = raw.match(/^•\s+(.*)$/);
    const line = bullet ? bullet[1] : raw;
    const heading = HEADINGS.find(([pattern]) => pattern.test(line.replace(/[:–-]\s*$/, "")));
    if (heading && !bullet) {
      push();
      const rest = line.replace(heading[0], "").replace(/^[\s:–-]+/, "");
      current = { heading: heading[1], paragraphs: rest ? [rest] : [], bullets: [] };
      continue;
    }
    if (bullet) current.bullets.push(line);
    else current.paragraphs.push(line);
  }
  push();
  return sections.filter(
    (section) =>
      section.bullets.length > 0 || section.paragraphs.join(" ").length > 40 || section.heading !== "How to run it",
  );
}

function linesFromWords(words) {
  const sorted = words
    .filter((word) => word.text && word.text.trim() && (word.confidence ?? 100) > 35)
    .sort((a, b) => a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0);
  const lines = [];
  for (const word of sorted) {
    const last = lines.at(-1);
    if (last && Math.abs(word.bbox.y0 - last.y) < Math.max(10, (word.bbox.y1 - word.bbox.y0) * 0.7)) {
      last.words.push(word.text.trim());
    } else {
      lines.push({ y: word.bbox.y0, words: [word.text.trim()] });
    }
  }
  return lines.map((line) => line.words.join(" ")).join("\n");
}

function outsidePitch(word, box) {
  if (!box) return true;
  const [x0, y0, x1, y1] = box;
  const cx = (word.bbox.x0 + word.bbox.x1) / 2;
  const cy = (word.bbox.y0 + word.bbox.y1) / 2;
  const marginX = (x1 - x0) * 0.04;
  const marginY = (y1 - y0) * 0.08;
  return cx < x0 + marginX || cx > x1 - marginX || cy < y0 + marginY || cy > y1 - marginY;
}

const worker = await createWorker("eng");
const slugs = (await readdir(root, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
const layouts = {};

for (const slug of slugs) {
  const dir = path.join(root, slug);
  const files = (await readdir(dir)).filter((name) => /^\d+\.png$/.test(name)).sort();
  const pitch = detect[slug];
  const chunks = [];
  for (const file of files) {
    const isPitch = pitch?.file === file;
    const { data } = await worker.recognize(path.join(dir, file));
    if (isPitch) {
      const outside = (data.words ?? []).filter((word) => outsidePitch(word, pitch.box));
      const text = linesFromWords(outside);
      if (text.trim().length > 30) chunks.push(text);
    } else if (data.text?.trim()) {
      chunks.push(data.text.trim());
    }
  }
  const notes = sectionsFrom(chunks.join("\n\n"));
  const box = pitch?.box;
  const ratio = box ? Math.round(((box[2] - box[0]) / (box[3] - box[1])) * 100) / 100 : 1.45;
  layouts[slug] = {
    shape: pitch?.shape ?? "rect",
    ratio,
    items: pitch?.items ?? [],
    trace: pitch?.trace ?? null,
    notes,
  };
  if (Object.keys(layouts).length % 10 === 0) {
    console.log("ocr", Object.keys(layouts).length, slug);
  }
}

await worker.terminate();
await writeFile("/workspace/src/data/layouts.json", JSON.stringify(layouts));
console.log("wrote", Object.keys(layouts).length);
