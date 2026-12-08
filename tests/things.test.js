// The pure functions of things.js: how the widget reads the snapshot and words what it shows.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  agoWords,
  availableWords,
  durationWords,
  isStale,
  minutesWords,
  readSnapshot,
  readyList,
  safeLink,
  shiftExample,
  sinceWords,
  sortReady,
  sortOrders,
} from "../things.js";

const nowMs = Date.parse("2026-11-18T10:00:00Z");

test("null means that no task app is set up", () => {
  assert.deepEqual(readSnapshot(null), { kind: "notSetUp" });
});

test("data of another shape or version does not fit", () => {
  for (const value of [[], "text", 3, {}, { version: 2 }, { version: "1" }]) {
    assert.deepEqual(readSnapshot(value), { kind: "unsupported" }, JSON.stringify(value));
  }
});

test("a snapshot keeps each Thing with a name, and drops the others", () => {
  const result = readSnapshot({
    version: 1,
    readyThings: [{ id: 1, name: "Read" }, { id: 2 }, null, "x", { id: 3, name: "  " }],
    activeThing: { id: 9 },
    unknownField: true,
  });
  assert.equal(result.kind, "snapshot");
  assert.deepEqual(
    result.snapshot.readyThings.map((thing) => thing.name),
    ["Read"],
  );
  assert.equal(result.snapshot.activeThing, null);
  assert.equal(result.snapshot.readyThingCount, 1);
  assert.equal(result.snapshot.availableMinutes, null);
  assert.deepEqual(result.snapshot.groups, []);
});

test("a field of the wrong type reads as missing", () => {
  const { snapshot } = readSnapshot({
    version: 1,
    generatedAt: 5,
    availableMinutes: "lots",
    readyThingCount: -3,
    readyThings: "none",
    activeThing: { id: "a", name: "Cook", importanceLevel: "urgent", durationMinimumMinutes: "ten" },
  });
  assert.equal(snapshot.generatedAt, null);
  assert.equal(snapshot.availableMinutes, null);
  assert.equal(snapshot.readyThingCount, 0);
  assert.deepEqual(snapshot.readyThings, []);
  assert.equal(snapshot.activeThing.importanceLevel, null);
  assert.equal(snapshot.activeThing.durationMinimumMinutes, null);
});

test("only an https address becomes a link", () => {
  assert.equal(safeLink("https://things.example.com/t/1"), "https://things.example.com/t/1");
  for (const value of [
    "http://things.example.com",
    "javascript:alert(1)",
    "HTTPS://things.example.com",
    " https://x.example.com",
    "https://",
    "data:text/html,hi",
    null,
    42,
  ]) {
    assert.equal(safeLink(value), null, String(value));
  }
});

test("minutes read as hours and minutes", () => {
  assert.equal(minutesWords(0), "0 min");
  assert.equal(minutesWords(45), "45 min");
  assert.equal(minutesWords(60), "1 h");
  assert.equal(minutesWords(95), "1 h 35 min");
  assert.equal(minutesWords(12.6), "13 min");
});

test("a duration reads as one value or a range", () => {
  assert.equal(durationWords(20, 20), "20 min");
  assert.equal(durationWords(15, 30), "15–30 min");
  assert.equal(durationWords(30, 90), "30 min–1 h 30 min");
  assert.equal(durationWords(null, 30), "Up to 30 min");
  assert.equal(durationWords(15, null), "15 min or more");
  assert.equal(durationWords(null, null), null);
});

test("the time left reads in words", () => {
  assert.equal(availableWords(95), "1 h 35 min left");
  assert.equal(availableWords(0), "No time left");
  assert.equal(availableWords(null), null);
});

test("a past time reads as how long ago", () => {
  assert.equal(agoWords("2026-11-18T09:59:40Z", nowMs), "just now");
  assert.equal(agoWords("2026-11-18T10:05:00Z", nowMs), "just now");
  assert.equal(agoWords("2026-11-18T09:55:00Z", nowMs), "5 min ago");
  assert.equal(agoWords("2026-11-18T07:00:00Z", nowMs), "3 h ago");
  assert.equal(agoWords("2026-11-16T09:00:00Z", nowMs), "2 days ago");
  assert.equal(agoWords("2026-11-17T09:00:00Z", nowMs), "1 day ago");
});

test("the active time reads in words", () => {
  assert.equal(sinceWords("2026-11-18T09:35:00Z", nowMs), "Active for 25 min");
  assert.equal(sinceWords("2026-11-18T09:59:50Z", nowMs), "Active for less than a minute");
  assert.equal(sinceWords(null, nowMs), "Active");
});

test("data older than 15 minutes is stale", () => {
  assert.equal(isStale("2026-11-18T09:50:00Z", nowMs), false);
  assert.equal(isStale("2026-11-18T09:40:00Z", nowMs), true);
  assert.equal(isStale(null, nowMs), false);
});

