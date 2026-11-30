import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { ActivityCard } from "@/components/session/activity-card";
import { EmptySession } from "@/components/session/empty-session";
import { PhaseBar, PhaseLegend } from "@/components/session/phase-bar";
import { PrintRunningOrder } from "@/components/session/print-running-order";
import { SessionPicker } from "@/components/session/session-picker";
import { SessionSummary } from "@/components/session/session-summary";
import { ShareButtons } from "@/components/session/share-buttons";
import { StartSessionButton } from "@/components/session/start-session-button";
import { SharedBanner } from "@/components/session/shared-banner";
import { SiteHeader } from "@/components/site-header";
import { defaultSearch } from "@/lib/catalog";
import { applyPitchEdits } from "@/lib/pitch";
import {
  EMPTY_SESSION,
  cleanName,
  decodeSession,
  sameSession,
  timeline,
  totalMinutes,
  type Session,
} from "@/lib/session";
import { libraryActions, lookupDrill, useSessionLibrary } from "@/lib/session-store";
import { usePitchComparison, useSharedEdits } from "@/lib/use-shared-pitch-edits";

type SessionSearch = { s?: string; t?: string; p?: string; n?: string };

export const Route = createFileRoute("/session")({
  validateSearch: (search: Record<string, unknown>): SessionSearch => ({
    ...(typeof search.s === "string" && search.s ? { s: search.s.slice(0, 2000) } : {}),
    ...(typeof search.t === "string" && search.t ? { t: search.t.slice(0, 5) } : {}),
    ...(typeof search.p === "string" && search.p ? { p: search.p.slice(0, 8000) } : {}),
    ...(typeof search.n === "string" && search.n ? { n: search.n.slice(0, 80) } : {}),
  }),
  component: SessionPage,
});

function SessionPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const library = useSessionLibrary();
  const session: Session = library.current ?? EMPTY_SESSION;
  const shared = decodeSession(search.s, search.t, lookupDrill);
  const sharedName = cleanName(search.n);
  const sharedSlugs = shared.items.map((item) => item.slug);
  const sharedEdits = useSharedEdits(search.p, sharedSlugs);
  const pitches = usePitchComparison(sharedEdits, sharedSlugs);
  const hasShared = shared.items.length > 0 && (!sameSession(shared, session) || pitches.differs);
  const itemCount = session.items.length;

  function dropSharedParams() {
    void navigate({ search: {}, replace: true });
  }

  return (
    <div>
      <SiteHeader />
      <main id="content" className="print-sheet mx-auto max-w-3xl px-4 pt-4 pb-16">
        <Link
          to="/"
          search={(prev) => ({ ...defaultSearch, ...prev })}
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink print:hidden"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to drills
        </Link>

        <div className="print:hidden">
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="font-display text-3xl font-extrabold text-balance sm:text-4xl">
              {library.current?.name ?? "Your session"}
            </h1>
            {library.current?.id && itemCount > 0 ? (
              <StartSessionButton sessionId={library.current.id} count={itemCount} />
            ) : null}
          </div>
          <p className="mt-2 max-w-xl text-pretty text-muted">
            Put the drills in running order and set rough times. Keep as many sessions as you like
            on this device. Send one, or print it with a page per activity, when it’s ready.
          </p>
        </div>

        <SessionPicker library={library} />

        {itemCount > 0 ? (
          <ShareButtons session={session} name={library.current?.name} />
        ) : null}

        {hasShared ? (
          <SharedBanner
            shared={shared}
            name={sharedName}
            editedNames={pitches.editedNames}
            overwrites={pitches.overwrites}
            onSave={() => {
              libraryActions.saveShared(shared, sharedName);
              applyPitchEdits(sharedEdits, sharedSlugs);
              dropSharedParams();
            }}
            onDismiss={dropSharedParams}
          />
        ) : null}

        {itemCount === 0 ? (
          hasShared ? null : (
            <EmptySession />
          )
        ) : (
          <Builder session={session} name={library.current?.name} id={library.current?.id} />
        )}
      </main>
    </div>
  );
}

function Builder({ session, name, id }: { session: Session; name?: string; id?: string }) {
  const rows = timeline(session, lookupDrill);
  const total = totalMinutes(session);
  const hasArrival = rows.some((row) => row.phase === "arrival");

  return (
    <>
      <PrintRunningOrder session={session} rows={rows} total={total} name={name} />
      <SessionSummary session={session} rows={rows} total={total} />
      <PhaseBar rows={rows} total={total} />
      <PhaseLegend />

      <ol className="mt-4 space-y-4">
        {rows.map((row, index) => (
          <ActivityCard key={row.slug} row={row} index={index} count={rows.length} />
        ))}
      </ol>

      {!hasArrival ? (
        <p className="mt-3 text-sm text-pretty text-muted print:hidden">
          No arrival activity yet. One gets players moving while the rest turn up.{" "}
          <Link
            to="/"
            search={{ ...defaultSearch, phase: "arrival" }}
            className="font-semibold text-ink underline decoration-accent decoration-2 underline-offset-4"
          >
            Find one
          </Link>
        </p>
      ) : null}
    </>
  );
}
