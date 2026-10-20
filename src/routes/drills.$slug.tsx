import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { CoachingNotes } from "@/components/coaching-notes";
import { PitchBoard } from "@/components/pitch-board";
import { SiteHeader } from "@/components/site-header";
import {
  defaultSearch,
  displayName,
  elementLabel,
  findDrill,
  parseBoardSearch,
  phaseHeading,
  selectedIds,
} from "@/lib/catalog";
import { diagramsFor, layoutFor } from "@/lib/pitch";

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
      <main id="content" className="mx-auto max-w-5xl px-4 pt-4 pb-16">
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
            {drill.elements.length > 0 ? (
              <ul className="mt-4 flex flex-wrap gap-2">
                {drill.elements.map((id) => {
                  const on = selected.includes(id);
                  return (
                    <li
                      key={id}
                      className={
                        on
                          ? "rounded-full bg-accent px-3 py-2 text-sm font-semibold text-accent-ink"
                          : "rounded-full border border-line bg-surface px-3 py-2 text-sm font-medium text-ink"
                      }
                    >
                      {elementLabel(id)}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-muted">This drill has no coaching elements tagged yet.</p>
            )}

            <div className={showPitch ? "mt-6 grid items-start gap-4 lg:grid-cols-2" : "mt-6"}>
              {showPitch ? (
                <div className="min-w-0">
                  <div className="space-y-4 lg:sticky lg:top-4">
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
                    className="mt-3"
                  />
                </div>
              ) : (
                <p className="mb-4 text-sm text-pretty text-muted">
                  {drill.images.length > 0
                    ? "This one isn’t a single pitch, so the original sheet is the diagram."
                    : "This drill has no pitch diagram in the workbook."}
                </p>
              )}
              <div className="min-w-0">
                <CoachingNotes notes={layout.notes} pitch={showPitch} sheet={drill.images.length > 0} />
              </div>
            </div>

            {!showPitch ? (
              <OriginalDiagram
                name={displayName(drill.short)}
                images={drill.images}
                title="Original sheet"
                open
                className="mt-4"
              />
            ) : null}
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
