// The widget reads the person's task app through fetch to a relative path. Inside Eva, Eva answers
// eva/task-app.json with what the task app command printed: here, the snapshot of Things. Outside
// Eva, that path answers 404, and the widget shows the mock example/task-app.json. It writes only
// its own state, eva/state.json: the sort of the ready Things. Outside Eva, the sort stays in
// memory. See the contract: https://github.com/guplem/eva/blob/main/docs/widgets.md
import {
  agoWords,
  availableWords,
  durationWords,
  isEmpty,
  isStale,
  levelWords,
  nextIsActive,
  readSnapshot,
  readyList,
  shiftExample,
  sinceWords,
  sortOrders,
} from "./things.js";

const sizes = ["small", "medium", "large", "tall", "xlarge", "header", "full"];
/** How many ready Things each size lists. The small and header sizes list none. */
const listLimits = { small: 0, header: 0, medium: 3, tall: 5, large: 5, xlarge: 8, full: 8 };
/** Eva keeps each answer for 1 minute, so the widget reads it again each minute. */
const refreshMs = 60 * 1000;

const root = document.querySelector(".widget");
const summaryElement = root.querySelector('[data-role="summary"]');
const bodyElement = root.querySelector('[data-role="body"]');
const statusElement = root.querySelector('[data-role="status"]');
const instanceElement = root.querySelector('[data-role="instance"]');

/**
 * The last answer that the widget could read, and whether the last read failed after it. `saved` is
 * the widget's own state as Eva keeps it, or null when it could not be read: then the widget saves
 * nothing, so it never drops the keys that it does not know.
 */
const state = { result: null, example: false, failedSince: false, saved: null, readySort: sortOrders[0].id };

// --- Reading ---------------------------------------------------------------------------------------

async function readJson(path) {
  const response = await fetch(path, { cache: "no-store" });
  return { status: response.status, value: response.ok ? await response.json() : undefined };
}

/**
 * Eva's answer, read: `{ kind: "snapshot" | "notSetUp" | "unsupported" | "failed" }`. A 404 means
 * that no Eva answers the path: the example answers then, as on GitHub Pages.
 */
async function load() {
  try {
    const answer = await readJson("eva/task-app.json");
    if (answer.status === 404) return loadExample();
    if (answer.value === undefined) return { result: { kind: "failed" }, example: false };
    return { result: readSnapshot(answer.value), example: false };
  } catch {
    return { result: { kind: "failed" }, example: false };
  }
}

/** The sort that the person picked last, from the widget's own state. */
async function loadSort() {
  try {
    const answer = await readJson("eva/state.json");
    const value = answer.value;
    if (typeof value !== "object" || value === null || Array.isArray(value)) return;
    state.saved = value;
    if (sortOrders.some((order) => order.id === value.readySort)) state.readySort = value.readySort;
  } catch {
    // No state to read, as outside Eva: the sort stays the default.
  }
}

/** Keeps the sort in the widget's own state, with each other key as it was. Outside Eva the PUT fails. */
async function saveSort() {
  if (state.saved === null) return;
  const saved = { ...state.saved, readySort: state.readySort };
  try {
    const response = await fetch("eva/state.json", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(saved),
    });
    if (response.ok) state.saved = saved;
  } catch {
    // The sort stays in memory.
  }
}

async function loadExample() {
  try {
    const answer = await readJson("example/task-app.json");
    if (answer.value === undefined) return { result: { kind: "failed" }, example: true };
    return { result: readSnapshot(shiftExample(answer.value, Date.now())), example: true };
  } catch {
    return { result: { kind: "failed" }, example: true };
  }
}

// --- Building blocks -------------------------------------------------------------------------------

