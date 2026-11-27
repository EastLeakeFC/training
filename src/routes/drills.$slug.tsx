import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { CoachingNotes } from "@/components/coaching-notes";
import { PitchBoard } from "@/components/pitch-board";
import { SessionToggle } from "@/components/session-toggle";
import { SiteHeader } from "@/components/site-header";
import {
  defaultSearch,
  displayName,
  elementLabel,
  findDrill,
  parseBoardSearch,
  phaseHeading,
  selectedIds,
  type BoardSearch,
} from "@/lib/catalog";
import { diagramsFor, layoutFor } from "@/lib/pitch";

/**
 * A pill opens the shortlist with just that element picked (`?e=<id>`). The
 * theme and the coach's part-of-session and match settings carry over, the
 * same way the nav brand and Drills link keep them; the text search is
 * cleared so it can't hide the drills the pill points at.
 */
const filterBy =
  (id: string) =>
  (prev: Partial<BoardSearch>): BoardSearch => ({ ...defaultSearch, ...prev, e: id, q: "" });

export const Route = createFileRoute("/drills/$slug")({
  validateSearch: parseBoardSearch,
  search: {
    middlewares: [stripSearchParams(defaultSearch)],
  },
  component: DrillPage,
});

function DrillPage() {
  const { slug } = Route.useParams();
  const search = Route.useSearch();
  const drill = findDrill(slug);
  const selected = selectedIds(search);
  const layout = drill ? layoutFor(slug) : null;
  const diagrams = drill && layout && layout.pitch ? diagramsFor(slug, layout) : [];
  const showPitch = diagrams.length > 0;

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main id="content" className="mx-auto max-w-5xl px-4 pt-4 pb-16 lg:max-w-[1120px] lg:px-5">
        <Link
          to="/"
          search={search}
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to shortlist
        </Link>

        {!drill || !layout ? (
          <div className="mt-6 rounded-card border border-line bg-surface px-5 py-8">
            <h1 className="font-display text-2xl font-bold">That drill isn’t in the catalogue</h1>
            <p className="mt-2 text-muted">It may have been renamed. Head back and pick from the shortlist.</p>
          </div>
        ) : (
          <>
            <p className="mt-4 text-xs font-semibold tracking-widest text-accent uppercase">
              {phaseHeading(drill.phase)}
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold text-balance sm:text-4xl">
              {displayName(drill.short)}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <SessionToggle slug={drill.slug} name={displayName(drill.short)} />
              <Link to="/session" className="text-sm font-semibold text-muted underline-offset-4 hover:underline">
                View session
              </Link>
            </div>
            {drill.elements.length > 0 ? (
              <ul className="mt-4 flex flex-wrap gap-2" aria-label="Coaching elements">
                {drill.elements.map((id) => {
                  const on = selected.includes(id);
                  return (
                    <li key={id}>
                      <Link
                        to="/"
                        search={filterBy(id)}
                        aria-label={`Show drills for ${elementLabel(id)}`}
                        className={
                          on
                            ? "inline-flex min-h-11 items-center rounded-full border border-accent bg-accent px-3 text-sm font-semibold text-accent-ink motion-safe:transition-[filter,box-shadow] hover:brightness-110 hover:shadow-[0_0_0_2px_var(--color-accent)]"
                            : "inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-3 text-sm font-medium text-ink motion-safe:transition-colors hover:border-accent hover:bg-bg hover:shadow-[inset_0_-2px_0_var(--color-accent)]"
                        }
                      >
                        {elementLabel(id)}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-muted">This drill has no coaching elements tagged yet.</p>
            )}

            {drill.sheetNote ? (
              <p
                role="note"
                className="mt-4 rounded-card border border-accent/50 bg-surface px-4 py-3 text-sm text-pretty text-ink"
              >
                {drill.sheetNote}
              </p>
            ) : null}

            {/*
              Mobile keeps one column: pitches, original sheet, then notes.
              Desktop puts the pitches on the left (spanning both rows) and the
              notes with the original sheet beside them on the right. Nothing is
              sticky: the header already is, and a pinned board slid under it
              and over the sheet.
            */}
            {showPitch ? (
              <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:grid-rows-[auto_1fr] lg:gap-6">
                <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-span-2 lg:row-start-1">
                  {diagrams.map(({ key, diagram }, index) => (
                    <PitchBoard
                      key={key}
                      slug={key}
                      layout={diagram}
                      title={diagram.title ?? (diagrams.length > 1 ? `Pitch ${index + 1}` : undefined)}
                    />
                  ))}
                </div>
                <OriginalDiagram
                  name={displayName(drill.short)}
                  images={drill.images}
                  title="Original diagram"
                  open={layout.notes.length === 0}
                  className="lg:col-start-2 lg:row-start-2"
                />
                <div className="min-w-0 lg:col-start-2 lg:row-start-1">
                  <CoachingNotes notes={layout.notes} pitch sheet={drill.images.length > 0} />
                </div>
              </div>
            ) : (
              <>
                <p className="mt-6 mb-4 text-sm text-pretty text-muted">
                  {drill.images.length > 0
                    ? "This one isn’t a single pitch, so the original sheet is the diagram."
                    : "This drill has no pitch diagram in the workbook."}
                </p>
                <div
                  className={
                    drill.images.length > 0
                      ? "grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-6"
                      : "lg:max-w-3xl"
                  }
                >
                  <div className="min-w-0">
                    <CoachingNotes notes={layout.notes} pitch={false} sheet={drill.images.length > 0} />
                  </div>
                  <OriginalDiagram
                    name={displayName(drill.short)}
                    images={drill.images}
                    title="Original sheet"
                    open
                    className=""
                  />
                </div>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function OriginalDiagram({
  name,
  images,
  title,
  open,
  className,
}: {
  name: string;
  images: string[];
  title: string;
  open: boolean;
  className: string;
}) {
  if (images.length === 0) return null;
  return (
    <details
      className={`min-w-0 rounded-card border border-line bg-surface px-4 py-3 ${className}`}
      {...(open ? { open: true } : {})}
    >
      <summary className="min-h-11 cursor-pointer text-sm font-semibold">{title}</summary>
      <div className="mt-3 space-y-3">
        {images.map((src) => (
          <img key={src} src={src} alt={`${name} original diagram`} className="w-full" />
        ))}
      </div>
    </details>
  );
}
