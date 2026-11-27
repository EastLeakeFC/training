import { recentErrors } from "@/lib/error-log";
import { buildReport, type Report } from "@/lib/report";

declare const __APP_VERSION__: string;

/** The report as of now: this page, this device, and the errors caught so far. */
export function currentReport(problem?: string): Report {
  const ratio = window.devicePixelRatio || 1;
  return buildReport({
    page: window.location.href,
    version: typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev",
    time: new Date().toISOString(),
    userAgent: navigator.userAgent,
    screen: `${window.innerWidth}×${window.innerHeight} @${Math.round(ratio * 100) / 100}x`,
    theme: document.documentElement.dataset.theme ?? "unknown",
    errors: recentErrors(),
    ...(problem ? { problem } : {}),
  });
}

/** Opens the coach's email app with the report filled in. */
export function openReport(problem?: string) {
  window.location.href = currentReport(problem).href;
}
