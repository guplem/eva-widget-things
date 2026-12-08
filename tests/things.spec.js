// What the widget shows for each answer of eva/task-app.json.
import { expect, test } from "@playwright/test";
import { fakeTaskApp, fixClock, minutesAgo, snapshot, thing } from "./helpers.js";

test.use({ timezoneId: "UTC", locale: "en-US" });

const widget = (page) => page.locator(".widget");

async function open(page, size, answer) {
  await fixClock(page);
  if (answer !== undefined) await fakeTaskApp(page, answer);
  await page.goto(`/?size=${size}`);
  await expect(widget(page)).toHaveAttribute("data-ready", "true");
}

const active = thing({
  id: "active",
  name: "Write the trip plan",
  groupName: "Travel",
  importanceLevel: "mandatory",
  durationMinimumMinutes: 30,
  durationMaximumMinutes: 60,
  url: "https://things.example.com/things/active",
});
const next = thing({
  id: "next",
  name: "Call the bank",
  groupName: "Money",
  importanceLevel: "critical",
  durationMinimumMinutes: 15,
  durationMaximumMinutes: 15,
});
const ready = Array.from({ length: 8 }, (_, index) =>
  thing({ id: `ready-${String(index)}`, name: `Ready Thing ${String(index + 1)}` }),
);

test("shows the active Thing, how long it has been active, and a link to it", async ({ page }) => {
  await open(page, "large", {
    body: snapshot({ activeThing: active, activeThingSince: minutesAgo(25), nextThing: active }),
  });
  const card = page.locator('[data-role="active"]');
  await expect(card).toContainText("Write the trip plan");
  await expect(card).toContainText("Active for 25 min");
  await expect(card).toContainText("Travel");
  await expect(card).toContainText("Mandatory");
  await expect(card).toContainText("30 min–1 h");
  const link = card.getByRole("link", { name: "Write the trip plan" });
  await expect(link).toHaveAttribute("href", "https://things.example.com/things/active");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  // The next Thing is the active one: no second card.
  await expect(page.locator('[data-role="next"]')).toBeHidden();
});

test("shows the next Thing when it differs from the active one", async ({ page }) => {
  await open(page, "large", {
    body: snapshot({ activeThing: active, activeThingSince: minutesAgo(5), nextThing: next }),
  });
  const card = page.locator('[data-role="next"]');
  await expect(card).toContainText("Next");
  await expect(card).toContainText("Call the bank");
  await expect(card).toContainText("Critical");
  await expect(card).toContainText("15 min");
});

test("with no active Thing, says so and shows the next one", async ({ page }) => {
  await open(page, "large", { body: snapshot({ nextThing: next, readyThingCount: 1, readyThings: [next] }) });
  await expect(page.locator('[data-role="active"]')).toContainText("Nothing active");
  await expect(page.locator('[data-role="next"]')).toContainText("Call the bank");
});

test("says why there is no next Thing: no session time left", async ({ page }) => {
  await open(page, "large", {
    body: snapshot({
      availableMinutes: 0,
      nextThingReason: "noAvailableTime",
      readyThingCount: 1,
      readyThings: [next],
    }),
  });
  await expect(page.locator('[data-role="next"]')).toContainText("No time left in your session");
  await expect(page.locator('[data-role="summary"]')).toHaveText("No time left");
});

test("says why there is no next Thing: nothing can be done now, and when that changes", async ({ page }) => {
  await open(page, "large", {
    body: snapshot({
      nextThingReason: "nothingAvailable",
      nextAvailableAt: "2026-11-18T14:30:00Z",
      readyThingCount: 1,
      readyThings: [next],
    }),
  });
  await expect(page.locator('[data-role="next"]')).toContainText("Nothing can be done now");
  await expect(page.locator('[data-role="next"]')).toContainText("2:30 PM");
});

test("lists the first ready Things, each a link with its group, importance and duration", async ({ page }) => {
  await open(page, "large", {
    body: snapshot({ readyThingCount: 12, readyThingsTruncated: true, readyThings: ready }),
  });
  const items = page.locator('[data-role="ready"] li');
  await expect(items).toHaveCount(5);
  await expect(items.first()).toContainText("Ready Thing 1");
  await expect(items.first()).toContainText("Home");
  await expect(items.first()).toContainText("Desirable");
  await expect(items.first()).toContainText("10–20 min");
  await expect(items.first().getByRole("link")).toHaveAttribute("href", "https://things.example.com/things/thing-1");
  await expect(page.locator('[data-role="more"]')).toHaveText("and 7 more");
});

