import type { LoggedError } from "@/lib/report";

/**
 * The last few JavaScript errors on this visit, for the problem report. Kept in
 * memory and mirrored to sessionStorage, because a coach often reloads after
 * something breaks and then reports it.
 */
const KEY = "elfc-errors";
const MAX = 5;

let errors: LoggedError[] | null = null;
let installed = false;

function load(): LoggedError[] {
  if (errors) return errors;
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(KEY) ?? "[]");
    errors = Array.isArray(parsed)
      ? parsed.filter(
          (entry): entry is LoggedError =>
            entry && typeof entry.at === "string" && typeof entry.message === "string",
        )
      : [];
  } catch {
    errors = [];
  }
  return errors;
}

function save() {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(errors ?? []));
  } catch {
    // Storage blocked: errors still count for this page.
  }
}

/** Logs an error (anything thrown or rejected), oldest dropped past five. */
export function recordError(error: unknown) {
  const message =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === "string"
        ? error
        : (() => {
            try {
              return JSON.stringify(error) ?? String(error);
            } catch {
              return String(error);
            }
          })();
  const stack = error instanceof Error && error.stack ? error.stack.slice(0, 1500) : undefined;
  const entry: LoggedError = {
    at: new Date().toLocaleTimeString("en-GB", { hour12: false }),
    message: message.slice(0, 300),
    ...(stack ? { stack } : {}),
  };
  const list = load();
  const last = list[list.length - 1];
  if (last && last.message === entry.message && last.stack === entry.stack) return;
  errors = [...list, entry].slice(-MAX);
  save();
}

export function recentErrors(): LoggedError[] {
  return [...load()];
}

/** Starts catching uncaught errors and rejected promises. Safe to call more than once. */
export function installErrorLog() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (event) => recordError(event.error ?? event.message));
  window.addEventListener("unhandledrejection", (event) => recordError(event.reason));
}
