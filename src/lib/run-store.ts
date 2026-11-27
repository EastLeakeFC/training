import { useEffect, useState } from "react";
import { cleanRun, type RunState } from "@/lib/run-session";

/**
 * The run in progress, kept in this browser so a reload or an accidental
 * close picks it up again. One run per device; it belongs to one session.
 */
const RUN_KEY = "elfc-run:v1";

export function readRun(count: number): RunState | null {
  try {
    const raw = window.localStorage.getItem(RUN_KEY);
    return raw ? cleanRun(JSON.parse(raw), count) : null;
  } catch {
    return null;
  }
}

export function writeRun(run: RunState) {
  try {
    window.localStorage.setItem(RUN_KEY, JSON.stringify(run));
  } catch {
    // Storage blocked: the run still works until the page is closed.
  }
}

export function clearRun() {
  try {
    window.localStorage.removeItem(RUN_KEY);
  } catch {
    // Nothing to clear.
  }
}

/** Whether this session has an unfinished run saved, read after mount. */
export function useRunInProgress(sessionId: string | undefined, count: number): boolean {
  const [inProgress, setInProgress] = useState(false);
  useEffect(() => {
    const run = sessionId ? readRun(count) : null;
    setInProgress(Boolean(run && run.sessionId === sessionId && run.finishedAt === null));
  }, [sessionId, count]);
  return inProgress;
}
