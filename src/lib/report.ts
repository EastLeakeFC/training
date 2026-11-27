/**
 * "Report a problem": a pre-filled email to the club's digital team. There's
 * no backend, so the report opens the coach's own email app; everything in it
 * is visible and editable before they send it. Pure, so it's tested directly.
 */

export const REPORT_EMAIL = "digital@eastleakefc.co.uk";

/** Some email apps cut long mailto links, so the whole href stays under this. */
export const MAX_HREF = 1800;
const MAX_ERRORS = 5;
const MAX_STACK_LINES = 4;

export type LoggedError = { at: string; message: string; stack?: string };

export type ReportInfo = {
  /** Full page address. */
  page: string;
  version: string;
  /** ISO 8601. */
  time: string;
  userAgent: string;
  /** e.g. "390×844 @3x". */
  screen: string;
  theme: string;
  /** Oldest first, as logged. */
  errors: LoggedError[];
  /** Set from the error screen: the error the coach just hit. */
  problem?: string;
};

export type Report = { subject: string; body: string; href: string };

function pathOf(page: string) {
  try {
    const url = new URL(page);
    return url.pathname || "/";
  } catch {
    return page.slice(0, 60);
  }
}

function oneLine(text: string, max: number) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

function errorLines(error: LoggedError, stackLines: number) {
  const lines = [`• ${error.at}: ${oneLine(error.message, 300)}`];
  if (error.stack && stackLines > 0) {
    lines.push(
      ...error.stack
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith(error.message))
        .slice(0, stackLines)
        .map((line) => `    ${oneLine(line, 160)}`),
    );
  }
  return lines;
}

function compose(info: ReportInfo, errors: LoggedError[], stackLines: number) {
  const subject = info.problem
    ? `Training board error: ${oneLine(info.problem, 60)}`
    : `Training board problem: ${pathOf(info.page)}`;
  const lines = [
    "What happened? What were you trying to do?",
    "",
    "",
    "",
    "--- Details to help us fix it ---",
    `Page: ${info.page}`,
    `Version: ${info.version}`,
    `Time: ${info.time}`,
    `Browser: ${oneLine(info.userAgent, 200)}`,
    `Screen: ${info.screen}`,
    `Theme: ${info.theme}`,
  ];
  if (errors.length > 0) {
    lines.push("", "Recent errors (newest first):");
    for (const error of errors) lines.push(...errorLines(error, stackLines));
  } else {
    lines.push("", "Recent errors: none caught on this visit.");
  }
  const body = lines.join("\n");
  const href = `mailto:${REPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { subject, body, href };
}

/**
 * Builds the email. Errors are newest first and capped; if the link would be
 * too long, stack lines go first, then the oldest errors. The device details
 * always stay.
 */
export function buildReport(info: ReportInfo): Report {
  let errors = [...info.errors].reverse().slice(0, MAX_ERRORS);
  for (let stackLines = MAX_STACK_LINES; stackLines >= 0; stackLines--) {
    const report = compose(info, errors, stackLines);
    if (report.href.length <= MAX_HREF) return report;
  }
  while (errors.length > 0) {
    errors = errors.slice(0, -1);
    const report = compose(info, errors, 0);
    if (report.href.length <= MAX_HREF) return report;
  }
  return compose(info, [], 0);
}
