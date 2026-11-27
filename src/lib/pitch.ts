import raw from "@/data/layouts.json";
import { applyDiff, diffItems, type PitchEdits } from "./pitch-share";

export const BIB_COLORS = ["red", "blue", "cyan", "yellow", "green", "lime", "purple", "orange", "white"] as const;

export type BibColor = (typeof BIB_COLORS)[number];

export type PitchItem =
  | { id: string; type: "player"; x: number; y: number; color: BibColor; label?: string }
  | { id: string; type: "ball"; x: number; y: number }
  | { id: string; type: "cone"; x: number; y: number; color?: ConeColor }
  /** A flat marker: a small dot (the sheets' white dots) or a small square. Not a cone. */
  | { id: string; type: "marker"; x: number; y: number; shape?: "dot" | "square"; color?: ConeColor }
  | { id: string; type: "goal"; x: number; y: number; w: number; h: number }
  | { id: string; type: "zone"; x: number; y: number; w: number; h: number }
  /** A closed shape (a diamond, a wedge, an angled box), in pitch percent. */
  | {
      id: string;
      type: "outline";
      points: [number, number][];
      tone?: LineTone;
      dashed?: boolean;
      fill?: boolean;
    }
  /** A goal at an angle: centre, width, depth and rotation in degrees. */
  | { id: string; type: "minigoal"; x: number; y: number; w: number; h: number; angle: number }
  /** A circular or oval playing area, drawn by its bounding box. */
  | { id: string; type: "ring"; x: number; y: number; w: number; h: number; dashed?: boolean; tone?: LineTone; fill?: boolean }
  | {
      id: string;
      type: "line";
      x: number;
      y: number;
      x2: number;
      y2: number;
      tone?: LineTone;
      dashed?: boolean;
    }
  /**
   * Words written on the sheet's diagram (a zone name, a distance, "Target Man").
   * Centred on x,y. size is the letter height in pitch percent, angle in degrees,
   * and pill puts a dark rounded background behind it so it reads on grass.
   */
  | {
      id: string;
      type: "text";
      x: number;
      y: number;
      text: string;
      size?: number;
      tone?: LineTone;
      angle?: number;
      pill?: boolean;
    }
  | {
      id: string;
      type: "arrow";
      x: number;
      y: number;
      x2: number;
      y2: number;
      kind?: ArrowKind;
      tone?: LineTone;
      /** Quadratic control point, when the arrow bends. */
      cx?: number;
      cy?: number;
      /** Points the path passes through between start and end; drawn as a smooth curve. */
      via?: [number, number][];
    };

/** How the sheets draw movement: pass is solid, run is dashed, dribble is a dashed wave. */
export const ARROW_KINDS = ["pass", "run", "dribble"] as const;
export type ArrowKind = (typeof ARROW_KINDS)[number];

/**
 * Stroke colour of a line or arrow on the sheet: steel blue (the usual pass and
 * run colour), black, white, or a bib colour ("royal" is the bib blue).
 */
export type LineTone =
  | "blue"
  | "dark"
  | "light"
  | "red"
  | "orange"
  | "yellow"
  | "purple"
  | "royal"
  /** Pale blue ground some sheets put around the pitch (The Clock Face). */
  | "sky"
  /** Plain grass, for a playing area drawn on top of a coloured ground. */
  | "grass";

export const CONE_COLORS = ["white", "orange", "yellow", "red", "blue", "black", "green"] as const;
export type ConeColor = (typeof CONE_COLORS)[number];

const LINE_STROKE: Record<LineTone, string> = {
  blue: "var(--color-pitch-arrow)",
  dark: "var(--color-pitch-ink)",
  light: "var(--color-pitch-line)",
  red: "var(--color-bib-red)",
  orange: "var(--color-bib-orange)",
  yellow: "var(--color-bib-yellow)",
  purple: "var(--color-bib-purple)",
  royal: "var(--color-bib-blue)",
  sky: "#b9d7f2",
  grass: "var(--color-pitch)",
};

/** Fill opacity for a filled zone or ring of this tone. */
export function fillOpacity(tone: LineTone | undefined, kind: "outline" | "ring") {
  if (tone === "grass" || tone === "sky") return 1;
  if (tone === "light") return 0.3;
  if (kind === "ring") return tone ? 0.55 : 0.3;
  return tone && tone !== "dark" ? 0.5 : 0.08;
}

