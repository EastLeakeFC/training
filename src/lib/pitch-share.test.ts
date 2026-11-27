import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyDiff,
  comparePitchEdits,
  sharedEditsFor,
  decodePitchEdits,
  diffItems,
  encodePitchEdits,
  fitBudget,
  sameEdits,
} from "./pitch-share.ts";
import type { PitchItem } from "./pitch.ts";

const BASE: PitchItem[] = [
  { id: "a", type: "player", x: 10, y: 10, color: "red" },
  { id: "b", type: "player", x: 20, y: 20, color: "blue" },
  { id: "c", type: "ball", x: 50, y: 50 },
];

describe("diff and apply", () => {
  it("returns null when nothing changed, ignoring drag noise", () => {
    assert.equal(diffItems(BASE, BASE), null);
    const nudged = BASE.map((item) => (item.id === "a" ? { ...item, x: 10.04 } : item));
    assert.equal(diffItems(BASE, nudged), null);
  });

  it("round-trips a move, a recolour, a removal and an addition", () => {
    const edited: PitchItem[] = [
      { id: "a", type: "player", x: 90.123, y: 90, color: "red" },
      { id: "b", type: "player", x: 20, y: 20, color: "yellow" },
      { id: "n1", type: "cone", x: 5, y: 5 },
    ];
    const diff = diffItems(BASE, edited);
    assert.deepEqual(diff?.r, ["c"]);
    assert.deepEqual(
      diff?.u?.map((item) => item.id),
      ["a", "b", "n1"],
    );
    const back = applyDiff(BASE, diff!);
    assert.deepEqual(
      back.map((item) => item.id),
      ["a", "b", "n1"],
    );
    assert.equal((back[0] as { x: number }).x, 90.1);
    assert.ok(sameEdits(BASE, diff!, diffItems(BASE, back)!));
  });
});

describe("link encoding", () => {
  it("round-trips through base64url, including unicode labels", () => {
    const edits = {
      "team-tag": { u: [{ id: "t", type: "text", x: 1, y: 2, text: "Zone ½ – “A”" } as PitchItem] },
      "one-direction~1": { r: ["x"] },
    };
    const encoded = encodePitchEdits(edits);
    assert.match(encoded, /^[A-Za-z0-9_-]+$/);
    assert.deepEqual(decodePitchEdits(encoded), edits);
    assert.equal(encodePitchEdits({}), "");
  });

  it("ignores anything malformed", () => {
    assert.deepEqual(decodePitchEdits("not base64 !!"), {});
    assert.deepEqual(decodePitchEdits(undefined), {});
    assert.deepEqual(decodePitchEdits(encodePitchEditsRaw([1, 2])), {});
    const messy = encodePitchEditsRaw({
      "Bad Key": { r: ["a"] },
      ok: {
        r: ["a", 5],
        u: [
          { id: "p", type: "player", x: 999, y: 10, color: "red" },
          { id: "q", type: "rocket", x: 1, y: 1 },
          { id: "s", type: "ball", x: "1", y: 1 },
          { type: "ball", x: 1, y: 1 },
        ],
      },
    });
    assert.deepEqual(decodePitchEdits(messy), {
      ok: { r: ["a"], u: [{ id: "p", type: "player", x: 150, y: 10, color: "red" }] },
    });
  });

  it("drops the biggest pitches first to fit the budget", () => {
    const big = {
      u: Array.from(
        { length: 60 },
        (_, i) => ({ id: `n${i}`, type: "ball", x: i, y: i }) as PitchItem,
      ),
    };
    const small = { r: ["a"] };
    const fitted = fitBudget({ big, small }, 200);
    assert.equal(fitted.dropped, true);
    assert.deepEqual(Object.keys(fitted.edits), ["small"]);
    assert.ok(fitted.encoded.length <= 200);
    assert.equal(fitBudget({ small }, 200).dropped, false);
  });
});

describe("sharedEditsFor", () => {
  const link = encodePitchEdits({
    "team-tag": { r: ["a"] },
    "one-direction~1": { r: ["b"] },
    "not-in-session": { r: ["c"] },
  });

  it("keeps only edits for the session's pitches, second pitches included", () => {
    assert.deepEqual(sharedEditsFor(link, ["team-tag", "one-direction", "one-direction~1"]), {
      "team-tag": { r: ["a"] },
      "one-direction~1": { r: ["b"] },
    });
  });

  it("accepts any iterable of keys, such as a Map's keys", () => {
    const keys = new Map([["team-tag", 1]]).keys();
    assert.deepEqual(sharedEditsFor(link, keys), { "team-tag": { r: ["a"] } });
  });

  it("returns nothing for a bad or missing link, or no pitches", () => {
    assert.deepEqual(sharedEditsFor("%%%", ["team-tag"]), {});
    assert.deepEqual(sharedEditsFor(undefined, ["team-tag"]), {});
    assert.deepEqual(sharedEditsFor(link, []), {});
  });
});

describe("comparePitchEdits", () => {
  const bases = new Map([
    ["team-tag", { slug: "team-tag", items: BASE }],
    ["one-direction", { slug: "one-direction", items: BASE }],
    ["one-direction~1", { slug: "one-direction", items: BASE }],
  ]);
  const names: Record<string, string> = {
    "team-tag": "Team Tag",
    "one-direction": "One Direction",
  };
  const nameOf = (slug: string) => names[slug] ?? slug;
  const moved = (x: number) =>
    diffItems(
      BASE,
      BASE.map((item) => (item.id === "a" ? { ...item, x } : item)),
    )!;
  const compare = (edits: Record<string, ReturnType<typeof moved>>, local = {}) =>
    comparePitchEdits({ edits, bases, local, nameOf });

  it("reports nothing when the link has no edits", () => {
    assert.deepEqual(compare({}), { differs: false, editedNames: [], overwrites: [] });
  });

  it("names edited drills; nothing to overwrite on a device without edits", () => {
    assert.deepEqual(compare({ "team-tag": moved(90) }), {
      differs: true,
      editedNames: ["Team Tag"],
      overwrites: [],
    });
  });

  it("treats a matching local edit as no change, after rounding", () => {
    const result = compare({ "team-tag": moved(90) }, { "team-tag": moved(90.04) });
    assert.equal(result.differs, false);
    assert.deepEqual(result.overwrites, []);
    assert.deepEqual(result.editedNames, ["Team Tag"]);
  });

  it("flags a different local edit as one that would be replaced", () => {
    assert.deepEqual(compare({ "team-tag": moved(90) }, { "team-tag": moved(5) }), {
      differs: true,
      editedNames: ["Team Tag"],
      overwrites: ["Team Tag"],
    });
  });

  it("ignores the device's edits to pitches the link doesn't carry", () => {
    const result = compare({}, { "team-tag": moved(5) });
    assert.equal(result.differs, false);
    assert.deepEqual(result.overwrites, []);
  });

  it("names a drill once when both its pitches are edited", () => {
    const result = compare(
      { "one-direction": moved(30), "one-direction~1": moved(40) },
      { "one-direction": moved(1), "one-direction~1": moved(2) },
    );
    assert.deepEqual(result.editedNames, ["One Direction"]);
    assert.deepEqual(result.overwrites, ["One Direction"]);
  });

  it("skips pitches it has no base for", () => {
    assert.deepEqual(compare({ "ghost-drill": moved(90) }), {
      differs: false,
      editedNames: [],
      overwrites: [],
    });
  });
});

function encodePitchEditsRaw(value: unknown) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}
