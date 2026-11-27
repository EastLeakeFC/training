import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MAX_HREF, REPORT_EMAIL, buildReport, type ReportInfo } from "./report.ts";

const base: ReportInfo = {
  page: "https://training.example/session?theme=robins",
  version: "a250329",
  time: "2026-11-27T19:30:00.000Z",
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1",
  screen: "390×844 @3x",
  theme: "robins",
  errors: [],
};

const decode = (href: string) => {
  const url = new URL(href);
  return {
    to: url.pathname,
    subject: url.searchParams.get("subject") ?? "",
    body: url.searchParams.get("body") ?? "",
  };
};

describe("report email", () => {
  it("goes to the digital team with the page in the subject", () => {
    const report = buildReport(base);
    assert.equal(report.subject, "Training board problem: /session");
    const mail = decode(report.href);
    assert.equal(mail.to, REPORT_EMAIL);
    assert.equal(mail.subject, report.subject);
    assert.equal(mail.body, report.body);
  });

  it("names the error when sent from the error screen", () => {
    const short = buildReport({ ...base, problem: "Cannot read properties of undefined" });
    assert.equal(short.subject, "Training board error: Cannot read properties of undefined");
    const long = buildReport({
      ...base,
      problem: "Cannot read properties of undefined (reading 'items') in   ActivityCard",
    });
    assert.equal(long.subject.length, "Training board error: ".length + 60);
    assert.ok(long.subject.endsWith("…"));
  });

  it("leaves room for the coach, then lists the details in order", () => {
    const { body } = buildReport(base);
    const lines = body.split("\n");
    assert.equal(lines[0], "What happened? What were you trying to do?");
    const order = [
      "--- Details",
      "Page:",
      "Version:",
      "Time:",
      "Browser:",
      "Screen:",
      "Theme:",
    ].map((prefix) => lines.findIndex((line) => line.startsWith(prefix)));
    assert.deepEqual(
      [...order].sort((a, b) => a - b),
      order,
    );
    assert.ok(order[0] > 1);
    assert.match(body, /Recent errors: none caught on this visit\./);
  });

  it("lists up to five errors, newest first, with a few stack lines", () => {
    const errors = Array.from({ length: 7 }, (_, i) => ({
      at: `19:2${i}`,
      message: `Error ${i}`,
      stack: `Error ${i}\n    at one (a.js:1)\n    at two (b.js:2)\n    at three\n    at four\n    at five`,
    }));
    const { body } = buildReport({ ...base, errors });
    const listed = body.split("\n").filter((line) => line.startsWith("• "));
    assert.deepEqual(
      listed.map((line) => line.split(": ")[1]),
      ["Error 6", "Error 5", "Error 4", "Error 3", "Error 2"],
    );
    assert.match(body, /• 19:26: Error 6\n {4}at one \(a\.js:1\)/);
    assert.doesNotMatch(body, /at five/);
  });

  it("stays under the link limit, dropping stacks then old errors, never the device details", () => {
    const huge = "x".repeat(1400);
    const errors = Array.from({ length: 20 }, (_, i) => ({
      at: `19:${String(i).padStart(2, "0")}`,
      message: `${huge} ${i}`,
      stack: Array.from({ length: 10 }, (_, j) => `    at fn${j} (${huge}.js)`).join("\n"),
    }));
    const report = buildReport({ ...base, errors });
    assert.ok(report.href.length <= MAX_HREF, `href ${report.href.length}`);
    assert.match(report.body, /Version: a250329/);
    assert.match(report.body, /Screen: 390×844 @3x/);
    const small = buildReport({
      ...base,
      errors: [{ at: "19:00", message: "boom", stack: "boom\n at x" }],
    });
    assert.match(small.body, / {4}at x/);
  });

  it("encodes characters that would break a mailto link", () => {
    const report = buildReport({
      ...base,
      page: "https://training.example/?q=a&b#top",
      errors: [{ at: "19:00", message: "Couldn’t load & retry? #2" }],
    });
    assert.doesNotMatch(report.href.split("?body=")[0], /[\n#]/);
    assert.equal(report.href.split("&").length, 2, "only the subject/body separator is a raw &");
    const mail = decode(report.href);
    assert.match(mail.body, /Page: https:\/\/training\.example\/\?q=a&b#top/);
    assert.match(mail.body, /Couldn’t load & retry\? #2/);
  });
});
