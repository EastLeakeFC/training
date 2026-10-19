import raw from "@/data/layouts.json";

export const BIB_COLORS = ["red", "blue", "yellow", "green", "purple", "orange", "white"] as const;

export type BibColor = (typeof BIB_COLORS)[number];

export type PitchItem =
  | { id: string; type: "player"; x: number; y: number; color: BibColor; label?: string }
  | { id: string; type: "ball"; x: number; y: number }
  | { id: string; type: "cone"; x: number; y: number; color?: ConeColor }
  | { id: string; type: "goal"; x: number; y: number; w: number; h: number }
  | { id: string; type: "zone"; x: number; y: number; w: number; h: number }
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
  | {
      id: string;
      type: "arrow";
      x: number;
      y: number;
      x2: number;
      y2: number;
      kind?: ArrowKind;
      tone?: LineTone;
    };

/** How the sheets draw movement: pass is solid, run is dashed, dribble is a dashed wave. */
export const ARROW_KINDS = ["pass", "run", "dribble"] as const;
export type ArrowKind = (typeof ARROW_KINDS)[number];

/** Stroke colour of a line or arrow on the sheet: steel blue, black, or white. */
export type LineTone = "blue" | "dark" | "light";

export const CONE_COLORS = ["white", "orange", "yellow", "red", "blue"] as const;
export type ConeColor = (typeof CONE_COLORS)[number];

const LINE_STROKE: Record<LineTone, string> = {
  blue: "var(--color-pitch-arrow)",
  dark: "var(--color-pitch-ink)",
  light: "var(--color-pitch-line)",
};

export function lineStroke(tone: LineTone | undefined, fallback: LineTone) {
  return LINE_STROKE[tone ?? fallback];
}

/** Dash pattern for an arrow kind, in viewBox units. */
export function arrowDash(kind: ArrowKind | undefined) {
  if (kind === "run") return "1.6 1.1";
  if (kind === "dribble") return "1.1 0.8";
  return undefined;
}

/**
 * The drawn path for an arrow. A dribble is a sine wave along the segment that
 * settles to a straight tail so the arrowhead points along the move.
 */
export function arrowPath(
  x: number,
  y: number,
  x2: number,
  y2: number,
  kind: ArrowKind | undefined,
) {
  if (kind !== "dribble") return `M${x},${y} L${x2},${y2}`;
  const dx = x2 - x;
  const dy = y2 - y;
  const length = Math.hypot(dx, dy);
  if (length < 2) return `M${x},${y} L${x2},${y2}`;
  const ux = dx / length;
  const uy = dy / length;
  const amp = Math.min(1.4, length * 0.08);
  const wave = 4.5;
  const body = Math.max(0, length - 2.5);
  const steps = Math.max(8, Math.round(body * 1.5));
  const parts = [`M${x},${y}`];
  for (let i = 1; i <= steps; i += 1) {
    const t = (i / steps) * body;
    const off = Math.sin((t / wave) * Math.PI * 2) * amp * Math.min(1, (body - t) / 2 + 0.2);
    parts.push(`L${(x + ux * t - uy * off).toFixed(2)},${(y + uy * t + ux * off).toFixed(2)}`);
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

const empty: DrillLayout = {
  shape: "rect",
  ratio: 1.45,
  items: [],
  trace: null,
  notes: [],
  pitch: false,
};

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
