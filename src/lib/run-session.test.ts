import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addMinute,
  cleanRun,
  elapsedMs,
  finish,
  formatClock,
  formatSpent,
  goTo,
  markAlerted,
  pause,
  remainingMs,
  resume,
  runSummary,
  startRun,
} from "./run-session.ts";

const T = 1_000_000;
const S = 1000;
const M = 60 * S;

describe("timing", () => {
  it("counts down from the planned minutes", () => {
    const run = startRun("s1", T);
    assert.equal(elapsedMs(run, T + 90 * S), 90 * S);
    assert.equal(remainingMs(run, 15, T + 90 * S), 13.5 * M);
    assert.equal(remainingMs(run, 15, T + 16 * M), -1 * M);
  });

  it("holds the time while paused and carries on after", () => {
    let run = pause(startRun("s1", T), T + 2 * M);
    assert.equal(elapsedMs(run, T + 10 * M), 2 * M);
    assert.equal(pause(run, T + 5 * M), run, "pausing twice keeps the first pause");
    run = resume(run, T + 10 * M);
    assert.equal(elapsedMs(run, T + 11 * M), 3 * M);
    assert.equal(resume(run, T + 12 * M), run);
  });

  it("adds a minute for this run only and re-arms the alert", () => {
    const run = addMinute(markAlerted(startRun("s1", T)));
    assert.equal(remainingMs(run, 15, T + 15 * M), 1 * M);
    assert.equal(run.alerted, false);
  });
});

describe("moving between activities", () => {
  it("records time on the one left and starts the next fresh", () => {
    let run = addMinute(pause(startRun("s1", T), T + 5 * M));
    run = goTo(run, 1, 3, T + 8 * M);
    assert.equal(run.index, 1);
    assert.deepEqual(run.actualMs, { 0: 5 * M });
    assert.equal(run.pausedAt, null);
    assert.equal(run.extraMinutes, 0);
    assert.equal(elapsedMs(run, T + 9 * M), 1 * M);
  });

  it("adds to an activity's time when coming back to it, and clamps the index", () => {
    let run = goTo(startRun("s1", T), 1, 2, T + 2 * M);
    run = goTo(run, 0, 2, T + 3 * M);
    run = goTo(run, 5, 2, T + 4 * M);
    assert.equal(run.index, 1);
    assert.deepEqual(run.actualMs, { 0: 3 * M, 1: 1 * M });
    assert.equal(goTo(run, 1, 2, T + 5 * M), run);
  });

  it("finishes, freezing the clock and summarising planned against actual", () => {
    let run = goTo(startRun("s1", T), 1, 2, T + 16 * M);
    run = finish(run, T + 36 * M);
    assert.equal(elapsedMs(run, T + 99 * M), 20 * M);
    assert.equal(goTo(run, 0, 2, T + 40 * M), run);
    const summary = runSummary(run, [
      { name: "Team Tag", minutes: 15 },
      { name: "End Zone", minutes: 20 },
    ]);
    assert.deepEqual(summary.rows, [
      { name: "Team Tag", plannedMinutes: 15, actualMs: 16 * M },
      { name: "End Zone", plannedMinutes: 20, actualMs: 20 * M },
    ]);
    assert.equal(summary.plannedMinutes, 35);
    assert.equal(summary.actualMs, 36 * M);
  });
});

describe("formatting", () => {
  it("shows a countdown, then time over", () => {
    assert.equal(formatClock(15 * M), "15:00");
    assert.equal(formatClock(61.2 * S), "1:02");
    assert.equal(formatClock(0), "0:00");
    assert.equal(formatClock(-90 * S), "+1:30");
    assert.equal(formatSpent(45 * S), "45 s");
    assert.equal(formatSpent(18.4 * M), "18 min");
    assert.equal(formatSpent(65 * M), "1 hr 5 min");
  });
});

describe("stored runs", () => {
  it("restores a saved run so a reload resumes it", () => {
    const run = goTo(startRun("s1", T), 1, 3, T + 2 * M);
    assert.deepEqual(cleanRun(JSON.parse(JSON.stringify(run)), 3), run);
  });

  it("clamps or rejects what doesn't fit", () => {
    const run = { ...startRun("s1", T), index: 9, actualMs: { 0: 5, 7: 3, x: 1 } };
    const cleaned = cleanRun(run, 2);
    assert.equal(cleaned?.index, 1);
    assert.deepEqual(cleaned?.actualMs, { 0: 5 });
    assert.equal(cleanRun(startRun("s1", T), 0), null);
    assert.equal(cleanRun({ index: 0 }, 2), null);
    assert.equal(cleanRun("run", 2), null);
  });
});
