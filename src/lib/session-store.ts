import { useSyncExternalStore } from "react";
import { displayName, findDrill } from "@/lib/catalog";
import {
  EMPTY_SESSION,
  addItem,
  cleanSession,
  moveItem,
  removeItem,
  setItemMinutes,
  setStartTime,
  type Lookup,
  type Session,
} from "@/lib/session";

/**
 * The coach's working session, kept in this browser only (like pitch edits).
 * One session per device; a shared link can replace it.
 */
const STORAGE_KEY = "elfc-session:v1";
const CHANGE_EVENT = "elfc-session";

export const lookupDrill: Lookup = (slug) => {
  const drill = findDrill(slug);
  return drill ? { name: displayName(drill.short), phase: drill.phase } : undefined;
};

let cachedRaw: string | null = null;
let cachedSession: Session = EMPTY_SESSION;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): Session {
  const raw = readRaw();
  if (raw === cachedRaw) return cachedSession;
  cachedRaw = raw;
  try {
    cachedSession = raw ? cleanSession(JSON.parse(raw), lookupDrill) : EMPTY_SESSION;
  } catch {
    cachedSession = EMPTY_SESSION;
  }
  return cachedSession;
}

const getServerSnapshot = () => EMPTY_SESSION;

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function write(next: Session) {
  try {
    if (next.items.length === 0 && !next.start) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage blocked (private mode, quota): the change lasts until reload.
    cachedRaw = JSON.stringify(next);
    cachedSession = next;
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

const update = (change: (session: Session) => Session) => write(change(getSnapshot()));

export const sessionActions = {
  add: (slug: string) => update((s) => addItem(s, slug, lookupDrill)),
  remove: (slug: string) => update((s) => removeItem(s, slug)),
  toggle: (slug: string) =>
    update((s) =>
      s.items.some((item) => item.slug === slug)
        ? removeItem(s, slug)
        : addItem(s, slug, lookupDrill),
    ),
  move: (slug: string, by: -1 | 1) => update((s) => moveItem(s, slug, by)),
  setMinutes: (slug: string, minutes: number) => update((s) => setItemMinutes(s, slug, minutes)),
  setStart: (start: string | undefined) => update((s) => setStartTime(s, start)),
  replace: (session: Session) => write(cleanSession(session, lookupDrill)),
  clear: () => write(EMPTY_SESSION),
};

export function useSession(): Session {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