test("the list leaves out the Things shown above it, and counts the rest", () => {
  const things = ["a", "b", "c", "d", "e", "f", "g"].map((id) => ({ id, name: id.toUpperCase() }));
  const { snapshot } = readSnapshot({
    version: 1,
    activeThing: { id: "a", name: "A" },
    nextThing: { id: "b", name: "B" },
    readyThingCount: 20,
    readyThingsTruncated: true,
    readyThings: things,
  });
  const list = readyList(snapshot, 3);
  assert.deepEqual(
    list.items.map((item) => item.id),
    ["c", "d", "e"],
  );
  // 20 ready, 2 shown above, 3 in the list.
  assert.equal(list.more, 15);
  assert.equal(list.total, 18);
});

test("the example moves to the present, and keeps its time spans", () => {
  const example = {
    version: 1,
    generatedAt: "2026-01-01T09:00:00Z",
    activeThingSince: "2026-01-01T08:40:00Z",
    nextAvailableAt: "2026-01-01T11:00:00Z",
  };
  const shifted = shiftExample(example, nowMs);
  assert.equal(shifted.generatedAt, "2026-11-18T10:00:00.000Z");
  assert.equal(shifted.activeThingSince, "2026-11-18T09:40:00.000Z");
  assert.equal(shifted.nextAvailableAt, "2026-11-18T12:00:00.000Z");
});

test("a Thing with no name but a description keeps it, with the description as its title", () => {
  const { snapshot } = readSnapshot({
    version: 1,
    readyThings: [
      { id: "a", name: "", description: "Ask the neighbours about the parcel" },
      { id: "b", description: "   " },
    ],
  });
  assert.equal(snapshot.readyThings.length, 1);
  assert.equal(snapshot.readyThings[0].name, "Ask the neighbours about the parcel");
  assert.equal(snapshot.readyThings[0].description, null);
  assert.equal(snapshot.readyThings[0].untitled, true);
});

/** A ready Thing as readSnapshot gives it, for the sorts. */
function ready(id, changes = {}) {
  return readSnapshot({
    version: 1,
    readyThings: [
      {
        id,
        name: changes.name ?? id,
        groupName: "Home",
        importance: 0.5,
        durationMinimumMinutes: 10,
        durationMaximumMinutes: 10,
        ...changes,
      },
    ],
  }).snapshot.readyThings[0];
}

const ids = (things) => things.map((thing) => thing.id);

test("best first is the order of Things' own pick with unlimited time: importance first", () => {
  const things = [ready("low", { importance: 0.2 }), ready("high", { importance: 0.9 }), ready("mid")];
  assert.deepEqual(ids(sortReady(things, "best")), ["high", "mid", "low"]);
});

test("best first: with the same importance, a Thing with a deadline goes first, the nearest deadline first", () => {
  const total = { repetitions: 1, repetitionsUnit: "total" };
  const things = [
    ready("none"),
    ready("later", { finishDate: "2026-12-01T00:00:00Z", frequency: total }),
    ready("sooner", { finishDate: "2026-11-20T00:00:00Z", frequency: total }),
    // A finish date of a repeating Thing is its end, not a deadline.
    ready("repeating", { finishDate: "2026-11-19T00:00:00Z", frequency: { repetitionsUnit: "week" } }),
  ];
  assert.deepEqual(ids(sortReady(things, "best")), ["sooner", "later", "none", "repeating"]);
});

test("best first: then the longest expected duration, then the Thing rejected longest ago", () => {
  const things = [
    ready("short", { durationMinimumMinutes: 5, durationMaximumMinutes: 60 }),
    ready("long", { durationMinimumMinutes: 40, durationMaximumMinutes: 45 }),
    ready("rejected", { lastRejection: "2026-11-18T09:00:00Z" }),
    ready("neverRejected"),
  ];
  // Expected duration: the minimum and 67 % of the gap, as Things counts it: 5 + 55 × 0.67 = 41.85 < 43.35.
  assert.deepEqual(ids(sortReady(things, "best")), ["long", "short", "neverRejected", "rejected"]);
});

test("the other sorts: importance, shortest, group and name", () => {
  const things = [
    ready("b", { name: "banana", groupName: "Work", importance: 0.3, durationMaximumMinutes: 30 }),
    ready("a", {
      name: "Apple",
      groupName: "Work",
      importance: 0.8,
      durationMinimumMinutes: 1,
      durationMaximumMinutes: 2,
    }),
    ready("c", { name: "cherry", groupName: "Home", importance: 0.5 }),
  ];
  assert.deepEqual(ids(sortReady(things, "importance")), ["a", "c", "b"]);
  assert.deepEqual(ids(sortReady(things, "shortest")), ["a", "c", "b"]);
  assert.deepEqual(ids(sortReady(things, "group")), ["c", "a", "b"]);
  assert.deepEqual(ids(sortReady(things, "name")), ["a", "b", "c"]);
  // The list that it gets stays as it is.
  assert.deepEqual(ids(things), ["b", "a", "c"]);
});

test("an unknown sort reads as best first, the default", () => {
  assert.equal(sortOrders[0].id, "best");
  const things = [ready("low", { importance: 0.2 }), ready("high", { importance: 0.9 })];
  assert.deepEqual(ids(sortReady(things, "unknown")), ["high", "low"]);
});
