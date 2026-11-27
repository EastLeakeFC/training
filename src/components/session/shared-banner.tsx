import { phaseLabel } from "@/lib/catalog";
import { formatDuration, rowWhen, timeline, totalMinutes, type Session } from "@/lib/session";
import { lookupDrill } from "@/lib/session-store";

/** Shown when a shared session link is opened: the plan, and whether to take it on. */
export function SharedBanner({
  shared,
  replacing,
  editedNames,
  overwrites,
  onUse,
  onKeep,
}: {
  shared: Session;
  replacing: boolean;
  /** Drills whose pitches come with edits in the link. */
  editedNames: string[];
  /** Of those, the ones this device has its own edits for, which would be replaced. */
  overwrites: string[];
  onUse: () => void;
  onKeep: () => void;
}) {
  const rows = timeline(shared, lookupDrill);
  return (
    <section
      aria-label="Shared session"
      className="mt-6 rounded-card border border-accent bg-surface p-4 print:hidden"
    >
      <p className="text-xs font-semibold tracking-widest text-accent uppercase">Shared with you</p>
      <h2 className="mt-1 font-display text-lg font-bold">
        {rows.length} {rows.length === 1 ? "activity" : "activities"} ·{" "}
        {formatDuration(totalMinutes(shared))}
      </h2>
      <ol className="mt-3 space-y-1 text-sm">
        {rows.map((row) => (
          <li key={row.slug} className="flex gap-3">
            <span className="w-24 shrink-0 tabular-nums text-muted">{rowWhen(row)}</span>
            <span className="min-w-0">
              <span className="font-semibold">{row.name}</span>
              <span className="text-muted"> · {phaseLabel(row.phase)}</span>
            </span>
          </li>
        ))}
      </ol>
      {editedNames.length > 0 ? (
        <p className="mt-3 text-sm text-pretty text-muted">
          Includes edited pitches for {editedNames.join(", ")}.
          {overwrites.length > 0 ? (
            <span className="font-semibold text-ink">
              {" "}
              Using it replaces your own edits to {overwrites.join(", ")}.
            </span>
          ) : null}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onUse}
          className="min-h-11 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink"
        >
          {replacing ? "Use this instead of mine" : "Use this session"}
        </button>
        {replacing ? (
          <button
            type="button"
            onClick={onKeep}
            className="min-h-11 px-3 text-sm font-semibold text-muted"
          >
            Keep mine
          </button>
        ) : null}
      </div>
    </section>
  );
}
