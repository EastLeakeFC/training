import type { NoteSection } from "@/lib/pitch";

export function CoachingNotes({ notes, pitch, sheet }: { notes: NoteSection[]; pitch: boolean; sheet: boolean }) {
  if (notes.length === 0) {
    return (
      <section className="min-w-0 rounded-card border border-line bg-surface p-4">
        <h2 className="font-display text-sm font-bold tracking-widest text-muted uppercase">How to run it</h2>
        <p className="mt-3 text-sm leading-relaxed text-pretty text-muted">
          {sheet
            ? "This sheet didn’t give us a coaching card we could read. The original sheet on this page has the wording."
            : "This sheet didn’t give us a coaching card we could read."}
          {pitch ? " The pitch can still be edited, and those changes stay on this device." : ""}
        </p>
      </section>
    );
  }

  return (
    <section className="min-w-0 rounded-card border border-line bg-surface p-4">
      <h2 className="font-display text-sm font-bold tracking-widest text-muted uppercase">How to run it</h2>
      <div className="mt-4 space-y-5">
        {notes.map((section) => (
          <div key={section.heading}>
            {section.heading === "How to run it" ? null : (
              <h3 className="font-display text-base font-bold">{section.heading}</h3>
            )}
            {section.paragraphs.map((paragraph, index) => (
              <p key={`${section.heading}-p-${index}`} className="mt-1 text-sm leading-relaxed text-pretty text-ink">
                {paragraph}
              </p>
            ))}
            {section.bullets.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink">
                {section.bullets.map((bullet, index) => (
                  <li key={`${section.heading}-b-${index}`}>{bullet}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