/** An element with a class and its children. Text from the data always goes in as text, never as HTML. */
function element(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className !== "") node.className = className;
  node.append(...children.filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

/** A link that opens in a new tab, as the sandbox allows. The address is always an https one. */
function link(className, url, ...children) {
  const node = element("a", className, ...children);
  node.href = url;
  node.target = "_blank";
  node.rel = "noopener noreferrer";
  return node;
}

/** The name of a Thing: a link when it has an https address, plain text otherwise. */
function thingName(thing, className) {
  // A description in place of a name can be long: it shows in two lines at most.
  const classes = thing.untitled ? `${className} untitled` : className;
  return thing.url === null ? element("span", classes, thing.name) : link(classes, thing.url, thing.name);
}

/** The level of importance as a word with a shape, so it never rests on colour alone. */
function level(thing) {
  const words = levelWords(thing.importanceLevel);
  return words === null ? null : element("span", `level level-${thing.importanceLevel}`, words);
}

/** Group, importance and duration, in one line. */
function details(thing) {
  const parts = [
    thing.groupName === null ? null : element("span", "group", thing.groupName),
    level(thing),
    (() => {
      const words = durationWords(thing.durationMinimumMinutes, thing.durationMaximumMinutes);
      return words === null ? null : element("span", "duration", words);
    })(),
  ].filter(Boolean);
  return parts.length === 0 ? null : element("span", "details", ...parts);
}

function blockedLine(thing) {
  if (!thing.blocked) return null;
  return element("span", "blocked", thing.blockReason === null ? "Blocked" : `Blocked: ${thing.blockReason}`);
}

/** A time of day, with the day when it is not today, in the person's own format. */
function whenWords(iso) {
  const date = new Date(iso);
  const sameDay = date.toDateString() === new Date().toDateString();
  const options = sameDay
    ? { hour: "numeric", minute: "2-digit" }
    : { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" };
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

/** When the next Thing becomes available, as a sentence. */
function availableAtWords(iso) {
  const sameDay = new Date(iso).toDateString() === new Date().toDateString();
  return `The next Thing is available ${sameDay ? "at" : "on"} ${whenWords(iso)}.`;
}

/** Why the app picks no Thing now, in plain words. */
function noNextWords(snapshot) {
  if (snapshot.nextThingReason === "noAvailableTime") return "No time left in your session.";
  if (snapshot.nextThingReason === "nothingAvailable") {
    return snapshot.nextAvailableAt === null
      ? "Nothing can be done now."
      : `Nothing can be done now. ${availableAtWords(snapshot.nextAvailableAt)}`;
  }
  return "The app picks nothing now.";
}

// --- The parts of the widget -----------------------------------------------------------------------

function activeCard(snapshot, size) {
  const thing = snapshot.activeThing;
  if (thing === null) {
    const empty = element(
      "section",
      "card active none",
      element("span", "label", "Now"),
      element("span", "thing-name quiet", "Nothing active"),
    );
    empty.dataset.role = "active";
    return empty;
  }
  const card = element(
    "section",
    "card active",
    element("span", "label", sinceWords(snapshot.activeThingSince, Date.now())),
    thingName(thing, "thing-name"),
    size === "header" ? null : details(thing),
    size === "header" ? null : blockedLine(thing),
    ["large", "xlarge", "full"].includes(size) && thing.description !== null
      ? element("p", "description", thing.description)
      : null,
  );
  card.dataset.role = "active";
  return card;
}

function nextCard(snapshot) {
  const thing = snapshot.nextThing;
  const card =
    thing === null
      ? element(
          "section",
          "card next none",
          element("span", "label", "Next"),
          element("p", "reason", noNextWords(snapshot)),
        )
      : element(
          "section",
          "card next",
          element("span", "label", "Next"),
          thingName(thing, "thing-name"),
          details(thing),
        );
  card.dataset.role = "next";
  return card;
}

/** The menu that sorts the ready Things. A change listener, as the sandbox blocks a form submit. */
function sortMenu() {
  const menu = element(
    "select",
    "sort",
    ...sortOrders.map((order) => {
      const option = element("option", "", order.label);
      option.value = order.id;
      return option;
    }),
  );
  menu.value = state.readySort;
  menu.dataset.role = "sort";
  menu.setAttribute("aria-label", "Sort the ready Things");
  menu.addEventListener("change", () => {
    state.readySort = menu.value;
    render();
    root.querySelector('[data-role="sort"]')?.focus();
    void saveSort();
  });
  return menu;
}

function readySection(snapshot, size) {
  const { items, more, total } = readyList(snapshot, listLimits[size], state.readySort);
  if (total === 0) return null;
  const list = element(
    "ul",
    "ready-list",
    ...items.map((thing) => element("li", "ready-thing", thingName(thing, "thing-name"), details(thing))),
  );
  list.dataset.role = "ready";
  const heading = snapshot.activeThing !== null || snapshot.nextThing !== null ? "Also ready" : "Ready";
  const moreLine = more > 0 ? element("p", "more", `and ${String(more)} more`) : null;
  if (moreLine !== null) moreLine.dataset.role = "more";
  return element(
    "section",
    "ready",
    element(
      "div",
      "ready-header",
      element("h2", "section-title", heading, element("span", "count", String(total))),
      sortMenu(),
    ),
    list,
    moreLine,
  );
}

function groupsSection(snapshot) {
  if (snapshot.groups.length === 0) return null;
  return element(
    "section",
    "groups",
    element("h2", "section-title", "Groups"),
    element(
      "ul",
      "group-list",
      ...snapshot.groups.map((group) => {
        const content = [
          element("span", "", group.name),
          group.readyThingCount === null ? null : element("span", "count", String(group.readyThingCount)),
        ];
        return element(
          "li",
          "",
          group.url === null ? element("span", "group-chip", ...content) : link("group-chip", group.url, ...content),
        );
      }),
    ),
  );
}

/** A state with no Thing to show: what it means, and what the person can do. */
function statePanel(tone, title, text) {
  const panel = element("div", `state ${tone}`, element("strong", "", title), element("p", "", text));
  panel.dataset.role = "state";
  return panel;
}

const panels = {
  notSetUp: () =>
    statePanel(
      "info",
      "No task app yet",
      "Set the task app command of your Eva so that it prints the Things snapshot. The widget's README says how.",
    ),
  failed: () =>
    statePanel(
      "bad",
      "Things is not available now",
      "Eva could not read your task app. The widget tries again in a minute.",
    ),
  unsupported: () =>
    statePanel(
      "warn",
      "This data does not fit",
      "The task app command prints data that this widget cannot read. It reads the Things snapshot, version 1.",
    ),
};

function emptyPanel(snapshot) {
  const why =
    snapshot.nextThingReason === "nothingAvailable" && snapshot.nextAvailableAt !== null
      ? availableAtWords(snapshot.nextAvailableAt)
      : "No Thing is ready. New ones show here when they are.";
  return statePanel("info", "Nothing to do now", why);
}

function render() {
  const size = root.dataset.size;
  const { result } = state;
  const nowMs = Date.now();
  if (result.kind !== "snapshot") {
    summaryElement.textContent = "";
    bodyElement.replaceChildren(panels[result.kind]());
    statusElement.textContent = state.example ? "Example data" : "";
    statusElement.className = "status";
    instanceElement.hidden = true;
    return;
  }

  const { snapshot } = result;
  summaryElement.textContent = availableWords(snapshot.availableMinutes) ?? "";

  if (isEmpty(snapshot)) {
    bodyElement.replaceChildren(emptyPanel(snapshot));
  } else if (size === "small" || size === "header") {
    // One focus: the active Thing, or else what comes next.
    bodyElement.replaceChildren(snapshot.activeThing !== null ? activeCard(snapshot, size) : nextCard(snapshot));
  } else {
    // A part with nothing to show is null: leave it out, so no "null" text shows.
    const parts = [
      element(
        "div",
        "now",
        activeCard(snapshot, size),
        nextIsActive(snapshot) ||
          (snapshot.activeThing !== null && snapshot.nextThing === null && snapshot.nextThingReason === null)
          ? null
          : nextCard(snapshot),
      ),
      readySection(snapshot, size),
      ["xlarge", "full"].includes(size) ? groupsSection(snapshot) : null,
    ];
    bodyElement.replaceChildren(...parts.filter((part) => part !== null));
  }

  const stale = isStale(snapshot.generatedAt, nowMs);
  const updated = snapshot.generatedAt === null ? null : `updated ${agoWords(snapshot.generatedAt, nowMs)}`;
  const parts = [
    state.example ? "Example data" : null,
    state.failedSince ? "Not updated: Things is not available now" : null,
    updated,
  ].filter(Boolean);
  const words = parts.join(" · ");
  statusElement.textContent = words === "" ? "" : words[0].toUpperCase() + words.slice(1);
  statusElement.className = stale || state.failedSince ? "status stale" : "status";
  instanceElement.hidden = snapshot.instanceUrl === null;
  if (snapshot.instanceUrl !== null) instanceElement.href = snapshot.instanceUrl;
}

async function refresh() {
  const loaded = await load();
  if (loaded.result.kind === "failed" && state.result?.kind === "snapshot") {
    // Keep the last snapshot on the screen, marked as not updated.
    state.failedSince = true;
  } else {
    state.result = loaded.result;
    state.example = loaded.example;
    state.failedSince = false;
  }
  render();
}

async function start() {
  const size = new URLSearchParams(window.location.search).get("size");
  // Opened alone in a browser, the widget shows its full-screen view.
  root.dataset.size = sizes.includes(size) ? size : "full";
  await loadSort();
  await refresh();
  setInterval(() => void refresh(), refreshMs);
  // Tests wait for this flag: every part of the widget has its content now.
  root.dataset.ready = "true";
}

void start();
