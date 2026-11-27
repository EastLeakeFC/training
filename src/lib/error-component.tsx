import { useEffect } from "react";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { Mail, RotateCcw, TriangleAlert } from "lucide-react";
import { recordError } from "@/lib/error-log";
import { openReport } from "@/lib/report-browser";

const FALLBACK_MESSAGE = "An unexpected error occurred. Try reloading the page.";

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return FALLBACK_MESSAGE;
}

/** What a coach sees when a page breaks: what happened, a reload, and a way to tell us. */
export function AppErrorComponent({ error }: ErrorComponentProps) {
  const message = errorMessage(error);

  useEffect(() => {
    recordError(error);
  }, [error]);

  return (
    <main
      id="content"
      className="flex min-h-[70vh] flex-col items-center justify-center gap-3 bg-bg px-6 text-center text-ink"
    >
      <span className="text-accent" aria-hidden="true">
        <TriangleAlert className="size-10" strokeWidth={2} />
      </span>
      <h1 className="font-display text-xl font-bold">Something went wrong</h1>
      <p className="max-w-md text-sm break-words text-muted">{message}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => openReport(message)}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink"
        >
          <Mail className="size-4" aria-hidden="true" />
          Email us about this
        </button>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink"
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          Reload
        </button>
      </div>
      <p className="max-w-sm text-xs text-pretty text-muted">
        The email includes this error and your device details, so we can fix it. You can edit it
        before sending.
      </p>
    </main>
  );
}
