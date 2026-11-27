import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { ActivityCard } from "@/components/session/activity-card";
import { EmptySession } from "@/components/session/empty-session";
import { PhaseBar, PhaseLegend } from "@/components/session/phase-bar";
import { PrintRunningOrder } from "@/components/session/print-running-order";
import { SessionSummary } from "@/components/session/session-summary";
import { ShareButtons } from "@/components/session/share-buttons";
import { SharedBanner } from "@/components/session/shared-banner";
import { SiteHeader } from "@/components/site-header";
import { defaultSearch } from "@/lib/catalog";
import {
  PITCH_CHANGE_EVENT,
  applyPitchEdits,
  collectPitchEdits,
  pitchBases,
  pitchKeyFromStorage,
} from "@/lib/pitch";
import { decodePitchEdits, sameEdits, type PitchEdits } from "@/lib/pitch-share";
import { decodeSession, sameSession, timeline, totalMinutes, type Session } from "@/lib/session";
import { lookupDrill, sessionActions, useSession } from "@/lib/session-store";

type SessionSearch = { s?: string; t?: string; p?: string };

export const Route = createFileRoute("/session")({
  validateSearch: (search: Record<string, unknown>): SessionSearch => ({
    ...(typeof search.s === "string" && search.s ? { s: search.s.slice(0, 2000) } : {}),
    ...(typeof search.t === "string" && search.t ? { t: search.t.slice(0, 5) } : {}),
    ...(typeof search.p === "string" && search.p ? { p: search.p.slice(0, 8000) } : {}),
  }),
  component: SessionPage,
});

function SessionPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const session = useSession();
  const shared = decodeSession(search.s, search.t, lookupDrill);
  const sharedSlugs = shared.items.map((item) => item.slug);
  const sharedEdits = useSharedEdits(search.p, sharedSlugs);
  const pitches = usePitchComparison(sharedEdits, sharedSlugs);
  const hasShared = shared.items.length > 0 && (!sameSession(shared, session) || pitches.differs);

  function dropSharedParams() {
    void navigate({ search: {}, replace: true });
  }

  return (
    <div className="min-h-screen">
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
          <h1 className="mt-4 font-display text-3xl font-extrabold text-balance sm:text-4xl">
            Your session
          </h1>
          <p className="mt-2 max-w-xl text-pretty text-muted">
            Put the drills in running order and set rough times. It stays on this device. Send it,
            or print it with a page per activity, when it’s ready.
          </p>
        </div>

        {hasShared ? (
          <SharedBanner
            shared={shared}
            replacing={session.items.length > 0}
            editedNames={pitches.editedNames}
            overwrites={pitches.overwrites}
            onUse={() => {
              sessionActions.replace(shared);
              applyPitchEdits(sharedEdits, sharedSlugs);
              dropSharedParams();
            }}
            onKeep={dropSharedParams}
          />
        ) : null}

        {session.items.length === 0 ? (
          hasShared ? null : (
            <EmptySession />
          )
        ) : (
          <Builder session={session} />
        )}
      </main>
    </div>
  );
}

/** Pitch edits in the link, kept only for pitches of drills in the shared session. */
function useSharedEdits(param: string | undefined, slugs: string[]): PitchEdits {
  const key = slugs.join(",");
  return useMemo(() => {
    const bases = pitchBases(key ? key.split(",") : []);
    const all = decodePitchEdits(param);
    return Object.fromEntries(Object.entries(all).filter(([pitch]) => bases.has(pitch)));
  }, [param, key]);
}

/**
 * How the link's pitch edits compare with this device's own. Read after
 * mount (and on any pitch change) because saved pitches live in the browser.
 */
function usePitchComparison(edits: PitchEdits, slugs: string[]) {
  const [state, setState] = useState({
    differs: false,
    editedNames: [] as string[],
    overwrites: [] as string[],
  });
  const key = slugs.join(",");
  useEffect(() => {
    const compare = () => {
      const list = key ? key.split(",") : [];
      const bases = pitchBases(list);
      const local = collectPitchEdits(list);
      const nameOf = (pitch: string) => lookupDrill(bases.get(pitch)?.slug ?? "")?.name ?? pitch;
      const editedNames = new Set<string>();
      const overwrites = new Set<string>();
      let differs = false;
      // Only pitches the link carries edits for; the device's other edits are left alone.
      for (const [pitch, diff] of Object.entries(edits)) {
        const base = bases.get(pitch);
        if (!base) continue;
        editedNames.add(nameOf(pitch));
        if (!sameEdits(base.items, diff, local[pitch])) {
          differs = true;
          if (local[pitch]) overwrites.add(nameOf(pitch));
        }
      }
      setState({ differs, editedNames: [...editedNames], overwrites: [...overwrites] });
    };
    compare();
    const onStorage = (event: StorageEvent) => {
      if (pitchKeyFromStorage(event.key)) compare();
    };
    window.addEventListener(PITCH_CHANGE_EVENT, compare);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(PITCH_CHANGE_EVENT, compare);
      window.removeEventListener("storage", onStorage);
    };
  }, [edits, key]);
  return state;
}

function Builder({ session }: { session: Session }) {
  const rows = timeline(session, lookupDrill);
  const total = totalMinutes(session);
  const hasArrival = rows.some((row) => row.phase === "arrival");

  return (
    <>
      <PrintRunningOrder session={session} rows={rows} total={total} />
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

      <ShareButtons session={session} />
    </>
  );
}
