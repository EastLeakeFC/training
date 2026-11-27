/**
 * Named sessions. Each one is a row-shaped record (id, name, timestamps and
 * the plan) so the same shape can move to a database later. Pure functions:
 * callers pass the id and the time, which keeps them deterministic in tests.
 */
import { EMPTY_SESSION, cleanName, cleanSession, type Lookup, type Session } from "./session.ts";

export type SavedSession = Session & {
  /** Unique key; becomes the primary key if sessions move to a database. */
  id: string;
  name: string;
  /** ISO 8601. */
  createdAt: string;
  /** ISO 8601, bumped on every change. */
  updatedAt: string;
};

const ID = /^[A-Za-z0-9-]{8,64}$/;

export function newSession({
  id,
  now,
  name,
  from,
}: {
  id: string;
  now: string;
  name: string;
  from?: Session;
}): SavedSession {
  const plan = from ?? EMPTY_SESSION;
  return {
    id,
    name: cleanName(name) || "Session",
    items: [...plan.items],
    ...(plan.start ? { start: plan.start } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * `base` if free, else `base (2)`, `base (3)`… For the default "Session" it
 * numbers from 1 ("Session 1", "Session 2"), which reads better in a list.
 */
export function uniqueName(base: string, existing: Iterable<string>): string {
  const taken = new Set([...existing].map((name) => name.toLowerCase()));
  const clean = cleanName(base) || "Session";
  if (clean === "Session") {
    for (let n = 1; ; n++) if (!taken.has(`session ${n}`)) return `Session ${n}`;
  }
  if (!taken.has(clean.toLowerCase())) return clean;
  for (let n = 2; ; n++) {
    const suffix = ` (${n})`;
    const candidate = clean.slice(0, 60 - suffix.length).trim() + suffix;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** The same session with a new plan (items and start time). */
export function withPlan(session: SavedSession, plan: Session): SavedSession {
  const { id, name, createdAt, updatedAt } = session;
  return {
    id,
    name,
    items: plan.items,
    ...(plan.start ? { start: plan.start } : {}),
    createdAt,
    updatedAt,
  };
}

export function touch(session: SavedSession, now: string): SavedSession {
  return { ...session, updatedAt: now };
}

/** A blank name is ignored, so a session can't lose its name by accident. */
export function renameSession(session: SavedSession, name: string, now: string): SavedSession {
  const clean = cleanName(name);
  if (!clean || clean === session.name) return session;
  return { ...session, name: clean, updatedAt: now };
}

export function duplicateSession(
  session: SavedSession,
  { id, now, existingNames }: { id: string; now: string; existingNames: Iterable<string> },
): SavedSession {
  return newSession({
    id,
    now,
    name: uniqueName(`Copy of ${session.name}`, existingNames),
    from: session,
  });
}

function validDate(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

/** A stored row, checked: a bad id, name or date drops the row; the plan is cleaned. */
export function cleanSaved(raw: unknown, lookup: Lookup): SavedSession | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const name = cleanName(row.name);
  if (typeof row.id !== "string" || !ID.test(row.id) || !name) return null;
  if (!validDate(row.createdAt) || !validDate(row.updatedAt)) return null;
  const plan = cleanSession(row, lookup);
  return {
    id: row.id,
    name,
    items: plan.items,
    ...(plan.start ? { start: plan.start } : {}),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The old single session (`elfc-session:v1`) as "My session", or null if there's nothing worth keeping. */
export function migrateV1(
  raw: unknown,
  { id, now, lookup }: { id: string; now: string; lookup: Lookup },
): SavedSession | null {
  const plan = cleanSession(raw, lookup);
  if (plan.items.length === 0 && !plan.start) return null;
  return newSession({ id, now, name: "My session", from: plan });
}
