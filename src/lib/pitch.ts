import raw from "@/data/layouts.json";

export const BIB_COLORS = ["red", "blue", "yellow", "green", "purple", "orange", "white"] as const;

export type BibColor = (typeof BIB_COLORS)[number];

export type PitchItem =
  | { id: string; type: "player"; x: number; y: number; color: BibColor; label?: string }
  | { id: string; type: "ball"; x: number; y: number }
  | { id: string; type: "cone"; x: number; y: number }
  | { id: string; type: "goal"; x: number; y: number; w: number; h: number }
  | { id: string; type: "zone"; x: number; y: number; w: number; h: number }
  | { id: string; type: "line"; x: number; y: number; x2: number; y2: number }
  | { id: string; type: "arrow"; x: number; y: number; x2: number; y2: number };

export type NoteSection = {
  heading: string;
  paragraphs: string[];
  bullets: string[];
};

export type DrillLayout = {
  shape: "rect" | "diamond";
  ratio: number;
  items: PitchItem[];
  trace: string | null;
  notes: NoteSection[];
  /** False when the sheet has no single pitch diagram worth drawing. */
  pitch: boolean;
};

const layouts = raw as Record<string, DrillLayout>;

const empty: DrillLayout = { shape: "rect", ratio: 1.45, items: [], trace: null, notes: [], pitch: false };

export function layoutFor(slug: string): DrillLayout {
  return layouts[slug] ?? empty;
}

const storageKey = (slug: string) => `elfc-pitch:v2:${slug}`;

export function readPitchOverride(slug: string): PitchItem[] | null {
  if (typeof window === "undefined") return null;
  const rawValue = window.localStorage.getItem(storageKey(slug));
  if (!rawValue) return null;
  try {
    const parsed = JSON.parse(rawValue) as PitchItem[];
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writePitchOverride(slug: string, items: PitchItem[]) {
  window.localStorage.setItem(storageKey(slug), JSON.stringify(items));
}

export function clearPitchOverride(slug: string) {
  window.localStorage.removeItem(storageKey(slug));
}

const BIB_FILL: Record<BibColor, string> = {
  red: "var(--color-bib-red)",
  blue: "var(--color-bib-blue)",
  yellow: "var(--color-bib-yellow)",
  green: "var(--color-bib-green)",
  purple: "var(--color-bib-purple)",
  orange: "var(--color-bib-orange)",
  white: "var(--color-bib-white)",
};

const BIB_FALLBACK = "var(--color-bib-black)";

export function bibFill(color: BibColor | string) {
  return BIB_FILL[color as BibColor] ?? BIB_FALLBACK;
}
