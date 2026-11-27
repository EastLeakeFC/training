import { useSyncExternalStore } from "react";
import { displayName, findDrill } from "@/lib/catalog";
import {
  EMPTY_SESSION,
  addItem,
  moveItem,
  removeItem,
  sameSession,
  setItemMinutes,
  setStartTime,
  totalMinutes,
  type Lookup,
  type Session,
} from "@/lib/session";
import {
  duplicateSession,
  newSession,
  renameSession,
  touch,
  uniqueName,
  withPlan,
  type SavedSession,
} from "@/lib/session-library";
import {
  SESSION_KEY_PREFIX,
  localSessionRepository,
  newId,
  type SessionRepository,
} from "@/lib/session-repository";

/**
 * The coach's named sessions on this device, and which one is open. Components
 * read them through the hooks below and change them through the actions;
 * storage is behind `SessionRepository`, so a database can replace it later.
 */
const CHANGE_EVENT = "elfc-session";

export const lookupDrill: Lookup = (slug) => {
  const drill = findDrill(slug);
  return drill ? { name: displayName(drill.short), phase: drill.phase } : undefined;
};

let repository: SessionRepository | null = null;
function repo(): SessionRepository {
  repository ??= localSessionRepository(lookupDrill);
  return repository;
}

export type SessionSummary = {
  id: string;
  name: string;
  count: number;
  total: number;
  updatedAt: string;
};

export type SessionLibrary = {
  /** Newest edit first. */
  sessions: SessionSummary[];
  current: SavedSession | null;
};

const EMPTY_LIBRARY: SessionLibrary = { sessions: [], current: null };

let version = 0;
let cached: { version: number; library: SessionLibrary } = { version: -1, library: EMPTY_LIBRARY };

function getSnapshot(): SessionLibrary {
  if (cached.version === version) return cached.library;
  const rows = repo().list();
  const currentId = repo().currentId();
  const library: SessionLibrary = {
    sessions: rows
      .map((row) => ({
        id: row.id,
        name: row.name,
        count: row.items.length,
        total: totalMinutes(row),
        updatedAt: row.updatedAt,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    current: rows.find((row) => row.id === currentId) ?? null,
  };
  cached = { version, library };
  return library;
}

const getServerSnapshot = () => EMPTY_LIBRARY;

function changed() {
  version += 1;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(SESSION_KEY_PREFIX)) {
      version += 1;
      onChange();
    }
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

const now = () => new Date().toISOString();
const names = () =>
  repo()
    .list()
    .map((row) => row.name);

function createAndOpen(name: string, from?: Session): SavedSession {
  const session = newSession({ id: newId(), now: now(), name: uniqueName(name, names()), from });
  repo().save(session);
  repo().setCurrent(session.id);
  return session;
}

/** Apply a plan change to the open session; `create` opens a new one if none is open. */
function updateCurrent(change: (plan: Session) => Session, { create = false } = {}) {
  const id = repo().currentId();
  let current = id ? repo().get(id) : null;
  if (!current) {
    if (!create) return;
    current = createAndOpen("Session");
  }
  const plan = change(current);
  if (sameSession(plan, current)) {
    if (!id) changed();
    return;
  }
  repo().save(touch(withPlan(current, plan), now()));
  changed();
}

/** Changes to the open session. Add and toggle start a session if none is open. */
export const sessionActions = {
  add: (slug: string) => updateCurrent((s) => addItem(s, slug, lookupDrill), { create: true }),
  remove: (slug: string) => updateCurrent((s) => removeItem(s, slug)),
  toggle: (slug: string) =>
    updateCurrent(
      (s) =>
        s.items.some((item) => item.slug === slug)
          ? removeItem(s, slug)
          : addItem(s, slug, lookupDrill),
      { create: true },
    ),
  move: (slug: string, by: -1 | 1) => updateCurrent((s) => moveItem(s, slug, by)),
  setMinutes: (slug: string, minutes: number) =>
    updateCurrent((s) => setItemMinutes(s, slug, minutes)),
  setStart: (start: string | undefined) => updateCurrent((s) => setStartTime(s, start)),
  clear: () => updateCurrent(() => EMPTY_SESSION),
};

/** Managing the list of sessions. */
export const libraryActions = {
  create: () => {
    createAndOpen("Session");
    changed();
  },
  open: (id: string) => {
    repo().setCurrent(id);
    changed();
  },
  rename: (id: string, name: string) => {
    const row = repo().get(id);
    if (!row) return;
    const next = renameSession(row, name, now());
    if (next === row) return;
    repo().save(next);
    changed();
  },
  duplicate: (id: string) => {
    const row = repo().get(id);
    if (!row) return;
    const copy = duplicateSession(row, { id: newId(), now: now(), existingNames: names() });
    repo().save(copy);
    repo().setCurrent(copy.id);
    changed();
  },
  /** Deletes a session; if it was open, the next one in the list opens instead. */
  remove: (id: string) => {
    const order = repo()
      .list()
      .map((row) => row.id);
    const wasCurrent = repo().currentId() === id;
    repo().remove(id);
    if (wasCurrent) {
      const at = order.indexOf(id);
      const rest = order.filter((other) => other !== id);
      repo().setCurrent(rest[at] ?? rest[at - 1] ?? null);
    }
    changed();
  },
  /** A session from a shared link, saved alongside the coach's own and opened. */
  saveShared: (plan: Session, name: string) => {
    createAndOpen(name || "Shared session", plan);
    changed();
  },
};

export function useSessionLibrary(): SessionLibrary {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** The open session's plan, or an empty one when none is open. */
export function useSession(): Session {
  return useSessionLibrary().current ?? EMPTY_SESSION;
}
