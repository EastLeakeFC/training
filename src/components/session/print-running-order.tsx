import { phaseLabel } from "@/lib/catalog";
import { formatDuration, rowWhen, type Session, type TimelineRow } from "@/lib/session";

/** Page 1 of the printout: the running order. Hidden on screen, where the cards show it. */
export function PrintRunningOrder({
  session,
  rows,
  total,
  name,
}: {
  session: Session;
  rows: TimelineRow[];
  total: number;
  name?: string;
}) {
  return (
    <header className="hidden print:block">
      <p className="text-xs font-semibold tracking-widest text-accent uppercase">East Leake FC</p>
      <h1 className="mt-1 font-display text-3xl font-extrabold">{name || "Training session"}</h1>
      <p className="mt-1 text-muted">
        {rows.length} {rows.length === 1 ? "activity" : "activities"} · {formatDuration(total)}
        {session.start ? ` · ${rows[0]?.from}–${rows[rows.length - 1]?.to}` : ""}
      </p>
      <table className="mt-4 w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs tracking-widest text-muted uppercase">
            <th className="py-2 pr-3 font-semibold">Time</th>
            <th className="py-2 pr-3 font-semibold">Activity</th>
            <th className="py-2 pr-3 font-semibold">Part</th>
            <th className="py-2 text-right font-semibold">Mins</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.slug} className="border-b border-line">
              <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{rowWhen(row)}</td>
              <td className="py-2 pr-3 font-semibold">{row.name}</td>
              <td className="py-2 pr-3 text-muted">{phaseLabel(row.phase)}</td>
              <td className="py-2 text-right tabular-nums">{row.minutes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </header>
  );
}
