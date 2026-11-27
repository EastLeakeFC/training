import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  Mail,
  MessageCircle,
  Minus,
  ChevronDown,
  Plus,
  Printer,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { CoachingNotes } from "@/components/coaching-notes";
import { PitchBoard } from "@/components/pitch-board";
import { SiteHeader } from "@/components/site-header";
import {
  defaultSearch,
  displayName,
  findDrill,
  phaseHeading,
  phaseLabel,
  type Phase,
} from "@/lib/catalog";
import { diagramsFor, layoutFor } from "@/lib/pitch";
import {
  MAX_MINUTES,
  MIN_MINUTES,
  STEP_MINUTES,
  decodeSession,
  encodeSession,
  formatDuration,
  rowWhen,
  sameSession,
  shareText,
  timeline,
  totalMinutes,
  type Session,
  type TimelineRow,
} from "@/lib/session";
import { lookupDrill, sessionActions, useSession } from "@/lib/session-store";

type SessionSearch = { s?: string; t?: string };

export const Route = createFileRoute("/session")({
  validateSearch: (search: Record<string, unknown>): SessionSearch => ({
    ...(typeof search.s === "string" && search.s ? { s: search.s.slice(0, 2000) } : {}),
    ...(typeof search.t === "string" && search.t ? { t: search.t.slice(0, 5) } : {}),
  }),
  component: SessionPage,
});

const PHASE_BAR: Record<Phase, string> = {
  arrival: "bg-accent",
  game: "bg-pitch",
  advanced: "bg-ink",
};

function SessionPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const session = useSession();
  const shared = decodeSession(search.s, search.t, lookupDrill);
  const hasShared = shared.items.length > 0 && !sameSession(shared, session);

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
            onUse={() => {
              sessionActions.replace(shared);
              dropSharedParams();
            }}
            onKeep={dropSharedParams}
          />
        ) : null}

        {session.items.length === 0 ? (
          hasShared ? null : (
            <div className="mt-6 rounded-card border border-line bg-surface px-5 py-8">
              <p className="font-display text-xl font-bold">No activities yet</p>
              <p className="mt-2 max-w-md text-pretty text-muted">
                Tap <Plus className="inline size-4 align-[-2px]" aria-label="add" /> on a drill in
                the shortlist, or Add to session on a drill page. An arrival activity and one or two
                game related drills make a good session.
              </p>
              <Link
                to="/"
                search={(prev) => ({ ...defaultSearch, ...prev })}
                className="mt-4 inline-flex min-h-11 items-center rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink"
              >
                Pick drills
              </Link>
            </div>
          )
        ) : (
          <Builder session={session} />
        )}
      </main>
    </div>
  );
}

