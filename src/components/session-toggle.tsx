import { Check, Plus } from "lucide-react";
import { sessionActions, useSession } from "@/lib/session-store";
import { MAX_ITEMS } from "@/lib/session";

/** Adds a drill to the session or takes it out. `compact` is the icon button on shortlist rows. */
export function SessionToggle({
  slug,
  name,
  compact = false,
}: {
  slug: string;
  name: string;
  compact?: boolean;
}) {
  const session = useSession();
  const on = session.items.some((item) => item.slug === slug);
  const full = !on && session.items.length >= MAX_ITEMS;
  const label = on ? `Remove ${name} from session` : `Add ${name} to session`;

  if (compact) {
    return (
      <button
        type="button"
        aria-pressed={on}
        aria-label={label}
        title={full ? `A session holds up to ${MAX_ITEMS} activities` : label}
        disabled={full}
        onClick={() => sessionActions.toggle(slug)}
        className={
          on
            ? "flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink"
            : "flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-bg text-ink motion-safe:transition-colors hover:border-accent disabled:opacity-40"
        }
      >
        {on ? (
          <Check className="size-5" aria-hidden="true" />
        ) : (
          <Plus className="size-5" aria-hidden="true" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={full}
      onClick={() => sessionActions.toggle(slug)}
      className={
        on
          ? "inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink"
          : "inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink motion-safe:transition-colors hover:border-accent disabled:opacity-40"
      }
    >
      {on ? (
        <Check className="size-4" aria-hidden="true" />
      ) : (
        <Plus className="size-4" aria-hidden="true" />
      )}
      {on ? "In session" : full ? `Session full (${MAX_ITEMS})` : "Add to session"}
    </button>
  );
}