test("shows the time left in the session", async ({ page }) => {
  await open(page, "medium", { body: snapshot({ availableMinutes: 95 }) });
  await expect(page.locator('[data-role="summary"]')).toHaveText("1 h 35 min left");
});

test("says when no task app is set up", async ({ page }) => {
  await open(page, "medium", { body: null });
  await expect(page.locator('[data-role="state"]')).toContainText("No task app yet");
});

test("says when the task app failed", async ({ page }) => {
  await open(page, "medium", { status: 502 });
  await expect(page.locator('[data-role="state"]')).toContainText("Things is not available now");
});

test("says when the data does not fit", async ({ page }) => {
  await open(page, "medium", { body: { version: 2, things: [] } });
  await expect(page.locator('[data-role="state"]')).toContainText("This data does not fit");
});

test("says when nothing is ready", async ({ page }) => {
  await open(page, "medium", { body: snapshot({ nextThingReason: "nothingAvailable" }) });
  await expect(page.locator('[data-role="state"]')).toContainText("Nothing to do now");
});

test("shows when the data was made, and marks old data", async ({ page }) => {
  await open(page, "large", { body: snapshot({ generatedAt: minutesAgo(3), nextThing: next }) });
  await expect(page.locator('[data-role="status"]')).toHaveText("Updated 3 min ago");
  await expect(page.locator('[data-role="status"]')).not.toHaveClass(/stale/);
});

test("marks data older than 15 minutes as stale", async ({ page }) => {
  await open(page, "large", { body: snapshot({ generatedAt: minutesAgo(120), nextThing: next }) });
  await expect(page.locator('[data-role="status"]')).toHaveText("Updated 2 h ago");
  await expect(page.locator('[data-role="status"]')).toHaveClass(/stale/);
});

test("shows text from the data as text, and links only https addresses", async ({ page }) => {
  const evil = thing({
    id: "evil",
    name: '<img src=x onerror="window.hacked=1">',
    groupName: "<b>bold</b>",
    url: "javascript:window.hacked=1",
  });
  await open(page, "large", { body: snapshot({ activeThing: evil, readyThingCount: 1, readyThings: [evil] }) });
  await expect(page.locator('[data-role="active"]')).toContainText('<img src=x onerror="window.hacked=1">');
  await expect(page.locator(".widget img, .widget b")).toHaveCount(0);
  await expect(page.locator('.widget a[href^="javascript"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.hacked)).toBeUndefined();
});

test("outside Eva, shows the example data, moved to the present", async ({ page }) => {
  await open(page, "large");
  await expect(page.locator('[data-role="active"]')).toContainText("Active for");
  await expect(page.locator('[data-role="status"]')).toHaveText("Example data · updated just now");
  await expect(page.locator('[data-role="ready"] li').first()).toBeVisible();
});

test("the small size shows the active Thing and the time left", async ({ page }) => {
  await open(page, "small", {
    body: snapshot({ activeThing: active, activeThingSince: minutesAgo(25), readyThingCount: 8, readyThings: ready }),
  });
  await expect(page.locator('[data-role="active"]')).toContainText("Write the trip plan");
  await expect(page.locator('[data-role="ready"]')).toBeHidden();
});

test("the header size shows one line with the active Thing", async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 72 });
  await open(page, "header", {
    body: snapshot({ activeThing: active, activeThingSince: minutesAgo(25), readyThingCount: 8, readyThings: ready }),
  });
  await expect(page.locator('[data-role="active"]')).toContainText("Write the trip plan");
  await expect(page.locator('[data-role="ready"]')).toBeHidden();
});

test("the demo server answers a broken address with 404, and keeps running", async ({ request }) => {
  expect((await request.get("/%E0%A4%A")).status()).toBe(404);
  expect((await request.get("/")).status()).toBe(200);
});

