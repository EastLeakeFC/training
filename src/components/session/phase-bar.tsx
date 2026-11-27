import { phaseLabel, type Phase } from "@/lib/catalog";
import type { TimelineRow } from "@/lib/session";

const PHASE_BAR: Record<Phase, string> = {
  arrival: "bg-accent",
  game: "bg-pitch",
  advanced: "bg-ink",
};

/** How the session's time splits across activities, coloured by part. */
export function PhaseBar({ rows, total }: { rows: TimelineRow[]; total: number }) {
  return (
    <div
      className="mt-4 flex h-3 overflow-hidden rounded-full bg-sunken print:hidden"
      aria-hidden="true"
    >
      {rows.map((row) => (
        <span
          key={row.slug}
          className={`${PHASE_BAR[row.phase]} border-r-2 border-bg last:border-r-0`}
          style={{ width: `${(row.minutes / total) * 100}%` }}
        />
      ))}
    </div>
  );
}

export function PhaseLegend() {
  return (
    <p
      className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted print:hidden"
      aria-hidden="true"
    >
      {(["arrival", "game", "advanced"] as Phase[]).map((phase) => (
        <span key={phase} className="inline-flex items-center gap-1.5">
          <span className={`size-2.5 rounded-full ${PHASE_BAR[phase]}`} />
          {phaseLabel(phase)}
        </span>
      ))}
    </p>
  );
}
