import { X } from "lucide-react";
import { formatDuration, type Session, type TimelineRow } from "@/lib/session";
import { sessionActions } from "@/lib/session-store";

/** Start time, total and Clear session. Screen only. */
export function SessionSummary({
  session,
  rows,
  total,
}: {
  session: Session;
  rows: TimelineRow[];
  total: number;
}) {
  return (
    <div className="mt-6 flex flex-wrap items-end gap-4 rounded-card border border-line bg-surface p-4 print:hidden">
      <div>
        <label
          htmlFor="session-start"
          className="block text-xs font-semibold tracking-widest text-muted uppercase"
        >
          Start time
        </label>
        <div className="mt-1 flex items-center gap-1">
          <input
            id="session-start"
            type="time"
            step={300}
            value={session.start ?? ""}
            onChange={(event) => sessionActions.setStart(event.target.value || undefined)}
            className="min-h-11 rounded-lg border border-line bg-bg px-3 text-sm text-ink tabular-nums"
          />
          {session.start ? (
            <button
              type="button"
              onClick={() => sessionActions.setStart(undefined)}
              aria-label="Clear start time"
              className="flex size-11 items-center justify-center rounded-full text-muted"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
      <div>
        <p className="text-xs font-semibold tracking-widest text-muted uppercase">Total</p>
        <p className="mt-1 font-display text-2xl font-extrabold tabular-nums" aria-live="polite">
          {formatDuration(total)}
          {session.start ? (
            <span className="ml-2 text-base font-semibold text-muted">
              {rows[0]?.from}–{rows[rows.length - 1]?.to}
            </span>
          ) : null}
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          if (window.confirm("Clear every activity from this session?")) sessionActions.clear();
        }}
        className="ml-auto min-h-11 px-2 text-sm font-semibold text-muted"
      >
        Clear session
      </button>
    </div>
  );
}
