import { useEffect, useState } from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import { formatDuration } from "@/lib/session";
import { libraryActions, type SessionLibrary } from "@/lib/session-store";

const button =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-bg px-3 text-sm font-semibold text-ink motion-safe:transition-colors hover:border-accent";

/** Name the open session, switch to another, or start, copy and delete sessions. Screen only. */
export function SessionPicker({ library }: { library: SessionLibrary }) {
  const { sessions, current } = library;
  const [draft, setDraft] = useState(current?.name ?? "");

  // Follow the open session (switching, or a rename in another tab).
  useEffect(() => {
    setDraft(current?.name ?? "");
  }, [current?.id, current?.name]);

  function commitName() {
    if (!current) return;
    libraryActions.rename(current.id, draft);
    // A blank name is ignored by rename, so put the saved one back.
    setDraft(current.name);
  }

  return (
    <section
      aria-label="Your sessions"
      className="mt-6 flex flex-wrap items-end gap-3 rounded-card border border-line bg-surface p-4 print:hidden"
    >
      {current ? (
        <div className="min-w-0 flex-1 basis-48">
          <label
            htmlFor="session-name"
            className="block text-xs font-semibold tracking-widest text-muted uppercase"
          >
            Session name
          </label>
          <input
            id="session-name"
            value={draft}
            maxLength={60}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") {
                setDraft(current.name);
                event.currentTarget.blur();
              }
            }}
            className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3 text-sm font-semibold text-ink"
          />
        </div>
      ) : null}

      {sessions.length > 1 || (sessions.length === 1 && !current) ? (
        <div className="min-w-0 flex-1 basis-48">
          <label
            htmlFor="session-open"
            className="block text-xs font-semibold tracking-widest text-muted uppercase"
          >
            Open session
          </label>
          <select
            id="session-open"
            value={current?.id ?? ""}
            onChange={(event) => {
              if (event.target.value) libraryActions.open(event.target.value);
            }}
            className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3 text-sm text-ink"
          >
            {current ? null : <option value="">Choose a session</option>}
            {sessions.map((session) => (
              <option key={session.id} value={session.id}>
                {session.name} · {session.count} {session.count === 1 ? "activity" : "activities"}
                {session.count > 0 ? ` · ${formatDuration(session.total)}` : ""}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => libraryActions.create()} className={button}>
          <Plus className="size-4" aria-hidden="true" />
          New
        </button>
        {current ? (
          <>
            <button
              type="button"
              onClick={() => libraryActions.duplicate(current.id)}
              className={button}
            >
              <Copy className="size-4" aria-hidden="true" />
              Duplicate
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Delete “${current.name}”? This can’t be undone.`)) {
                  libraryActions.remove(current.id);
                }
              }}
              className={button}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Delete
            </button>
          </>
        ) : null}
      </div>
    </section>
  );
}
