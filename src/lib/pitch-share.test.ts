import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyDiff,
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

function encodePitchEditsRaw(value: unknown) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}
