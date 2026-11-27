import { ChevronDown } from "lucide-react";
import { CoachingNotes } from "@/components/coaching-notes";
import { PitchBoard } from "@/components/pitch-board";
import { displayName, findDrill } from "@/lib/catalog";
import { diagramsFor, layoutFor } from "@/lib/pitch";

/**
 * The drill's pitch (as the coach last edited it) and its coaching card. On
 * screen the card sits behind "How to run it"; the printout always has it in full.
 */
export function ActivityPreview({ slug }: { slug: string }) {
  const drill = findDrill(slug);
  if (!drill) return null;
  const layout = layoutFor(slug);
  const diagrams = layout.pitch ? diagramsFor(slug, layout) : [];
  const name = displayName(drill.short);
  const sheet = drill.images.length > 0;

  return (
    <div className="mt-3">
      {drill.sheetNote ? (
        <p className="mb-3 text-sm text-pretty text-muted">{drill.sheetNote}</p>
      ) : null}
      <div className={diagrams.length > 1 ? "print-pitches print-pitches-many" : "print-pitches"}>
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

      <details className="group mt-3 print:hidden">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
          <ChevronDown
            className="size-4 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
          How to run it
        </summary>
        <div className="mt-2">
          <CoachingNotes notes={layout.notes} pitch={false} sheet={sheet} />
        </div>
      </details>
      <div className="print-notes mt-3 hidden print:block">
        <CoachingNotes notes={layout.notes} pitch={false} sheet={sheet} />
      </div>
    </div>
  );
}
