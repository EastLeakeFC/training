import { REPORT_EMAIL } from "@/lib/report";
import { openReport } from "@/lib/report-browser";

/**
 * Every page's way to report a problem. Without JavaScript it's a plain email
 * link; with it, the email arrives filled in with the page, version, device
 * and any recent errors.
 */
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line px-4 py-6 text-center text-sm text-muted print:hidden">
      <p>
        Spotted a problem?{" "}
        <a
          href={`mailto:${REPORT_EMAIL}`}
          onClick={(event) => {
            event.preventDefault();
            openReport();
          }}
          className="font-semibold text-ink underline decoration-accent decoration-2 underline-offset-4"
        >
          Email {REPORT_EMAIL}
        </a>
      </p>
      <p className="mx-auto mt-1 max-w-md text-xs text-pretty">
        We’ll add the page and device details to help us fix it; you can see and edit them before
        sending.
      </p>
    </footer>
  );
}
