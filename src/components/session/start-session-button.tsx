import { Link } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { primeAudio } from "@/lib/run-alerts";
import { useRunInProgress } from "@/lib/run-store";

/** Opens run mode for the open session; says Resume when a run is already under way. */
export function StartSessionButton({ sessionId, count }: { sessionId: string; count: number }) {
  const resuming = useRunInProgress(sessionId, count);
  return (
    <Link
      to="/session/run"
      onClick={() => primeAudio()}
      className="inline-flex w-fit min-h-11 shrink-0 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accent-ink print:hidden"
    >
      <Play className="size-4" aria-hidden="true" />
      {resuming ? "Resume session" : "Start session"}
    </Link>
  );
}
