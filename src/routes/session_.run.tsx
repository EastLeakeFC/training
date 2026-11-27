import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { RunActivity, RunSummary } from "@/components/session/run-view";
import { primeAudio, timeUpAlert, useWakeLock } from "@/lib/run-alerts";
import {
  addMinute,
  elapsedMs,
  finish,
  goTo,
  markAlerted,
  pause,
  remainingMs,
  resume,
  startRun,
  type RunState,
} from "@/lib/run-session";
import { clearRun, readRun, writeRun } from "@/lib/run-store";
import { timeline, totalMinutes } from "@/lib/session";
import { lookupDrill, useSessionLibrary } from "@/lib/session-store";

/**
 * Run mode: the open session one activity at a time, for the phone at the
 * touchline. Reads the session, never changes it; the run itself is saved so a
 * reload carries on where it was.
 */
export const Route = createFileRoute("/session_/run")({
  head: () => ({ meta: [{ title: "Run session · East Leake Training" }] }),
  component: RunPage,
});

const TWO_MINUTES = 120_000;

function RunPage() {
  const navigate = useNavigate();
  const { current } = useSessionLibrary();
  const rows = current ? timeline(current, lookupDrill) : [];
  const count = rows.length;
  const [mounted, setMounted] = useState(false);
  const [run, setRun] = useState<RunState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [announcement, setAnnouncement] = useState("");
  const warned = useRef<string | null>(null);

  useEffect(() => setMounted(true), []);

  // Pick up a saved run for this session, or start one.
  useEffect(() => {
    if (!current || count === 0) return;
    setRun((existing) => {
      if (existing && existing.sessionId === current.id) return existing;
      const saved = readRun(count);
      return saved && saved.sessionId === current.id && saved.finishedAt === null
        ? saved
        : startRun(current.id, Date.now());
    });
  }, [current, count]);

  useEffect(() => {
    if (run) writeRun(run);
  }, [run]);

  const running = Boolean(run && run.finishedAt === null);
  useWakeLock(running);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [running]);

  const row = run ? rows[run.index] : undefined;
  const remaining = run && row ? remainingMs(run, row.minutes, now) : 0;

  // Two-minute warning and time's up, once per activity.
  useEffect(() => {
    if (!run || !row || run.finishedAt !== null || run.pausedAt !== null) return;
    const key = `${run.index}:${run.extraMinutes}`;
    if (remaining <= 0 && !run.alerted) {
      timeUpAlert();
      setAnnouncement(`Time’s up for ${row.name}.`);
      setRun((state) => (state ? markAlerted(state) : state));
    } else if (remaining > 0 && remaining <= TWO_MINUTES && warned.current !== key) {
      warned.current = key;
      setAnnouncement(`2 minutes left on ${row.name}.`);
    }
  }, [remaining, run, row]);

  if (!mounted) return null;

  if (!current || count === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 pt-10">
        <h1 className="font-display text-2xl font-bold">Nothing to run</h1>
        <p className="mt-2 text-muted">Open a session with at least one activity first.</p>
        <Link
          to="/session"
          className="mt-4 inline-flex min-h-11 items-center rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink"
        >
          Back to the session
        </Link>
      </div>
    );
  }

  if (!run || !row) return null;

  const act = (change: (state: RunState, at: number) => RunState) => {
    primeAudio();
    const at = Date.now();
    setNow(at);
    setRun((state) => (state ? change(state, at) : state));
  };

  if (run.finishedAt !== null) {
    return (
      <RunSummary
        name={current.name}
        rows={rows}
        run={run}
        onDone={() => {
          clearRun();
          void navigate({ to: "/session" });
        }}
      />
    );
  }

  const doneBefore = rows.slice(0, run.index).reduce((sum, r) => sum + r.minutes, 0) * 60_000;
  const progress = (doneBefore + elapsedMs(run, now)) / (totalMinutes(current) * 60_000 || 1);

  return (
    <>
      <RunActivity
        name={current.name}
        rows={rows}
        run={run}
        remaining={remaining}
        progress={progress}
        onPauseToggle={() =>
          act((state, at) => (state.pausedAt === null ? pause(state, at) : resume(state, at)))
        }
        onPrevious={() => act((state, at) => goTo(state, state.index - 1, count, at))}
        onNext={() => act((state, at) => goTo(state, state.index + 1, count, at))}
        onAddMinute={() => act((state) => addMinute(state))}
        onEnd={() => {
          if (window.confirm("End the session and see how long each activity took?")) {
            act((state, at) => finish(state, at));
          }
        }}
      />
      <p className="sr-only" aria-live="assertive">
        {announcement}
      </p>
    </>
  );
}
