/**
 * Running a session at training: which activity is on, and how long it has
 * left. Timing is worked out from timestamps (start, pauses, extra time), not a
 * ticking counter, so it stays right when the phone sleeps or the tab is in
 * the background. Pure functions; times are milliseconds since the epoch.
 */

export type RunState = {
  /** The saved session being run. */
  sessionId: string;
  /** Index into the session's activities. */
  index: number;
  /** When the current activity started. */
  activityStartedAt: number;
  /** Set while paused. */
  pausedAt: number | null;
  /** Total paused time in the current activity. */
  pausedMs: number;
  /** Minutes added with +1 min, for the current activity. */
  extraMinutes: number;
  /** Actual time spent on each activity left so far, by index. */
  actualMs: Record<number, number>;
  /** The "time's up" alert has fired for the current activity. */
  alerted: boolean;
  /** Set when the coach ends the session; the summary shows. */
  finishedAt: number | null;
};

const MINUTE = 60_000;

export function startRun(sessionId: string, now: number): RunState {
  return {
    sessionId,
    index: 0,
    activityStartedAt: now,
    pausedAt: null,
    pausedMs: 0,
    extraMinutes: 0,
    actualMs: {},
    alerted: false,
    finishedAt: null,
  };
}

/** Time spent on the current activity, not counting pauses. */
export function elapsedMs(state: RunState, now: number): number {
  const until = state.finishedAt ?? state.pausedAt ?? now;
  return Math.max(0, until - state.activityStartedAt - state.pausedMs);
}

/** Time left on the current activity; negative once it runs over. */
export function remainingMs(state: RunState, plannedMinutes: number, now: number): number {
  return (plannedMinutes + state.extraMinutes) * MINUTE - elapsedMs(state, now);
}

export function pause(state: RunState, now: number): RunState {
  return state.pausedAt !== null || state.finishedAt !== null ? state : { ...state, pausedAt: now };
}

export function resume(state: RunState, now: number): RunState {
  if (state.pausedAt === null) return state;
  return { ...state, pausedAt: null, pausedMs: state.pausedMs + (now - state.pausedAt) };
}

/** +1 min: more time for this activity in this run only; the plan isn't changed. */
export function addMinute(state: RunState): RunState {
  return { ...state, extraMinutes: state.extraMinutes + 1, alerted: false };
}

export function markAlerted(state: RunState): RunState {
  return state.alerted ? state : { ...state, alerted: true };
}

/**
 * Move to another activity. The time spent on the one being left is kept
 * (added to, if the coach comes back to it), and the new one starts running.
 */
export function goTo(state: RunState, index: number, count: number, now: number): RunState {
  const target = Math.min(Math.max(index, 0), Math.max(count - 1, 0));
  if (target === state.index || state.finishedAt !== null) return state;
  const spent = elapsedMs(state, now);
  return {
    ...state,
    index: target,
    activityStartedAt: now,
    pausedAt: null,
    pausedMs: 0,
    extraMinutes: 0,
    alerted: false,
    actualMs: { ...state.actualMs, [state.index]: (state.actualMs[state.index] ?? 0) + spent },
  };
}

export function finish(state: RunState, now: number): RunState {
  if (state.finishedAt !== null) return state;
  const spent = elapsedMs(state, now);
  return {
    ...state,
    pausedAt: null,
    finishedAt: now,
    actualMs: { ...state.actualMs, [state.index]: (state.actualMs[state.index] ?? 0) + spent },
  };
}

export type SummaryRow = { name: string; plannedMinutes: number; actualMs: number };

/** Planned against actual for every activity, in running order. */
export function runSummary(
  state: RunState,
  activities: { name: string; minutes: number }[],
): { rows: SummaryRow[]; plannedMinutes: number; actualMs: number } {
  const rows = activities.map((activity, index) => ({
    name: activity.name,
    plannedMinutes: activity.minutes,
    actualMs: state.actualMs[index] ?? 0,
  }));
  return {
    rows,
    plannedMinutes: rows.reduce((sum, row) => sum + row.plannedMinutes, 0),
    actualMs: rows.reduce((sum, row) => sum + row.actualMs, 0),
  };
}

/** "12:05" counting down; "+1:30" once over time. Rounds up so 0:00 means time's up. */
export function formatClock(ms: number): string {
  const over = ms < 0;
  const seconds = over ? Math.floor(-ms / 1000) : Math.ceil(ms / 1000);
  const text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return over ? `+${text}` : text;
}

/** "18 min", "1 hr 5 min", or "45 s" under a minute: for the summary. */
export function formatSpent(ms: number): string {
  const minutes = Math.round(ms / MINUTE);
  if (ms < MINUTE) return `${Math.round(ms / 1000)} s`;
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** A stored run, checked; anything malformed gives null so a fresh run starts. */
export function cleanRun(raw: unknown, count: number): RunState | null {
  if (!raw || typeof raw !== "object") return null;
  const run = raw as Record<string, unknown>;
  if (typeof run.sessionId !== "string" || !run.sessionId) return null;
  if (!finite(run.index) || !finite(run.activityStartedAt) || !finite(run.pausedMs)) return null;
  if (count === 0) return null;
  const actualMs: Record<number, number> = {};
  if (run.actualMs && typeof run.actualMs === "object") {
    for (const [key, value] of Object.entries(run.actualMs as Record<string, unknown>)) {
      const index = Number(key);
      if (Number.isInteger(index) && index >= 0 && index < count && finite(value) && value >= 0) {
        actualMs[index] = value;
      }
    }
  }
  return {
    sessionId: run.sessionId,
    index: Math.min(Math.max(Math.trunc(run.index), 0), count - 1),
    activityStartedAt: run.activityStartedAt,
    pausedAt: finite(run.pausedAt) ? run.pausedAt : null,
    pausedMs: Math.max(0, run.pausedMs),
    extraMinutes: finite(run.extraMinutes) ? Math.max(0, Math.trunc(run.extraMinutes)) : 0,
    actualMs,
    alerted: run.alerted === true,
    finishedAt: finite(run.finishedAt) ? run.finishedAt : null,
  };
}
