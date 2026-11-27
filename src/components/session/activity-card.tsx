import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { ActivityPreview } from "@/components/session/activity-preview";
import { IconButton } from "@/components/session/icon-button";
import { MinutesStepper } from "@/components/session/minutes-stepper";
import { defaultSearch, phaseHeading, phaseLabel } from "@/lib/catalog";
import { rowWhen, type TimelineRow } from "@/lib/session";
import { sessionActions } from "@/lib/session-store";

/**
 * One activity in the session: its time, controls and preview. In print it
 * starts a new page and the controls drop out.
 */
export function ActivityCard({
  row,
  index,
  count,
}: {
  row: TimelineRow;
  index: number;
  count: number;
}) {
  return (
    <li className="print-activity rounded-card border border-line bg-surface p-4">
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
          <MinutesStepper row={row} />
          <IconButton
            label={`Move ${row.name} earlier`}
            disabled={index === 0}
            onClick={() => sessionActions.move(row.slug, -1)}
          >
            <ArrowUp className="size-4" aria-hidden="true" />
          </IconButton>
          <IconButton
            label={`Move ${row.name} later`}
            disabled={index === count - 1}
            onClick={() => sessionActions.move(row.slug, 1)}
          >
            <ArrowDown className="size-4" aria-hidden="true" />
          </IconButton>
          <IconButton label={`Remove ${row.name}`} onClick={() => sessionActions.remove(row.slug)}>
            <Trash2 className="size-4" aria-hidden="true" />
          </IconButton>
        </div>
      </div>
      <ActivityPreview slug={row.slug} />
    </li>
  );
}
