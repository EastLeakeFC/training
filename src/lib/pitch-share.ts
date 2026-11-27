/**
 * Pitch edits in a share link. Only the changes against the mapped pitch
 * travel: ids removed (`r`) and items moved, changed or added (`u`). Pure
 * functions, so they run under `node --test`; the browser side is in pitch.ts.
 */
import type { PitchItem } from "./pitch";

export type PitchDiff = { r?: string[]; u?: PitchItem[] };
/** Keyed by pitch key: the drill slug, or `slug~1` for a drill's second pitch. */
export type PitchEdits = Record<string, PitchDiff>;

const ITEM_TYPES = new Set([
  "player",
  "ball",
  "cone",
  "marker",
  "goal",
  "zone",
  "outline",
  "minigoal",
  "ring",
  "line",
  "text",
  "arrow",
]);
const NUMBER_FIELDS = ["x", "y", "x2", "y2", "w", "h", "cx", "cy", "angle", "size"] as const;
const POINT_FIELDS = ["points", "via"] as const;
const MAX_ITEMS = 200;
const KEY = /^[a-z0-9-]+(~\d{1,2})?$/;

function round(value: number) {
  return Math.round(value * 10) / 10;
}

function clampCoord(value: number) {
  return Math.min(150, Math.max(-50, value));
}

/** Rounds every number to 1 decimal so tiny drag noise doesn't count as an edit. */
function normalise(item: PitchItem): PitchItem {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(item)) {
    if (typeof value === "number") out[key] = round(value);
    else if (Array.isArray(value))
      out[key] = value.map((point) =>
        Array.isArray(point) ? point.map((n) => (typeof n === "number" ? round(n) : n)) : point,
      );
    else out[key] = value;
  }
  return out as PitchItem;
}

const same = (a: PitchItem, b: PitchItem) =>
  JSON.stringify(normalise(a)) === JSON.stringify(normalise(b));

/** What changed from `base` to `edited`, or null when nothing did. */
export function diffItems(base: PitchItem[], edited: PitchItem[]): PitchDiff | null {
  const byId = new Map(base.map((item) => [item.id, item]));
  const editedIds = new Set(edited.map((item) => item.id));
  const r = base.filter((item) => !editedIds.has(item.id)).map((item) => item.id);
  const u = edited
    .filter((item) => {
      const was = byId.get(item.id);
      return !was || !same(was, item);
    })
    .map(normalise);
  if (r.length === 0 && u.length === 0) return null;
  return { ...(r.length ? { r } : {}), ...(u.length ? { u } : {}) };
}

/** The mapped pitch with a diff applied: base order kept, new items at the end. */
export function applyDiff(base: PitchItem[], diff: PitchDiff): PitchItem[] {
  const removed = new Set(diff.r ?? []);
  const updates = new Map((diff.u ?? []).map((item) => [item.id, item]));
  const kept = base
    .filter((item) => !removed.has(item.id))
    .map((item) => updates.get(item.id) ?? item);
  const baseIds = new Set(base.map((item) => item.id));
  const added = (diff.u ?? []).filter((item) => !baseIds.has(item.id));
  return [...kept, ...added];
}

function toBase64Url(text: string) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodePitchEdits(edits: PitchEdits): string {
  return Object.keys(edits).length === 0 ? "" : toBase64Url(JSON.stringify(edits));
}

/** Keeps only well-formed items; anything odd in the link is dropped, never thrown. */
function cleanItem(raw: unknown): PitchItem | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  if (typeof item.id !== "string" || !item.id || item.id.length > 40) return null;
  if (typeof item.type !== "string" || !ITEM_TYPES.has(item.type)) return null;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(item)) {
    if ((NUMBER_FIELDS as readonly string[]).includes(key)) {
      if (typeof value !== "number" || !Number.isFinite(value)) return null;
      out[key] = key === "angle" || key === "size" ? value : clampCoord(value);
    } else if ((POINT_FIELDS as readonly string[]).includes(key)) {
      if (!Array.isArray(value) || value.length > 50) return null;
      const points = value.filter(
        (point): point is [number, number] =>
          Array.isArray(point) &&
          point.length === 2 &&
          point.every((n) => typeof n === "number" && Number.isFinite(n)),
      );
      out[key] = points.map(([x, y]) => [clampCoord(x), clampCoord(y)]);
    } else if (typeof value === "string") {
      out[key] = value.slice(0, 80);
    } else if (typeof value === "boolean") {
      out[key] = value;
    }
  }
  if (["outline"].includes(item.type)) {
    if (!Array.isArray(out.points) || (out.points as unknown[]).length < 2) return null;
  } else if (typeof out.x !== "number" || typeof out.y !== "number") {
    return null;
  }
  return out as PitchItem;
}

