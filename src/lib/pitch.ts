import raw from "@/data/layouts.json";

export const BIB_COLORS = ["red", "blue", "yellow", "green", "purple", "orange", "white"] as const;

export type BibColor = (typeof BIB_COLORS)[number];

export type PitchItem =
  | { id: string; type: "player"; x: number; y: number; color: BibColor; label?: string }
  | { id: string; type: "ball"; x: number; y: number }
  | { id: string; type: "cone"; x: number; y: number; color?: ConeColor }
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

export const CONE_COLORS = ["white", "orange", "yellow", "red", "blue"] as const;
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
export function arrowPath(
  x: number,
  y: number,
  x2: number,
  y2: number,
  kind: ArrowKind | undefined,
  cx?: number,
  cy?: number,
) {
  const control = cx === undefined || cy === undefined ? null : { x: cx, y: cy };
  if (kind !== "dribble") {
    return control ? `M${x},${y} Q${cx},${cy} ${x2},${y2}` : `M${x},${y} L${x2},${y2}`;
  }
  const start = { x, y };
  const end = { x: x2, y: y2 };
  // Sample the centre line, then offset it sideways by a sine wave.
  const samples = 120;
  const centre: Point[] = [];
  for (let i = 0; i <= samples; i += 1) centre.push(along(start, end, control, i / samples));
  const lengths = [0];
  for (let i = 1; i < centre.length; i += 1) {
    lengths.push(lengths[i - 1] + Math.hypot(centre[i].x - centre[i - 1].x, centre[i].y - centre[i - 1].y));
  }
  const total = lengths[lengths.length - 1];
  if (total < 2) return `M${x},${y} L${x2},${y2}`;
  const amp = Math.min(1.4, total * 0.08);
  const wave = 4.5;
  const body = Math.max(0, total - 2.5);
  const parts = [`M${x},${y}`];
  for (let i = 1; i < centre.length; i += 1) {
    const s = lengths[i];
    if (s > body) break;
    const dx = centre[i].x - centre[i - 1].x;
    const dy = centre[i].y - centre[i - 1].y;
    const norm = Math.hypot(dx, dy) || 1;
    const off = Math.sin((s / wave) * Math.PI * 2) * amp * Math.min(1, (body - s) / 2 + 0.2);
    parts.push(`L${(centre[i].x - (dy / norm) * off).toFixed(2)},${(centre[i].y + (dx / norm) * off).toFixed(2)}`);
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
};

export type DrillLayout = {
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
