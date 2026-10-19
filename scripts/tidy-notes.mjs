import { readFile, writeFile } from "node:fs/promises";

const layouts = JSON.parse(await readFile("/workspace/src/data/layouts.json", "utf8"));

function repair(text) {
  return text
    .replace(/\btoreceive\b/g, "to receive")
    .replace(/\bMake ita\b/g, "Make it a")
    .replace(/\bares\b/g, "area")
    .replace(/\bRecening\b/g, "Receiving")
    .replace(/\bmowing\b/g, "moving")
    .replace(/ roles velopment$/i, " roles.")
    .replace(/\blog around\b/g, "Jog around")
    .replace(/Split the group =o you/g, "Split the group so you")
    .replace(/\bAllow on defender\b/g, "Allow one defender");
}

function tidy(notes) {
  const sections = notes.map((section) => ({
    heading: section.heading,
    paragraphs: [],
    bullets: [...section.bullets],
  }));
  const extras = [];

  notes.forEach((section, index) => {
    for (const raw of section.paragraphs) {
      const parts = raw.split(/\s*[‘']?Scoring method\s*[—–:-]\s*/i);
      if (parts.length === 2) {
        const before = parts[0].replace(/[.\s]+$/, "").trim();
        if (before) sections[index].paragraphs.push(before.endsWith(".") ? before : `${before}.`);
        extras.push({ heading: "Scoring", paragraphs: [parts[1].trim()], bullets: [] });
        continue;
      }
      sections[index].paragraphs.push(raw);
    }
  });
  sections.push(...extras);

  for (const section of sections) {
    const paragraphs = [];
    for (let paragraph of section.paragraphs.map(repair)) {
      paragraph = paragraph.replace(/^[–—-]\s*/, "").trim();
      if (!paragraph || /^[.…]+$/.test(paragraph)) continue;
      if (paragraph.endsWith("shoulders and")) paragraph = `${paragraph} waist.`;
      if (/^\+\s+/.test(paragraph)) section.bullets.push(paragraph.replace(/^\+\s+/, ""));
      else paragraphs.push(paragraph);
    }
    const joined = [];
    for (const paragraph of paragraphs) {
      const previous = joined.at(-1);
      if (previous && !/[.!?]$/.test(previous) && /^[a-z(]/.test(paragraph)) joined[joined.length - 1] = `${previous} ${paragraph}`;
      else joined.push(paragraph);
    }
    section.paragraphs = joined;
    section.bullets = section.bullets.map(repair);
  }

  const order = [
    "Organisation",
    "Description",
    "Start",
    "How to run it",
    "Scoring",
    "Coaching points",
    "Things to consider",
    "Progressions",
    "Challenges",
    "Harder",
    "Easier",
  ];
  const merged = [];
  for (const section of sections) {
    if (!section.paragraphs.length && !section.bullets.length) continue;
    const last = merged.at(-1);
    if (last && last.heading === section.heading) {
      last.paragraphs.push(...section.paragraphs);
      last.bullets.push(...section.bullets);
    } else merged.push(section);
  }
  merged.sort((a, b) => {
    const left = order.indexOf(a.heading);
    const right = order.indexOf(b.heading);
    return (left === -1 ? 40 : left) - (right === -1 ? 40 : right);
  });
  return merged;
}

const team = "arrival-activities-team-tag";
for (const [slug, layout] of Object.entries(layouts)) {
  layout.notes = tidy(layout.notes ?? []);
  if (slug !== team) continue;
  const things = layout.notes.find((section) => section.heading === "Things to consider");
  if (!things) continue;
  things.paragraphs = things.paragraphs.filter((paragraph) => paragraph !== "can the team get");
  things.bullets = things.bullets.map((bullet) =>
    bullet.endsWith("how many") ? `${bullet} can the team get` : bullet,
  );
  if (!things.bullets.some((bullet) => /duration/i.test(bullet))) {
    const at = things.bullets.findIndex((bullet) => /work in teams/i.test(bullet));
    things.bullets.splice(at + 1, 0, "Duration — 15–30 seconds");
  }
}

await writeFile("/workspace/src/data/layouts.json", JSON.stringify(layouts));
console.log("tidied", Object.values(layouts).filter((layout) => layout.notes.length).length);
