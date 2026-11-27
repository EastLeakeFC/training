/**
 * A training session: drills in running order, each with rough minutes, and
 * an optional start time. Pure functions only, so they run under `node --test`
 * without the catalogue; callers pass a `lookup` for drill names and phases.
 * The browser copy lives in `session-store.ts`.
 */
import type { Phase } from "./catalog";

export type SessionItem = { slug: string; minutes: number };
export type Session = { items: SessionItem[]; start?: string };

export type DrillInfo = { name: string; phase: Phase };
export type Lookup = (slug: string) => DrillInfo | undefined;

export const DEFAULT_MINUTES: Record<Phase, number> = { arrival: 15, game: 20, advanced: 20 };
export const MIN_MINUTES = 5;
export const MAX_MINUTES = 60;
export const STEP_MINUTES = 5;
export const MAX_ITEMS = 12;

export const EMPTY_SESSION: Session = { items: [] };

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function clampMinutes(value: number) {
  if (!Number.isFinite(value)) return MIN_MINUTES;
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(value)));
}

export function validStart(value: unknown): string | undefined {
  return typeof value === "string" && TIME.test(value) ? value : undefined;
}

/** Drops unknown drills and repeats, clamps minutes, and caps the length. */
export function cleanSession(raw: unknown, lookup: Lookup): Session {
  if (!raw || typeof raw !== "object") return EMPTY_SESSION;
  const value = raw as { items?: unknown; start?: unknown };
  const seen = new Set<string>();
  const items: SessionItem[] = [];
  if (Array.isArray(value.items)) {
    for (const entry of value.items) {
      if (!entry || typeof entry !== "object") continue;
      const { slug, minutes } = entry as { slug?: unknown; minutes?: unknown };
      if (typeof slug !== "string" || seen.has(slug)) continue;
      const drill = lookup(slug);
      if (!drill) continue;
      seen.add(slug);
      items.push({
        slug,
        minutes: typeof minutes === "number" ? clampMinutes(minutes) : DEFAULT_MINUTES[drill.phase],
      });
      if (items.length >= MAX_ITEMS) break;
    }
  }
  const start = validStart(value.start);
  return start ? { items, start } : { items };
}

export function addItem(session: Session, slug: string, lookup: Lookup): Session {
  const drill = lookup(slug);
  if (
    !drill ||
    session.items.some((item) => item.slug === slug) ||
    session.items.length >= MAX_ITEMS
  ) {
    return session;
  }
  return { ...session, items: [...session.items, { slug, minutes: DEFAULT_MINUTES[drill.phase] }] };
}

export function removeItem(session: Session, slug: string): Session {
  return { ...session, items: session.items.filter((item) => item.slug !== slug) };
}

export function moveItem(session: Session, slug: string, by: -1 | 1): Session {
  const from = session.items.findIndex((item) => item.slug === slug);
  const to = from + by;
  if (from < 0 || to < 0 || to >= session.items.length) return session;
  const items = [...session.items];
  const [item] = items.splice(from, 1);
  items.splice(to, 0, item);
  return { ...session, items };
}

export function setItemMinutes(session: Session, slug: string, minutes: number): Session {
  return {
    ...session,
    items: session.items.map((item) =>
      item.slug === slug ? { ...item, minutes: clampMinutes(minutes) } : item,
    ),
  };
}

export function setStartTime(session: Session, start: string | undefined): Session {
  const valid = validStart(start);
  return valid ? { ...session, start: valid } : { items: session.items };
}

export function sameSession(a: Session, b: Session) {
  return (
    a.start === b.start &&
    a.items.length === b.items.length &&
    a.items.every(
      (item, index) => item.slug === b.items[index].slug && item.minutes === b.items[index].minutes,
    )
  );
}

export function totalMinutes(session: Session) {
  return session.items.reduce((sum, item) => sum + item.minutes, 0);
}

/** "18:00" plus minutes, wrapping past midnight. */
export function addClock(start: string, minutes: number) {
  const [h, m] = start.split(":").map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export type TimelineRow = {
  slug: string;
  name: string;
  phase: Phase;
  minutes: number;
  /** Minutes from the start of the session. */
  offset: number;
  /** Clock times, when the session has a start time. */
  from?: string;
  to?: string;
};

export function timeline(session: Session, lookup: Lookup): TimelineRow[] {
  let offset = 0;
  const rows: TimelineRow[] = [];
  for (const item of session.items) {
    const drill = lookup(item.slug);
    if (!drill) continue;
    const row: TimelineRow = {
      slug: item.slug,
      name: drill.name,
      phase: drill.phase,
      minutes: item.minutes,
      offset,
    };
    if (session.start) {
      row.from = addClock(session.start, offset);
      row.to = addClock(session.start, offset + item.minutes);
    }
    rows.push(row);
    offset += item.minutes;
  }
  return rows;
}

export function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

export const MAX_NAME_LENGTH = 60;

/** A session name as stored: whitespace collapsed, trimmed, capped. Blank gives "". */
export function cleanName(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_NAME_LENGTH).trim();
}

/** Share link query: `s=slug~15,slug~20&t=18:00&n=U10%20Tuesday`. */
export function encodeSession(session: Session, name?: string) {
  const params = new URLSearchParams();
  params.set("s", session.items.map((item) => `${item.slug}~${item.minutes}`).join(","));
  if (session.start) params.set("t", session.start);
  const cleaned = cleanName(name);
  if (cleaned) params.set("n", cleaned);
  return params.toString().replace(/%7E/gi, "~").replace(/%2C/gi, ",").replace(/%3A/gi, ":");
}

export function decodeSession(s: unknown, t: unknown, lookup: Lookup): Session {
  if (typeof s !== "string" || !s) return EMPTY_SESSION;
  const items = s.split(",").map((piece) => {
    const [slug, minutes] = piece.split("~");
    const parsed = Number(minutes);
    return { slug: slug?.trim(), minutes: minutes && Number.isFinite(parsed) ? parsed : undefined };
  });
  return cleanSession({ items, start: t }, lookup);
}

/** "18:00–18:15" with a start time, otherwise "0–15 min" from the start. */
export function rowWhen(row: TimelineRow) {
  return row.from && row.to
    ? `${row.from}–${row.to}`
    : `${row.offset}–${row.offset + row.minutes} min`;
}

const PHASE_SHORT: Record<Phase, string> = {
  arrival: "Arrival",
  game: "Game related",
  advanced: "Advanced",
};

/** Plain text for WhatsApp, email or a note: one line per activity, then the link. */
export function shareText(session: Session, lookup: Lookup, url: string, name?: string) {
  const rows = timeline(session, lookup);
  const total = totalMinutes(session);
  const title = cleanName(name) || "East Leake FC training session";
  const lines = [`${title} (${formatDuration(total)})`, ""];
  for (const row of rows) {
    lines.push(`${rowWhen(row)}  ${row.name} · ${PHASE_SHORT[row.phase]} (${row.minutes} min)`);
  }
  lines.push("", `Open the session: ${url}`);
  return lines.join("\n");
}
