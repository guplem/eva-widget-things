// Helpers for the widget tests. They play Eva's part, with no local server of Eva.

/** The moment that the tests take as "now", so each text that counts time is the same at each run. */
export const now = new Date("2026-11-18T10:00:00Z");

/** Minutes before `now`, as an ISO 8601 time. */
export function minutesAgo(minutes) {
  return new Date(now.getTime() - minutes * 60000).toISOString();
}

/** Stops the page's clock at `now`, in UTC, so the times of the tests read the same everywhere. */
export async function fixClock(page) {
  await page.clock.setFixedTime(now);
}

/**
 * Answers eva/task-app.json as Eva does: with this snapshot, with `null` for "no task app", or with
 * a status code alone, such as 502 when the command failed.
 */
export async function fakeTaskApp(page, { status = 200, body } = {}) {
  await page.route("**/eva/task-app.json", (route) =>
    status === 200
      ? route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body ?? null) })
      : route.fulfill({ status }),
  );
}

/** A Thing with the fields of snapshot version 1, and the given changes. */
export function thing(changes = {}) {
  return {
    id: "thing-1",
    groupId: "group-1",
    groupName: "Home",
    name: "Water the plants",
    description: "",
    importance: 0.5,
    importanceLevel: "desirable",
    durationMinimumMinutes: 10,
    durationMaximumMinutes: 20,
    state: "ready",
    blockReason: null,
    completion: "notStarted",
    url: "https://things.example.com/things/thing-1",
    ...changes,
  };
}

/** A snapshot of version 1, fresh at `now`, with the given changes. */
export function snapshot(changes = {}) {
  return {
    version: 1,
    generatedAt: minutesAgo(0),
    instanceUrl: "https://things.example.com",
    availableMinutes: 95,
    activeThing: null,
    activeThingSince: null,
    nextThing: null,
    nextThingReason: null,
    nextAvailableAt: null,
    groups: [],
    readyThingCount: 0,
    readyThingsTruncated: false,
    readyThings: [],
    ...changes,
  };
}
