import raw from "@/data/drills.json";

export type ElementGroup = "principle" | "technical";
export type Side = "attack" | "defend";
export type Phase = "arrival" | "game" | "advanced";

export type CoachingElement = {
  id: string;
  label: string;
  group: ElementGroup;
  side: Side;
};

export type Drill = {
  slug: string;
  name: string;
  short: string;
  phase: Phase;
  elements: string[];
  images: string[];
  /** Shown on the drill page when the workbook's own sheet is suspect. */
  sheetNote?: string;
};

export type BoardPhase = "all" | Phase;
export type MatchMode = "all" | "any";

export type BoardSearch = {
  e: string;
  phase: BoardPhase;
  match: MatchMode;
  q: string;
};

export const elements = raw.elements as CoachingElement[];
export const drills = raw.drills as Drill[];

const elementById = new Map(elements.map((element) => [element.id, element]));
const order = new Map(drills.map((drill, index) => [drill.slug, index]));
const validIds = new Set(elements.map((element) => element.id));

const SMALL_WORDS = new Set(["v", "a", "of", "and", "to", "the", "or"]);

export function elementBy(id: string) {
  return elementById.get(id);
}

export function elementLabel(id: string) {
  return elementById.get(id)?.label ?? id;
}

export function elementsIn(group: ElementGroup, side: Side) {
  return elements.filter((element) => element.group === group && element.side === side);
}

export function drillsWith(id: string) {
  return drills.reduce((count, drill) => count + (drill.elements.includes(id) ? 1 : 0), 0);
}

export function displayName(short: string) {
  const fixed = short
    .trim()
    .replace(/\bHANDALL\b/gi, "Handball")
    .replace(/\bBREAKOIUT\b/gi, "Breakout")
    .replace(/\bJUGERNOUGHT\b/gi, "Juggernaut");

  return fixed
    .toLowerCase()
    .split(/(\s+)/)
    .map((part, index, parts) => {
      if (/^\s+$/.test(part)) return part;
      const wordIndex = parts.slice(0, index).filter((piece) => !/^\s+$/.test(piece)).length;
      const plain = part.replace(/[^a-z]/gi, "").toLowerCase();
      if (wordIndex > 0 && SMALL_WORDS.has(plain)) return part.toLowerCase();
      return part.replace(/(^|[^a-z0-9'])([a-z])/g, (_, lead: string, char: string) => lead + char.toUpperCase());
    })
    .join("");
}

export function phaseLabel(phase: Phase) {
  if (phase === "arrival") return "Arrival";
  if (phase === "game") return "Game related";
  return "Advanced";
}

export function phaseHeading(phase: Phase) {
  if (phase === "arrival") return "Arrival activities";
  if (phase === "game") return "Game related practice";
  return "Advanced practice";
}

export const PHASES: { id: BoardPhase; label: string }[] = [
  { id: "all", label: "All" },
  { id: "arrival", label: "Arrival" },
  { id: "game", label: "Game related" },
  { id: "advanced", label: "Advanced" },
];

const PHASE_IDS = new Set<string>(PHASES.map((phase) => phase.id));

export const defaultSearch: BoardSearch = { e: "", phase: "all", match: "all", q: "" };

export function parseBoardSearch(search: Record<string, unknown>): BoardSearch {
  const rawIds = typeof search.e === "string" ? search.e.split(",") : [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const piece of rawIds) {
    const id = piece.trim();
    if (!validIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  const phase =
    typeof search.phase === "string" && PHASE_IDS.has(search.phase)
      ? (search.phase as BoardPhase)
      : "all";
  const match: MatchMode = search.match === "any" ? "any" : "all";
  const q = typeof search.q === "string" ? search.q.slice(0, 80) : "";
  return { e: ids.join(","), phase, match, q };
}

export function selectedIds(search: BoardSearch) {
  return search.e ? search.e.split(",").filter(Boolean) : [];
}

export function shortlist(search: BoardSearch) {
  const selected = selectedIds(search);
  const query = search.q.trim().toLowerCase();
  const rows = drills.filter((drill) => {
    if (search.phase !== "all" && drill.phase !== search.phase) return false;
    if (query && !`${drill.short} ${drill.name}`.toLowerCase().includes(query)) return false;
    if (selected.length === 0) return true;
    if (search.match === "any") return selected.some((id) => drill.elements.includes(id));
    return selected.every((id) => drill.elements.includes(id));
  });
  if (search.match === "any" && selected.length > 0) {
    rows.sort((a, b) => {
      const score = (drill: Drill) => selected.filter((id) => drill.elements.includes(id)).length;
      return score(b) - score(a) || (order.get(a.slug) ?? 0) - (order.get(b.slug) ?? 0);
    });
  }
  return rows;
}

export function hitCount(drill: Drill, selected: string[]) {
  return selected.filter((id) => drill.elements.includes(id)).length;
}

export function findDrill(slug: string) {
  return drills.find((drill) => drill.slug === slug);
}