export function lineStroke(tone: LineTone | undefined, fallback: LineTone) {
  return LINE_STROKE[tone ?? fallback];
}

/** Dash pattern for an arrow kind, in viewBox units. */
export function arrowDash(kind: ArrowKind | undefined) {
  if (kind === "run") return "1.6 1.1";
  if (kind === "dribble") return "1.1 0.8";
  return undefined;
}

type Point = { x: number; y: number };

/** Point on the arrow: a straight segment, or a quadratic curve through the control point. */
function along(start: Point, end: Point, control: Point | null, t: number): Point {
  if (!control) return { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t };
  const u = 1 - t;
  return {
    x: u * u * start.x + 2 * u * t * control.x + t * t * end.x,
    y: u * u * start.y + 2 * u * t * control.y + t * t * end.y,
  };
}

/**
 * The drawn path for an arrow. A bent arrow is a quadratic curve. A dribble is a
 * sine wave along the move that settles before the head, so the arrowhead points
 * along the move.
 */
/** Centripetal-ish Catmull-Rom samples through every point, so a path bends smoothly. */
function smoothThrough(points: Point[], perSegment = 24): Point[] {
  if (points.length < 3) return points;
  const out: Point[] = [points[0]];
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    for (let step = 1; step <= perSegment; step += 1) {
      const t = step / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  return out;
}

/**
 * The drawn path for an arrow. It runs from start to end, through any via points
 * (as a smooth curve) or the single quadratic control point. A dribble is a sine
 * wave along that whole path that settles before the head, so there is one
 * arrowhead, pointing along the move.
 */
export function arrowPath(
  x: number,
  y: number,
  x2: number,
  y2: number,
  kind: ArrowKind | undefined,
  cx?: number,
  cy?: number,
  via?: [number, number][],
) {
  const start = { x, y };
  const end = { x: x2, y: y2 };
  let centre: Point[];
  if (via && via.length > 0) {
    centre = smoothThrough([start, ...via.map(([px, py]) => ({ x: px, y: py })), end]);
  } else {
    const control = cx === undefined || cy === undefined ? null : { x: cx, y: cy };
    if (kind !== "dribble") {
      return control ? `M${x},${y} Q${cx},${cy} ${x2},${y2}` : `M${x},${y} L${x2},${y2}`;
    }
    centre = [];
    for (let i = 0; i <= 120; i += 1) centre.push(along(start, end, control, i / 120));
  }
  if (kind !== "dribble") {
    return centre.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  }
  // Resample evenly so the wave keeps a steady wavelength along the path.
  const lengths = [0];
  for (let i = 1; i < centre.length; i += 1) {
    lengths.push(lengths[i - 1] + Math.hypot(centre[i].x - centre[i - 1].x, centre[i].y - centre[i - 1].y));
  }
  const total = lengths[lengths.length - 1];
  if (total < 2) return `M${x},${y} L${x2},${y2}`;
  const amp = Math.min(1.1, total * 0.08);
  const wave = 3.6;
  const body = Math.max(0, total - 2.5);
  const parts = [`M${x},${y}`];
  const steps = Math.max(40, Math.ceil(total * 4));
  let j = 1;
  for (let k = 1; k <= steps; k += 1) {
    const s = (k / steps) * total;
    if (s > body) break;
    while (j < lengths.length - 1 && lengths[j] < s) j += 1;
    const seg = lengths[j] - lengths[j - 1] || 1;
    const t = (s - lengths[j - 1]) / seg;
    const px = centre[j - 1].x + (centre[j].x - centre[j - 1].x) * t;
    const py = centre[j - 1].y + (centre[j].y - centre[j - 1].y) * t;
    const dx = centre[j].x - centre[j - 1].x;
    const dy = centre[j].y - centre[j - 1].y;
    const norm = Math.hypot(dx, dy) || 1;
    const off = Math.sin((s / wave) * Math.PI * 2) * amp * Math.min(1, (body - s) / 2 + 0.2);
    parts.push(`L${(px - (dy / norm) * off).toFixed(2)},${(py + (dx / norm) * off).toFixed(2)}`);
  }
  parts.push(`L${x2},${y2}`);
  return parts.join(" ");
}

const CONE_FILL: Record<ConeColor, string> = {
  white: "var(--color-bib-white)",
  orange: "var(--color-bib-orange)",
  yellow: "var(--color-bib-yellow)",
  red: "var(--color-bib-red)",
  blue: "var(--color-bib-blue)",
  black: "var(--color-bib-black)",
  green: "var(--color-bib-green)",
};

export function coneFill(color: ConeColor | undefined) {
  return CONE_FILL[color ?? "orange"];
}

export type NoteSection = {
  heading: string;
  paragraphs: string[];
  bullets: string[];
};

/** One pitch drawing. A sheet with two pitches has two of these. */
export type Diagram = {
  shape: "rect" | "diamond";
  ratio: number;
  items: PitchItem[];
  trace: string | null;
  title?: string;
  /** Room outside the pitch line, in pitch percent, for players and balls the sheet puts beside it. */
  margin?: number;
};

export type DrillLayout = {
  margin?: number;
  shape: "rect" | "diamond";
  ratio: number;
  items: PitchItem[];
  trace: string | null;
  notes: NoteSection[];
  /** False when the sheet has no pitch diagram worth drawing. */
  pitch: boolean;
  /** Extra pitches on the same sheet, drawn after the main one. */
  diagrams?: Diagram[];
};

const layouts = raw as Record<string, DrillLayout>;

const empty: DrillLayout = {
  shape: "rect",
  ratio: 1.45,
  items: [],
  trace: null,
  notes: [],
  pitch: false,
};

/** Every pitch on the sheet, main one first, each with its own edit storage key. */
export function diagramsFor(slug: string, layout: DrillLayout): { key: string; diagram: Diagram }[] {
  const main: Diagram[] = layout.items.length > 0 ? [layout] : [];
  return [...main, ...(layout.diagrams ?? [])].map((diagram, index) => ({
    key: index === 0 ? slug : `${slug}~${index}`,
    diagram,
  }));
}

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

/** Fired with the pitch key whenever a saved pitch changes, so open boards can redraw. */
export const PITCH_CHANGE_EVENT = "elfc-pitch";

function announce(key: string) {
  window.dispatchEvent(new CustomEvent(PITCH_CHANGE_EVENT, { detail: key }));
}

export function writePitchOverride(slug: string, items: PitchItem[]) {
  window.localStorage.setItem(storageKey(slug), JSON.stringify(items));
  announce(slug);
}

export function clearPitchOverride(slug: string) {
  window.localStorage.removeItem(storageKey(slug));
  announce(slug);
}

/** The storage key's pitch key, for `storage` events from other tabs. */
export function pitchKeyFromStorage(storageKeyValue: string | null) {
  const prefix = "elfc-pitch:v2:";
  return storageKeyValue?.startsWith(prefix) ? storageKeyValue.slice(prefix.length) : null;
}

/** Every pitch of these drills, keyed as the board saves them, with the mapped items. */
export function pitchBases(slugs: string[]) {
  const bases = new Map<string, { slug: string; items: PitchItem[] }>();
  for (const slug of slugs) {
    const layout = layoutFor(slug);
    if (!layout.pitch) continue;
    for (const { key, diagram } of diagramsFor(slug, layout)) bases.set(key, { slug, items: diagram.items });
  }
  return bases;
}

/** This device's edits to these drills' pitches, as changes against the mapped pitch. */
export function collectPitchEdits(slugs: string[]): PitchEdits {
  const edits: PitchEdits = {};
  for (const [key, base] of pitchBases(slugs)) {
    const saved = readPitchOverride(key);
    const diff = saved ? diffItems(base.items, saved) : null;
    if (diff) edits[key] = diff;
  }
  return edits;
}

/** Save shared edits on this device, replacing any of its own for the same pitches. */
export function applyPitchEdits(edits: PitchEdits, slugs: string[]) {
  const bases = pitchBases(slugs);
  for (const [key, diff] of Object.entries(edits)) {
    const base = bases.get(key);
    if (base) writePitchOverride(key, applyDiff(base.items, diff));
  }
}

const BIB_FILL: Record<BibColor, string> = {
  red: "var(--color-bib-red)",
  blue: "var(--color-bib-blue)",
  yellow: "var(--color-bib-yellow)",
  green: "var(--color-bib-green)",
  purple: "var(--color-bib-purple)",
  orange: "var(--color-bib-orange)",
  white: "var(--color-bib-white)",
  cyan: "var(--color-bib-cyan)",
  lime: "var(--color-bib-lime)",
};

const BIB_FALLBACK = "var(--color-bib-black)";

export function bibFill(color: BibColor | string) {
  return BIB_FILL[color as BibColor] ?? BIB_FALLBACK;
}
