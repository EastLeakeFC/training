import { cleanSaved, migrateV1, type SavedSession } from "@/lib/session-library";
import type { Lookup } from "@/lib/session";

/**
 * Where named sessions are kept. Today it's this browser's localStorage; a
 * database-backed version can implement the same interface later, and the
 * store (session-store.ts) is the only thing that talks to it.
 */
export interface SessionRepository {
  /** Every session on this device, in the device's order. */
  list(): SavedSession[];
  get(id: string): SavedSession | null;
  /** Insert or update. */
  save(session: SavedSession): void;
  remove(id: string): void;
  /** The session open on this device, if any. */
  currentId(): string | null;
  setCurrent(id: string | null): void;
}

/** Every key this repository writes starts with this, for `storage` events. */
export const SESSION_KEY_PREFIX = "elfc-session";

const INDEX_KEY = "elfc-sessions:v2";
const V1_KEY = "elfc-session:v1";
const rowKey = (id: string) => `elfc-session:v2:${id}`;

type Index = { order: string[]; currentId: string | null };

export function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * localStorage, with an in-memory fallback when storage is blocked (private
 * mode, quota), so the page still works until it's reloaded.
 */
export function localSessionRepository(lookup: Lookup): SessionRepository {
  const memory = new Map<string, string>();

  const getItem = (key: string) => {
    try {
      return window.localStorage.getItem(key) ?? memory.get(key) ?? null;
    } catch {
      return memory.get(key) ?? null;
    }
  };
  const setItem = (key: string, value: string) => {
    try {
      window.localStorage.setItem(key, value);
      memory.delete(key);
    } catch {
      memory.set(key, value);
    }
  };
  const removeItem = (key: string) => {
    memory.delete(key);
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Nothing more to do.
    }
  };

  const parse = (value: string | null): unknown => {
    if (!value) return null;
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  };

  const writeIndex = (index: Index) => setItem(INDEX_KEY, JSON.stringify(index));

  /** The index, created on first use; an old single session becomes "My session". */
  const readIndex = (): Index => {
    const raw = parse(getItem(INDEX_KEY)) as Partial<Index> | null;
    if (raw && Array.isArray(raw.order)) {
      const order = raw.order.filter((id): id is string => typeof id === "string");
      const currentId =
        typeof raw.currentId === "string" && order.includes(raw.currentId) ? raw.currentId : null;
      return { order, currentId };
    }
    const migrated = migrateV1(parse(getItem(V1_KEY)), {
      id: newId(),
      now: new Date().toISOString(),
      lookup,
    });
    const index: Index = migrated
      ? { order: [migrated.id], currentId: migrated.id }
      : { order: [], currentId: null };
    if (migrated) setItem(rowKey(migrated.id), JSON.stringify(migrated));
    writeIndex(index);
    removeItem(V1_KEY);
    return index;
  };

  const get = (id: string) => cleanSaved(parse(getItem(rowKey(id))), lookup);

  return {
    list: () =>
      readIndex()
        .order.map(get)
        .filter((row): row is SavedSession => row !== null),
    get,
    save(session) {
      setItem(rowKey(session.id), JSON.stringify(session));
      const index = readIndex();
      if (!index.order.includes(session.id))
        writeIndex({ ...index, order: [...index.order, session.id] });
    },
    remove(id) {
      removeItem(rowKey(id));
      const index = readIndex();
      writeIndex({
        order: index.order.filter((other) => other !== id),
        currentId: index.currentId === id ? null : index.currentId,
      });
    },
    currentId: () => {
      const index = readIndex();
      return index.currentId && get(index.currentId) ? index.currentId : null;
    },
    setCurrent(id) {
      const index = readIndex();
      writeIndex({ ...index, currentId: id && index.order.includes(id) ? id : null });
    },
  };
}
