import { Minus, Plus } from "lucide-react";
import { MAX_MINUTES, MIN_MINUTES, STEP_MINUTES, type TimelineRow } from "@/lib/session";
import { sessionActions } from "@/lib/session-store";

export function MinutesStepper({ row }: { row: TimelineRow }) {
  return (
    <div
      className="flex items-center rounded-full border border-line bg-bg"
      role="group"
      aria-label={`${row.name} minutes`}
    >
      <button
        type="button"
        aria-label={`${STEP_MINUTES} minutes less`}
        disabled={row.minutes <= MIN_MINUTES}
        onClick={() => sessionActions.setMinutes(row.slug, row.minutes - STEP_MINUTES)}
        className="flex size-11 items-center justify-center rounded-full text-ink disabled:opacity-30"
      >
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <span className="w-14 text-center text-sm font-semibold tabular-nums" aria-live="polite">
        {row.minutes} min
      </span>
      <button
        type="button"
        aria-label={`${STEP_MINUTES} minutes more`}
        disabled={row.minutes >= MAX_MINUTES}
        onClick={() => sessionActions.setMinutes(row.slug, row.minutes + STEP_MINUTES)}
        className="flex size-11 items-center justify-center rounded-full text-ink disabled:opacity-30"
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
