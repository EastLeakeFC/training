import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  cleanSaved,
  duplicateSession,
  migrateV1,
  newSession,
  renameSession,
  touch,
  uniqueName,
  withPlan,
  type SavedSession,
} from "./session-library.ts";
import { cleanName, encodeSession, shareText, type DrillInfo } from "./session.ts";

const DRILLS: Record<string, DrillInfo> = {
  "team-tag": { name: "Team Tag", phase: "arrival" },
  "end-zone": { name: "End Zone", phase: "advanced" },
};
const lookup = (slug: string) => DRILLS[slug];
const T0 = "2026-11-27T10:00:00.000Z";
const T1 = "2026-11-27T11:00:00.000Z";
const ID = "0b7c1f2e-1111-4a2b-9c3d-123456789abc";

const sample: SavedSession = newSession({
  id: ID,
  now: T0,
  name: "U10 Tuesday",
  from: { items: [{ slug: "team-tag", minutes: 15 }], start: "18:00" },
});

describe("names", () => {
  it("cleans whitespace and caps length", () => {
    assert.equal(cleanName("  U10   Tuesday \n"), "U10 Tuesday");
    assert.equal(cleanName("x".repeat(80)).length, 60);
    assert.equal(cleanName(42), "");
  });

  it("numbers default sessions and suffixes clashes", () => {
    assert.equal(uniqueName("Session", []), "Session 1");
    assert.equal(uniqueName("Session", ["Session 1", "session 3"]), "Session 2");
    assert.equal(uniqueName("U10 Tuesday", ["Other"]), "U10 Tuesday");
    assert.equal(uniqueName("U10 Tuesday", ["u10 tuesday", "U10 Tuesday (2)"]), "U10 Tuesday (3)");
    assert.equal(uniqueName("   ", []), "Session 1");
    const long = "y".repeat(60);
    assert.equal(uniqueName(long, [long]).length, 60);
    assert.ok(uniqueName(long, [long]).endsWith(" (2)"));
  });
});

describe("session records", () => {
  it("creates a row with id, timestamps and a copy of the plan", () => {
    assert.deepEqual(sample, {
      id: ID,
      name: "U10 Tuesday",
      items: [{ slug: "team-tag", minutes: 15 }],
      start: "18:00",
      createdAt: T0,
      updatedAt: T0,
    });
    assert.deepEqual(newSession({ id: ID, now: T0, name: "" }).items, []);
  });

  it("renames, ignoring blanks and no-ops", () => {
    const renamed = renameSession(sample, "  U10  Weds ", T1);
    assert.equal(renamed.name, "U10 Weds");
    assert.equal(renamed.updatedAt, T1);
    assert.equal(renameSession(sample, "   ", T1), sample);
    assert.equal(renameSession(sample, "U10 Tuesday", T1), sample);
  });

  it("duplicates with a new id, new times and a unique name", () => {
    const copy = duplicateSession(sample, {
      id: "ffff0000-2222-4a2b-9c3d-123456789abc",
      now: T1,
      existingNames: ["U10 Tuesday", "Copy of U10 Tuesday"],
    });
    assert.equal(copy.name, "Copy of U10 Tuesday (2)");
    assert.notEqual(copy.id, sample.id);
    assert.equal(copy.createdAt, T1);
    assert.deepEqual(copy.items, sample.items);
    assert.notEqual(copy.items, sample.items);
  });

  it("swaps the plan, dropping a cleared start time", () => {
    const next = withPlan(sample, { items: [] });
    assert.deepEqual(next, {
      id: ID,
      name: "U10 Tuesday",
      items: [],
      createdAt: T0,
      updatedAt: T0,
    });
    assert.equal("start" in next, false);
  });

  it("touches updatedAt only", () => {
    const touched = touch(sample, T1);
    assert.equal(touched.updatedAt, T1);
    assert.equal(touched.createdAt, T0);
  });
});

describe("stored rows", () => {
  it("keeps a good row and cleans its plan", () => {
    const row = cleanSaved(
      { ...sample, items: [...sample.items, { slug: "ghost" }], extra: true },
      lookup,
    );
    assert.deepEqual(row, sample);
  });

  it("drops rows with a bad id, name or date", () => {
    assert.equal(cleanSaved({ ...sample, id: "x" }, lookup), null);
    assert.equal(cleanSaved({ ...sample, id: "../../etc" }, lookup), null);
    assert.equal(cleanSaved({ ...sample, name: "  " }, lookup), null);
    assert.equal(cleanSaved({ ...sample, updatedAt: "yesterday" }, lookup), null);
    assert.equal(cleanSaved(null, lookup), null);
    assert.equal(cleanSaved("row", lookup), null);
  });

  it("migrates the old single session as My session", () => {
    const migrated = migrateV1(
      { items: [{ slug: "end-zone", minutes: 25 }], start: "09:30" },
      { id: ID, now: T0, lookup },
    );
    assert.equal(migrated?.name, "My session");
    assert.deepEqual(migrated?.items, [{ slug: "end-zone", minutes: 25 }]);
    assert.equal(migrated?.start, "09:30");
    assert.equal(migrateV1({ items: [] }, { id: ID, now: T0, lookup }), null);
    assert.equal(migrateV1("garbage", { id: ID, now: T0, lookup }), null);
  });
});

describe("names in the share link", () => {
  it("adds n= and uses the name as the message title", () => {
    const query = encodeSession(sample, "U10 Tuesday");
    assert.equal(new URLSearchParams(query).get("n"), "U10 Tuesday");
    assert.equal(new URLSearchParams(encodeSession(sample)).get("n"), null);
    const text = shareText(sample, lookup, "https://x.test", "U10 Tuesday");
    assert.match(text, /^U10 Tuesday \(15 min\)\n/);
    assert.match(shareText(sample, lookup, "u"), /^East Leake FC training session \(15 min\)/);
  });
});