export function decodePitchEdits(value: unknown): PitchEdits {
  if (typeof value !== "string" || !value) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(fromBase64Url(value));
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const edits: PitchEdits = {};
  for (const [key, raw] of Object.entries(parsed as Record<string, unknown>)) {
    if (!KEY.test(key) || !raw || typeof raw !== "object") continue;
    const diff = raw as { r?: unknown; u?: unknown };
    const r = Array.isArray(diff.r)
      ? diff.r.filter((id): id is string => typeof id === "string").slice(0, MAX_ITEMS)
      : [];
    const u = Array.isArray(diff.u)
      ? diff.u
          .map(cleanItem)
          .filter((item): item is PitchItem => item !== null)
          .slice(0, MAX_ITEMS)
      : [];
    if (r.length || u.length)
      edits[key] = { ...(r.length ? { r } : {}), ...(u.length ? { u } : {}) };
  }
  return edits;
}

/** Drops the biggest pitches' edits until the link fits; `dropped` says whether any went. */
export function fitBudget(
  edits: PitchEdits,
  limit: number,
): { edits: PitchEdits; encoded: string; dropped: boolean } {
  const kept = { ...edits };
  let encoded = encodePitchEdits(kept);
  let dropped = false;
  while (encoded.length > limit && Object.keys(kept).length > 0) {
    const biggest = Object.keys(kept).sort(
      (a, b) => JSON.stringify(kept[b]).length - JSON.stringify(kept[a]).length,
    )[0];
    delete kept[biggest];
    dropped = true;
    encoded = encodePitchEdits(kept);
  }
  return { edits: kept, encoded, dropped };
}

/** Same edits on both sides, comparing what each would draw. */
export function sameEdits(base: PitchItem[], a: PitchDiff | undefined, b: PitchDiff | undefined) {
  const draw = (diff?: PitchDiff) =>
    JSON.stringify((diff ? applyDiff(base, diff) : base).map(normalise));
  return draw(a) === draw(b);
}

/** The link's edits (`p=`), kept only for these pitches: the shared session's drills. */
export function sharedEditsFor(param: unknown, pitchKeys: Iterable<string>): PitchEdits {
  const keys = new Set(pitchKeys);
  if (keys.size === 0) return {};
  return Object.fromEntries(
    Object.entries(decodePitchEdits(param)).filter(([pitch]) => keys.has(pitch)),
  );
}

export type PitchComparison = {
  /** True when using the link would change at least one of this device's pitches. */
  differs: boolean;
  /** Drills whose pitches come with edits in the link, each named once. */
  editedNames: string[];
  /** Of those, drills where this device has its own, different edits that would be replaced. */
  overwrites: string[];
};

/**
 * How the link's pitch edits compare with this device's own. Only pitches the
 * link carries edits for count; the device's other edits are left alone.
 */
export function comparePitchEdits({
  edits,
  bases,
  local,
  nameOf,
}: {
  edits: PitchEdits;
  bases: Map<string, { slug: string; items: PitchItem[] }>;
  local: PitchEdits;
  nameOf: (slug: string) => string;
}): PitchComparison {
  const editedNames = new Set<string>();
  const overwrites = new Set<string>();
  let differs = false;
  for (const [pitch, diff] of Object.entries(edits)) {
    const base = bases.get(pitch);
    if (!base) continue;
    const name = nameOf(base.slug);
    editedNames.add(name);
    if (!sameEdits(base.items, diff, local[pitch])) {
      differs = true;
      if (local[pitch]) overwrites.add(name);
    }
  }
  return { differs, editedNames: [...editedNames], overwrites: [...overwrites] };
}
