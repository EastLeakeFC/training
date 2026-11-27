import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Printer } from "lucide-react";
import { CoachingNotes } from "@/components/coaching-notes";
import { PitchBoard } from "@/components/pitch-board";
import { SiteHeader } from "@/components/site-header";
import { displayName, findDrill, phaseHeading, phaseLabel } from "@/lib/catalog";
import { diagramsFor, layoutFor } from "@/lib/pitch";
import { formatDuration, rowWhen, timeline, totalMinutes, type TimelineRow } from "@/lib/session";
import { lookupDrill, useSession } from "@/lib/session-store";

/**
 * The session as a printable sheet: running order on page 1, then one page per
 * activity with its pitch (as the coach last edited it) and coaching card.
 * The browser's Print → Save as PDF turns it into a file to send on.
 */
export const Route = createFileRoute("/session_/print")({
  head: () => ({ meta: [{ title: "Session sheet · East Leake Training" }] }),
  component: PrintPage,
});

function PrintPage() {
  const session = useSession();
  const rows = timeline(session, lookupDrill);
  const total = totalMinutes(session);

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main id="content" className="print-sheet mx-auto max-w-3xl px-4 pt-4 pb-16">
        <div className="flex flex-wrap items-center gap-3 print:hidden">
          <Link
            to="/session"
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to session
          </Link>
          {rows.length > 0 ? (
            <button
              type="button"
              onClick={() => window.print()}
              className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink"
            >
              <Printer className="size-4" aria-hidden="true" />
              Print / Save as PDF
            </button>
          ) : null}
        </div>

        {rows.length === 0 ? (
          <div className="mt-6 rounded-card border border-line bg-surface px-5 py-8">
            <h1 className="font-display text-xl font-bold">Nothing to print yet</h1>
            <p className="mt-2 text-pretty text-muted">
              Add drills to your session first, then come back here to print it.
            </p>
          </div>
        ) : (
          <>
            <header className="mt-6 print:mt-0">
              <p className="text-xs font-semibold tracking-widest text-accent uppercase">
                East Leake FC
              </p>
              <h1 className="mt-1 font-display text-3xl font-extrabold">Training session</h1>
              <p className="mt-1 text-muted">
                {rows.length} {rows.length === 1 ? "activity" : "activities"} ·{" "}
                {formatDuration(total)}
                {session.start ? ` · ${rows[0].from}–${rows[rows.length - 1].to}` : ""}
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

            {rows.map((row, index) => (
              <Activity key={row.slug} row={row} number={index + 1} />
            ))}
          </>
        )}
      </main>
    </div>
  );
}

function Activity({ row, number }: { row: TimelineRow; number: number }) {
  const drill = findDrill(row.slug);
  if (!drill) return null;
  const layout = layoutFor(row.slug);
  const diagrams = layout.pitch ? diagramsFor(row.slug, layout) : [];
  const name = displayName(drill.short);

  return (
    <article className="print-activity mt-10 border-t border-line pt-6">
      <p className="text-sm font-semibold tabular-nums text-muted">
        {number}. {rowWhen(row)} · {phaseHeading(row.phase)} · {row.minutes} min
      </p>
      <h2 className="mt-1 font-display text-2xl font-extrabold">{name}</h2>
      {drill.sheetNote ? (
        <p className="mt-2 text-sm text-pretty text-muted">{drill.sheetNote}</p>
      ) : null}

      <div className={diagrams.length > 1 ? "print-pitches print-pitches-many mt-3" : "print-pitches mt-3"}>
        {diagrams.length > 0 ? (
          diagrams.map(({ key, diagram }, i) => (
            <PitchBoard
              key={key}
              slug={key}
              layout={diagram}
              readOnly
              title={diagram.title ?? (diagrams.length > 1 ? `Pitch ${i + 1}` : undefined)}
            />
          ))
        ) : drill.images[0] ? (
          <img
            src={drill.images[0]}
            alt={`${name} original sheet`}
            className="print-sheet-image mx-auto w-full rounded-card border border-line object-contain"
          />
        ) : null}
      </div>

      <div className="print-notes mt-3">
        <CoachingNotes notes={layout.notes} pitch={false} sheet={drill.images.length > 0} />
      </div>
    </article>
  );
}
