import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addClock,
  addItem,
  cleanSession,
  decodeSession,
  encodeSession,
  formatDuration,
  moveItem,
  removeItem,
  sameSession,
  setItemMinutes,
  setStartTime,
  shareText,
  timeline,
  totalMinutes,
  type DrillInfo,
  type Session,
} from "./session.ts";

const DRILLS: Record<string, DrillInfo> = {
  "team-tag": { name: "Team Tag", phase: "arrival" },
  "build-or-break": { name: "Build or Break", phase: "game" },
  "end-zone": { name: "End Zone", phase: "advanced" },
};
const lookup = (slug: string) => DRILLS[slug];

const SAMPLE: Session = {
  items: [
    { slug: "team-tag", minutes: 15 },
    { slug: "build-or-break", minutes: 20 },
    { slug: "end-zone", minutes: 25 },
  ],
  start: "18:00",
};

describe("session edits", () => {
  it("adds with the phase default and ignores repeats and unknown drills", () => {
    let s: Session = { items: [] };
    s = addItem(s, "team-tag", lookup);
    s = addItem(s, "end-zone", lookup);
    s = addItem(s, "team-tag", lookup);
    s = addItem(s, "nope", lookup);
    assert.deepEqual(s.items, [
      { slug: "team-tag", minutes: 15 },
      { slug: "end-zone", minutes: 20 },
    ]);
  });

  it("moves, removes, clamps minutes and validates the start time", () => {
    let s = moveItem(SAMPLE, "end-zone", -1);
    assert.deepEqual(
      s.items.map((item) => item.slug),
      ["team-tag", "end-zone", "build-or-break"],
    );
    assert.equal(moveItem(SAMPLE, "team-tag", -1), SAMPLE);
    s = removeItem(s, "team-tag");
    assert.equal(s.items.length, 2);
    assert.equal(setItemMinutes(s, "end-zone", 999).items[0].minutes, 60);
    assert.equal(setItemMinutes(s, "end-zone", 0).items[0].minutes, 5);
    assert.equal(setStartTime(s, "25:00").start, undefined);
    assert.equal(setStartTime(s, "09:30").start, "09:30");
  });

  it("cleans stored data", () => {
    const s = cleanSession(
      {
        items: [
          { slug: "team-tag", minutes: 7.4 },
          { slug: "team-tag" },
          { slug: 4 },
          { slug: "end-zone" },
        ],
        start: "x",
      },
      lookup,
    );
    assert.deepEqual(s, {
      items: [
        { slug: "team-tag", minutes: 7 },
        { slug: "end-zone", minutes: 20 },
      ],
    });
    assert.deepEqual(cleanSession(null, lookup), { items: [] });
  });
});

describe("timeline", () => {
  it("adds up offsets and clock times", () => {
    const rows = timeline(SAMPLE, lookup);
    assert.deepEqual(
      rows.map((row) => [row.offset, row.from, row.to]),
      [
        [0, "18:00", "18:15"],
        [15, "18:15", "18:35"],
        [35, "18:35", "19:00"],
      ],
    );
    assert.equal(totalMinutes(SAMPLE), 60);
    assert.equal(timeline({ items: SAMPLE.items }, lookup)[1].from, undefined);
  });

  it("formats clocks and durations", () => {
    assert.equal(addClock("23:50", 20), "00:10");
    assert.equal(formatDuration(45), "45 min");
    assert.equal(formatDuration(60), "1 hr");
    assert.equal(formatDuration(95), "1 hr 35 min");
  });
});

describe("share link", () => {
  it("round-trips through the query string", () => {
    const query = encodeSession(SAMPLE);
    assert.equal(query, "s=team-tag~15,build-or-break~20,end-zone~25&t=18:00");
    const params = new URLSearchParams(query);
    const back = decodeSession(params.get("s"), params.get("t"), lookup);
    assert.ok(sameSession(back, SAMPLE));
  });

  it("drops what it can't use", () => {
    const back = decodeSession("team-tag~abc,ghost~10,end-zone", "7pm", lookup);
    assert.deepEqual(back, {
      items: [
        { slug: "team-tag", minutes: 15 },
        { slug: "end-zone", minutes: 20 },
      ],
    });
    assert.deepEqual(decodeSession(undefined, undefined, lookup), { items: [] });
  });

  it("writes a readable plan with the link", () => {
    const text = shareText(SAMPLE, lookup, "https://example.test/session?s=x");
    assert.equal(
      text,
      [
        "East Leake FC training session (1 hr)",
        "",
        "18:00–18:15  Team Tag · Arrival (15 min)",
        "18:15–18:35  Build or Break · Game related (20 min)",
        "18:35–19:00  End Zone · Advanced (25 min)",
        "",
        "Open the session: https://example.test/session?s=x",
      ].join("\n"),
    );
    assert.match(shareText({ items: SAMPLE.items }, lookup, "u"), /^0–15 min {2}Team Tag/m);
  });
});
