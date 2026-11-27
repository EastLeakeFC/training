import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router";
import { ChevronRight, Search, X } from "lucide-react";
import { SessionToggle } from "@/components/session-toggle";
import { SiteHeader } from "@/components/site-header";
import { formatDuration, totalMinutes } from "@/lib/session";
import { useSession } from "@/lib/session-store";
import {
  PHASES,
  defaultSearch,
  displayName,
  drillsWith,
  elementLabel,
  elementsIn,
  hitCount,
  parseBoardSearch,
  phaseHeading,
  phaseLabel,
  selectedIds,
  shortlist,
  type BoardSearch,
  type Drill,
  type ElementGroup,
  type Phase,
  type Side,
} from "@/lib/catalog";

export const Route = createFileRoute("/")({
  validateSearch: parseBoardSearch,
  search: {
    middlewares: [stripSearchParams(defaultSearch)],
  },
  component: Home,
});

function Home() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const selected = selectedIds(search);
  const rows = shortlist(search);

  function update(patch: Partial<BoardSearch>) {
    navigate({ search: { ...search, ...patch }, replace: true });
  }

  function toggle(id: string) {
    const next = selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
    update({ e: next.join(",") });
  }

  const sections =
    search.phase === "all"
      ? (["arrival", "game", "advanced"] as Phase[])
          .map((phase) => ({
            id: phase,
            label: phaseHeading(phase),
            rows: rows.filter((drill) => drill.phase === phase),
          }))
          .filter((section) => section.rows.length > 0)
      : [{ id: search.phase, label: phaseHeading(search.phase), rows }];

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main id="content" className="mx-auto max-w-5xl px-4 pb-16 pt-6">
        <h1 className="max-w-xl font-display text-3xl font-extrabold leading-tight text-balance sm:text-4xl">
          Choose what you want to work on
        </h1>
        <p className="mt-2 max-w-xl text-pretty text-base leading-relaxed text-muted">
          Tap an element. The shortlist keeps the drills that train it. Tap another and the list narrows
          again.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <PickerPanel
            kicker="Principles of play"
            title="Attacking"
            elements={elementsIn("principle", "attack")}
            selected={selected}
            onToggle={toggle}
          />
          <PickerPanel
            kicker="Principles of play"
            title="Defending"
            elements={elementsIn("principle", "defend")}
            selected={selected}
            onToggle={toggle}
          />
          <PickerPanel
            kicker="Technical"
            title="Attacking"
            elements={elementsIn("technical", "attack")}
            selected={selected}
            onToggle={toggle}
          />
          <PickerPanel
            kicker="Technical"
            title="Defending"
            elements={elementsIn("technical", "defend")}
            selected={selected}
            onToggle={toggle}
          />
        </div>

        <div className="sticky top-0 z-20 -mx-4 mt-8 border-y border-line bg-bg px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {selected.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => toggle(id)}
                className="inline-flex min-h-11 items-center gap-1 rounded-full bg-accent px-3 text-sm font-semibold text-accent-ink"
              >
                {elementLabel(id)}
                <X className="size-3.5" aria-hidden="true" />
                <span className="sr-only">Remove {elementLabel(id)}</span>
              </button>
            ))}
            {selected.length > 0 ? (
              <button
                type="button"
                onClick={() => update({ e: "" })}
                className="min-h-11 px-2 text-sm font-semibold text-muted"
              >
                Clear
              </button>
            ) : (
              <p className="text-sm text-muted">Nothing picked yet — every drill is listed.</p>
            )}
            <p className="ml-auto text-sm font-semibold tabular-nums text-ink">{rows.length} drills</p>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <form role="search" className="relative min-w-0 flex-1" onSubmit={(event) => event.preventDefault()}>
            <label htmlFor="drill-search" className="sr-only">
              Find a drill
            </label>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <input
              id="drill-search"
              value={search.q}
              onChange={(event) => update({ q: event.target.value })}
              placeholder="Find a drill"
              className="min-h-11 w-full rounded-full border border-line bg-surface pr-10 pl-10 text-sm text-ink"
            />
            {search.q ? (
              <button
                type="button"
                onClick={() => update({ q: "" })}
                className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted"
                aria-label="Clear search"
              >
                <X className="size-4" />
              </button>
            ) : null}
          </form>
          <div role="radiogroup" aria-label="Part of the session" className="flex flex-wrap gap-1">
            {PHASES.map((phase) => {
              const on = search.phase === phase.id;
              return (
                <button
                  key={phase.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => update({ phase: phase.id })}
                  className={
                    on
                      ? "min-h-11 rounded-full bg-accent px-3 text-sm font-semibold text-accent-ink"
                      : "min-h-11 rounded-full px-3 text-sm font-medium text-muted"
                  }
                >
                  {phase.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">{search.match === "all" ? "Must cover every pick" : "Any of these picks"}</span>
          <button
            type="button"
            onClick={() => update({ match: search.match === "all" ? "any" : "all" })}
            className="min-h-11 font-semibold text-ink underline decoration-accent decoration-2 underline-offset-4"
          >
            {search.match === "all" ? "Show partial matches" : "Only full matches"}
          </button>
        </div>

        {rows.length === 0 ? (
          <div className="mt-8 rounded-card border border-line bg-surface px-5 py-8">
            <p className="font-display text-xl font-bold">Nothing covers all of those</p>
            <p className="mt-2 max-w-md text-pretty text-muted">
              Drop one element, or look at drills that only cover some of the picks.
            </p>
            <button
              type="button"
              onClick={() => update({ match: "any" })}
              className="mt-4 min-h-11 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink"
            >
              Show closest matches
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-8">
            {sections.map((section) => (
              <section key={section.id} aria-label={section.label}>
                <h2 className="font-display text-sm font-bold tracking-widest text-muted uppercase">
                  {section.label}
                  <span className="ml-2 tabular-nums">{section.rows.length}</span>
                </h2>
                <ul className="mt-3 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
                  {section.rows.map((drill) => (
                    <li key={drill.slug}>
                      <DrillRow drill={drill} search={search} selected={selected} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </main>
      <SessionBar />
    </div>
  );
}

/** Shows once a drill is in the session: how much is in it and a way there. */
function SessionBar() {
  const session = useSession();
  const count = session.items.length;
  if (count === 0) return null;
  return (
    <div className="sticky bottom-0 z-30 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-3">
        <p className="text-sm font-semibold tabular-nums" aria-live="polite">
          {count} {count === 1 ? "activity" : "activities"} · {formatDuration(totalMinutes(session))}
        </p>
        <Link
          to="/session"
          className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink"
        >
          View session
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

function PickerPanel({
  kicker,
  title,
  elements,
  selected,
  onToggle,
}: {
  kicker: string;
  title: string;
  elements: { id: string; label: string; group: ElementGroup; side: Side }[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <p className="text-xs font-semibold tracking-widest text-muted uppercase">{kicker}</p>
      <h2 className="mt-1 font-display text-lg font-bold">{title}</h2>
      <div role="group" aria-label={`${title} ${kicker}`} className="mt-3 flex flex-wrap gap-2">
        {elements.map((element) => {
          const on = selected.includes(element.id);
          return (
            <button
              key={element.id}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(element.id)}
              className={
                on
                  ? "inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-3 text-sm font-semibold text-accent-ink"
                  : "inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-bg px-3 text-sm font-medium text-ink"
              }
            >
              {element.label}
              <span className={on ? "tabular-nums text-accent-ink/70" : "tabular-nums text-muted"}>
                {drillsWith(element.id)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function DrillRow({ drill, search, selected }: { drill: Drill; search: BoardSearch; selected: string[] }) {
  const hits = hitCount(drill, selected);
  const labels = drill.elements.map(elementLabel);
  return (
    <div className="flex items-center gap-1 pr-3 motion-safe:transition-colors hover:bg-bg">
      <Link
        to="/drills/$slug"
        params={{ slug: drill.slug }}
        search={search}
        className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold tracking-widest text-accent uppercase">
            {phaseLabel(drill.phase)}
            {selected.length > 0 && search.match === "any" ? (
              <span className="ml-2 tabular-nums text-muted">
                {hits} of {selected.length}
              </span>
            ) : null}
          </span>
          <span className="mt-0.5 block font-display text-base font-bold">{displayName(drill.short)}</span>
          <span className="mt-1 block text-sm text-pretty text-muted">
            {labels.length > 0 ? labels.join(" · ") : "No elements tagged"}
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
      </Link>
      <SessionToggle slug={drill.slug} name={displayName(drill.short)} compact />
    </div>
  );
}