test("a part with nothing to show leaves no text behind", async ({ page }) => {
  await open(page, "large", {
    body: snapshot({ nextThingReason: "noAvailableTime", nextThing: null, activeThing: active }),
  });
  await expect(page.locator('[data-role="body"]')).not.toContainText("null");
});

test("a Thing with only a description shows it once, as its title, in two lines at most", async ({ page }) => {
  const description = "Ask the neighbours whether they took in the parcel. ".repeat(6).trim();
  const untitled = thing({ id: "untitled", name: "", description });
  await open(page, "large", {
    body: snapshot({
      activeThing: untitled,
      activeThingSince: minutesAgo(5),
      readyThingCount: 1,
      readyThings: [untitled],
    }),
  });
  const card = page.locator('[data-role="active"]');
  const title = card.locator(".thing-name");
  await expect(title).toHaveText(description);
  await expect(card.locator(".description")).toHaveCount(0);
  const lines = await title.evaluate(
    (node) => node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).lineHeight),
  );
  expect(lines).toBeLessThanOrEqual(2.1);
});

/** Answers eva/state.json as Eva does, and keeps each body that the widget saves. */
async function fakeState(page, saved) {
  const writes = [];
  await page.route("**/eva/state.json", async (route) => {
    if (route.request().method() === "PUT") {
      writes.push(route.request().postDataJSON());
      await route.fulfill({ status: 204 });
    } else {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(saved) });
    }
  });
  return writes;
}

const unsorted = [
  thing({
    id: "a",
    name: "Sort the cables",
    groupName: "Home",
    importance: 0.1,
    importanceLevel: "negligible",
    durationMinimumMinutes: 5,
    durationMaximumMinutes: 5,
  }),
  thing({
    id: "b",
    name: "Pay the bill",
    groupName: "Money",
    importance: 0.9,
    importanceLevel: "critical",
    durationMinimumMinutes: 30,
    durationMaximumMinutes: 60,
  }),
  thing({ id: "c", name: "Answer the letter", groupName: "Work", importance: 0.9, importanceLevel: "critical" }),
];

const readyNames = (page) => page.locator('[data-role="ready"] .thing-name');

test("lists the ready Things best first by default, as Things would pick them with unlimited time", async ({
  page,
}) => {
  await open(page, "large", { body: snapshot({ readyThingCount: 3, readyThings: unsorted }) });
  await expect(readyNames(page)).toHaveText(["Pay the bill", "Answer the letter", "Sort the cables"]);
  await expect(page.locator('[data-role="sort"]')).toHaveValue("best");
});

test("sorts the ready Things another way, and keeps the choice in the widget's state", async ({ page }) => {
  const writes = await fakeState(page, { otherKey: 1 });
  await open(page, "large", { body: snapshot({ readyThingCount: 3, readyThings: unsorted }) });
  await page.locator('[data-role="sort"]').selectOption("name");
  await expect(readyNames(page)).toHaveText(["Answer the letter", "Pay the bill", "Sort the cables"]);
  await expect.poll(() => writes.at(-1)).toEqual({ otherKey: 1, readySort: "name" });
  await page.locator('[data-role="sort"]').selectOption("shortest");
  await expect(readyNames(page)).toHaveText(["Sort the cables", "Answer the letter", "Pay the bill"]);
});

test("shows the ready Things in the sort saved in the widget's state", async ({ page }) => {
  await fakeState(page, { readySort: "group" });
  await open(page, "large", { body: snapshot({ readyThingCount: 3, readyThings: unsorted }) });
  await expect(page.locator('[data-role="sort"]')).toHaveValue("group");
  await expect(readyNames(page)).toHaveText(["Sort the cables", "Pay the bill", "Answer the letter"]);
});

test("outside Eva, the sort still changes, and stays in memory", async ({ page }) => {
  await open(page, "large", { body: snapshot({ readyThingCount: 3, readyThings: unsorted }) });
  await page.locator('[data-role="sort"]').selectOption("importance");
  await expect(readyNames(page)).toHaveText(["Pay the bill", "Answer the letter", "Sort the cables"]);
  await page.locator('[data-role="sort"]').selectOption("name");
  await expect(readyNames(page)).toHaveText(["Answer the letter", "Pay the bill", "Sort the cables"]);
});