function SharedBanner({
  shared,
  replacing,
  onUse,
  onKeep,
}: {
  shared: Session;
  replacing: boolean;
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

function Builder({ session }: { session: Session }) {
  const rows = timeline(session, lookupDrill);
  const total = totalMinutes(session);
  const hasArrival = rows.some((row) => row.phase === "arrival");

  return (
    <>
      <PrintRunningOrder session={session} rows={rows} total={total} />

      <div className="mt-6 flex flex-wrap items-end gap-4 rounded-card border border-line bg-surface p-4 print:hidden">
        <div>
          <label
            htmlFor="session-start"
            className="block text-xs font-semibold tracking-widest text-muted uppercase"
          >
            Start time
          </label>
          <div className="mt-1 flex items-center gap-1">
            <input
              id="session-start"
              type="time"
              step={300}
              value={session.start ?? ""}
              onChange={(event) => sessionActions.setStart(event.target.value || undefined)}
              className="min-h-11 rounded-lg border border-line bg-bg px-3 text-sm text-ink tabular-nums"
            />
            {session.start ? (
              <button
                type="button"
                onClick={() => sessionActions.setStart(undefined)}
                aria-label="Clear start time"
                className="flex size-11 items-center justify-center rounded-full text-muted"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-widest text-muted uppercase">Total</p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular-nums" aria-live="polite">
            {formatDuration(total)}
            {session.start ? (
              <span className="ml-2 text-base font-semibold text-muted">
                {rows[0]?.from}–{rows[rows.length - 1]?.to}
              </span>
            ) : null}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (window.confirm("Clear every activity from this session?")) sessionActions.clear();
          }}
          className="ml-auto min-h-11 px-2 text-sm font-semibold text-muted"
        >
          Clear session
        </button>
      </div>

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

      <ol className="mt-4 space-y-4">
        {rows.map((row, index) => (
          <li
            key={row.slug}
            className="print-activity rounded-card border border-line bg-surface p-4"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="w-24 shrink-0 text-sm font-semibold tabular-nums print:hidden">
                {rowWhen(row)}
              </div>
              <div className="min-w-0 flex-1 basis-40">
                <span className="block text-xs font-semibold tracking-widest text-accent uppercase print:hidden">
                  {phaseLabel(row.phase)}
                </span>
                <span className="hidden text-sm font-semibold tabular-nums text-muted print:block">
                  {index + 1}. {rowWhen(row)} · {phaseHeading(row.phase)} · {row.minutes} min
                </span>
                <Link
                  to="/drills/$slug"
                  params={{ slug: row.slug }}
                  search={defaultSearch}
                  className="font-display text-base font-bold underline-offset-4 hover:underline print:text-2xl print:font-extrabold"
                >
                  {row.name}
                </Link>
              </div>
              <div className="flex items-center gap-1 print:hidden">
                <Stepper row={row} />
                <IconButton
                  label={`Move ${row.name} earlier`}
                  disabled={index === 0}
                  onClick={() => sessionActions.move(row.slug, -1)}
                >
                  <ArrowUp className="size-4" aria-hidden="true" />
                </IconButton>
                <IconButton
                  label={`Move ${row.name} later`}
                  disabled={index === rows.length - 1}
                  onClick={() => sessionActions.move(row.slug, 1)}
                >
                  <ArrowDown className="size-4" aria-hidden="true" />
                </IconButton>
                <IconButton
                  label={`Remove ${row.name}`}
                  onClick={() => sessionActions.remove(row.slug)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </IconButton>
              </div>
            </div>
            <ActivityPreview slug={row.slug} />
          </li>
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

      <ShareBox session={session} />
    </>
  );
}

/** Page 1 of the printout: the running order. Hidden on screen, where the cards show it. */
function PrintRunningOrder({
  session,
  rows,
  total,
}: {
  session: Session;
  rows: TimelineRow[];
  total: number;
}) {
  return (
    <header className="hidden print:block">
      <p className="text-xs font-semibold tracking-widest text-accent uppercase">East Leake FC</p>
      <h1 className="mt-1 font-display text-3xl font-extrabold">Training session</h1>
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

/**
 * The drill's pitch (as the coach last edited it) and its coaching card. On
 * screen the card sits behind "How to run it"; the printout always has it in full.
 */
function ActivityPreview({ slug }: { slug: string }) {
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

function Stepper({ row }: { row: TimelineRow }) {
  return (
    <div
      className="flex items-center rounded-full border border-line bg-bg"
      role="group"
      aria-label={`${row.name} minutes`}
    >
      <button
        type="button"
        aria-label={`${STEP_MINUTES} minutes less`}
        disabled={row.minutes <= MIN_MINUTES}
        onClick={() => sessionActions.setMinutes(row.slug, row.minutes - STEP_MINUTES)}
        className="flex size-11 items-center justify-center rounded-full text-ink disabled:opacity-30"
      >
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <span className="w-14 text-center text-sm font-semibold tabular-nums" aria-live="polite">
        {row.minutes} min
      </span>
      <button
        type="button"
        aria-label={`${STEP_MINUTES} minutes more`}
        disabled={row.minutes >= MAX_MINUTES}
        onClick={() => sessionActions.setMinutes(row.slug, row.minutes + STEP_MINUTES)}
        className="flex size-11 items-center justify-center rounded-full text-ink disabled:opacity-30"
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 items-center justify-center rounded-full text-muted hover:text-ink disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function shareUrl(session: Session) {
  const theme = document.documentElement.dataset.theme;
  const query = encodeSession(session) + (theme ? `&theme=${theme}` : "");
  return `${window.location.origin}/session?${query}`;
}

function ShareBox({ session }: { session: Session }) {
  const [canShare, setCanShare] = useState(false);
  const [copied, setCopied] = useState(false);
  const [text, setText] = useState("");

  useEffect(() => {
    setCanShare(typeof navigator.share === "function");
  }, []);

  useEffect(() => {
    setText(shareText(session, lookupDrill, shareUrl(session)));
  }, [session]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const subject = `Training session (${formatDuration(totalMinutes(session))})`;
  const button =
    "inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-bg px-4 text-sm font-semibold text-ink motion-safe:transition-colors hover:border-accent";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      window.prompt("Copy the session", text);
    }
  }

  return (
    <section aria-label="Send the session" className="mt-6 print:hidden">
      <div className="flex flex-wrap gap-2">
        {canShare ? (
          <button
            type="button"
            onClick={() => void navigator.share({ title: subject, text }).catch(() => {})}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink"
          >
            <Share2 className="size-4" aria-hidden="true" />
            Share…
          </button>
        ) : null}
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
          className={button}
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          WhatsApp
        </a>
        <a
          href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`}
          className={button}
        >
          <Mail className="size-4" aria-hidden="true" />
          Email
        </a>
        <button type="button" onClick={() => void copy()} className={button}>
          <Copy className="size-4" aria-hidden="true" />
          <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
        </button>
        <button type="button" onClick={() => window.print()} className={button}>
          <Printer className="size-4" aria-hidden="true" />
          Print
        </button>
      </div>
    </section>
  );
}
