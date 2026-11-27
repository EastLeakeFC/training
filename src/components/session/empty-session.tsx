import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { defaultSearch } from "@/lib/catalog";

export function EmptySession() {
  return (
    <div className="mt-6 rounded-card border border-line bg-surface px-5 py-8">
      <p className="font-display text-xl font-bold">No activities yet</p>
      <p className="mt-2 max-w-md text-pretty text-muted">
        Tap <Plus className="inline size-4 align-[-2px]" aria-label="add" /> on a drill in the
        shortlist, or Add to session on a drill page. An arrival activity and one or two game
        related drills make a good session.
      </p>
      <Link
        to="/"
        search={(prev) => ({ ...defaultSearch, ...prev })}
        className="mt-4 inline-flex min-h-11 items-center rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink"
      >
        Pick drills
      </Link>
    </div>
  );
}
