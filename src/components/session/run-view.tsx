import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Pause, Play, Plus, Square, X } from "lucide-react";
import { ActivityPreview } from "@/components/session/activity-preview";
import { phaseLabel } from "@/lib/catalog";
import { formatClock, formatSpent, runSummary, type RunState } from "@/lib/run-session";
import { formatDuration, type TimelineRow } from "@/lib/session";

const control =
  "inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 text-base font-semibold text-ink disabled:opacity-30";

/** The activity on now: a big countdown, the drill, what's next, and the controls. */
export function RunActivity({
  name,
  rows,
  run,
  remaining,
  progress,
  onPauseToggle,
  onPrevious,
  onNext,
  onAddMinute,
  onEnd,
}: {
  name: string;
  rows: TimelineRow[];
  run: RunState;
  remaining: number;
  /** 0–1 through the whole session's planned time. */
  progress: number;
  onPauseToggle: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onAddMinute: () => void;
  onEnd: () => void;
}) {
  const row = rows[run.index];
  const next = rows[run.index + 1];
  const paused = run.pausedAt !== null;
  const over = remaining <= 0;
  const lastMinute = !over && remaining <= 60_000;
  const clockTone = over ? "text-orange-500" : lastMinute ? "text-amber-500" : "text-ink";

  return (
    <main id="content" className="mx-auto flex min-h-screen max-w-xl flex-col px-4 pt-3 pb-8">
      <div className="flex items-center gap-2">
        <Link
          to="/session"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-muted"
        >
          <X className="size-4" aria-hidden="true" />
          Exit
        </Link>
        <p className="ml-auto truncate text-sm font-semibold text-muted">{name}</p>
      </div>

      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken"
        role="progressbar"
        aria-label="Session progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        <div className="h-full bg-accent" style={{ width: `${Math.min(progress, 1) * 100}%` }} />
      </div>

      <p className="mt-4 text-sm font-semibold tracking-widest text-accent uppercase">
        {run.index + 1} of {rows.length} · {phaseLabel(row.phase)}
        {row.from ? (
          <span className="text-muted">
            {" "}
            · {row.from}–{row.to}
          </span>
        ) : null}
      </p>
      <h1 className="mt-1 font-display text-3xl font-extrabold text-balance">{row.name}</h1>

      <div className="mt-4 text-center">
        <p
          className={`font-display text-7xl font-extrabold tabular-nums sm:text-8xl ${clockTone}`}
          aria-hidden="true"
          data-testid="run-clock"
        >
          {formatClock(remaining)}
        </p>
        <p className="mt-1 text-sm font-semibold text-muted">
          {paused
            ? "Paused"
            : over
              ? "Time’s up: tap Next when the group is ready"
              : `of ${row.minutes + run.extraMinutes} min`}
        </p>
      </div>

      <div className="mt-5 flex gap-2">
        <button
          type="button"
          onClick={onPrevious}
          disabled={run.index === 0}
          className={control}
          aria-label="Previous activity"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onPauseToggle}
          className="inline-flex min-h-14 flex-[2] items-center justify-center gap-2 rounded-full bg-accent px-4 text-base font-semibold text-accent-ink"
        >
          {paused ? (
            <Play className="size-5" aria-hidden="true" />
          ) : (
            <Pause className="size-5" aria-hidden="true" />
          )}
          {paused ? "Resume" : "Pause"}
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={!next}
          className={control}
          aria-label="Next activity"
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={onAddMinute} className={control}>
          <Plus className="size-4" aria-hidden="true" />1 min
        </button>
        <button type="button" onClick={onEnd} className={control}>
          <Square className="size-4" aria-hidden="true" />
          End session
        </button>
      </div>

      {next ? (
        <p className="mt-5 rounded-card border border-line bg-surface px-4 py-3 text-sm">
          <span className="font-semibold tracking-widest text-muted uppercase">Next up</span>{" "}
          <span className="font-semibold text-ink">{next.name}</span>
          <span className="text-muted">
            {" "}
            · {phaseLabel(next.phase)} · {next.minutes} min
          </span>
        </p>
      ) : (
        <p className="mt-5 text-sm text-muted">Last activity. End the session when you’re done.</p>
      )}

      <div className="mt-2">
        <ActivityPreview slug={row.slug} />
      </div>
    </main>
  );
}

/** After End session: how long each activity took against the plan. */
export function RunSummary({
  name,
  rows,
  run,
  onDone,
}: {
  name: string;
  rows: TimelineRow[];
  run: RunState;
  onDone: () => void;
}) {
  const summary = runSummary(
    run,
    rows.map((row) => ({ name: row.name, minutes: row.minutes })),
  );
  return (
    <main id="content" className="mx-auto max-w-xl px-4 pt-6 pb-10">
      <p className="text-sm font-semibold tracking-widest text-accent uppercase">Session done</p>
      <h1 className="mt-1 font-display text-3xl font-extrabold text-balance">{name}</h1>
      <p className="mt-1 text-muted">
        Planned {formatDuration(summary.plannedMinutes)} · took {formatSpent(summary.actualMs)}
      </p>
      <table className="mt-5 w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs tracking-widest text-muted uppercase">
            <th className="py-2 pr-3 font-semibold">Activity</th>
            <th className="py-2 pr-3 text-right font-semibold">Planned</th>
            <th className="py-2 text-right font-semibold">Took</th>
          </tr>
        </thead>
        <tbody>
          {summary.rows.map((row, index) => (
            <tr key={`${row.name}-${index}`} className="border-b border-line">
              <td className="py-2 pr-3 font-semibold">{row.name}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{row.plannedMinutes} min</td>
              <td className="py-2 text-right tabular-nums">
                {row.actualMs > 0 ? formatSpent(row.actualMs) : "Skipped"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        type="button"
        onClick={onDone}
        className="mt-6 min-h-11 rounded-full bg-accent px-5 text-sm font-semibold text-accent-ink"
      >
        Back to the session
      </button>
    </main>
  );
}
