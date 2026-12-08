// The pure part of the widget: how it reads the task app snapshot of Things, and how it words what
// it shows. No DOM here, so the unit tests run it in Node. The snapshot shape is in README.md.

/** Data older than this reads as stale: Eva keeps an answer for 1 minute, so it should be fresh. */
export const staleAfterMinutes = 15;

const importanceLevels = ["negligible", "desirable", "mandatory", "critical"];
const nextReasons = ["noAvailableTime", "nothingAvailable"];

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value) {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function count(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

/** An ISO 8601 time that Date can read, or null. */
function time(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;
}

/** An `https` address, or null. Any other value never becomes a link. */
export function safeLink(value) {
  if (typeof value !== "string" || !value.startsWith("https://")) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname !== "" ? value : null;
  } catch {
    return null;
  }
}

/**
 * A Thing with each field that the widget reads, or null when it has neither a name nor a
 * description. Things needs one of the two, so a Thing with only a description takes it as its
 * title (`untitled`), and shows it once.
 */
function readThing(value) {
  if (!isObject(value)) return null;
  const importance = count(value.importance);
  // Things counts a finish date as a deadline only for a Thing done a total number of times: for a
  // repeating one, it is the end of the repetitions.
  const deadline =
    isObject(value.frequency) && value.frequency.repetitionsUnit === "total" ? time(value.finishDate) : null;
  const name = text(value.name);
  const description = text(value.description);
  if (name === null && description === null) return null;
  return {
    id: typeof value.id === "string" || typeof value.id === "number" ? String(value.id) : null,
    name: name ?? description,
    description: name === null ? null : description,
    untitled: name === null,
    groupName: text(value.groupName),
    importance,
    importanceLevel: importanceLevels.includes(value.importanceLevel) ? value.importanceLevel : null,
    durationMinimumMinutes: count(value.durationMinimumMinutes),
    durationMaximumMinutes: count(value.durationMaximumMinutes),
    blocked: value.state === "blocked",
    blockReason: text(value.blockReason),
    deadline,
    lastRejection: time(value.lastRejection),
    url: safeLink(value.url),
  };
}

function readGroup(value) {
  if (!isObject(value)) return null;
  const name = text(value.name);
  if (name === null) return null;
  return { name, url: safeLink(value.url), readyThingCount: count(value.readyThingCount) };
}

/**
 * Reads the answer of eva/task-app.json. `null` means no task app command. Data that is not a
 * snapshot of version 1 does not fit. Each other field can be missing or of another type: it then
 * reads as missing. Unknown fields are ignored.
 */
export function readSnapshot(value) {
  if (value === null) return { kind: "notSetUp" };
  if (!isObject(value) || value.version !== 1) return { kind: "unsupported" };
  const readyThings = (Array.isArray(value.readyThings) ? value.readyThings : []).map(readThing).filter(Boolean);
  const groups = (Array.isArray(value.groups) ? value.groups : []).map(readGroup).filter(Boolean);
  return {
    kind: "snapshot",
    snapshot: {
      generatedAt: time(value.generatedAt),
      instanceUrl: safeLink(value.instanceUrl),
      availableMinutes: count(value.availableMinutes),
      activeThing: readThing(value.activeThing),
      activeThingSince: time(value.activeThingSince),
      nextThing: readThing(value.nextThing),
      nextThingReason: nextReasons.includes(value.nextThingReason) ? value.nextThingReason : null,
      nextAvailableAt: time(value.nextAvailableAt),
      groups,
      readyThingCount: Math.max(count(value.readyThingCount) ?? 0, readyThings.length),
      readyThings,
    },
  };
}

/** True when the snapshot has nothing to show: no active Thing, no next Thing, nothing ready. */
export function isEmpty(snapshot) {
  return snapshot.activeThing === null && snapshot.nextThing === null && snapshot.readyThingCount === 0;
}

/** True when the next Thing is the active one, so the widget shows it once. */
export function nextIsActive(snapshot) {
  const { activeThing, nextThing } = snapshot;
  if (activeThing === null || nextThing === null) return false;
  return activeThing.id !== null ? activeThing.id === nextThing.id : activeThing.name === nextThing.name;
}

/** The ways to sort the ready Things. The first one is the default. */
export const sortOrders = [
  { id: "best", label: "Best first" },
  { id: "importance", label: "Importance" },
  { id: "shortest", label: "Shortest first" },
  { id: "group", label: "Group" },
  { id: "name", label: "Name" },
];

/** The duration that Things expects: the minimum and 67 % of the gap to the maximum. */
function expectedMinutes(thing) {
  const minimum = thing.durationMinimumMinutes ?? thing.durationMaximumMinutes ?? 0;
  const maximum = thing.durationMaximumMinutes ?? minimum;
  return minimum + (maximum - minimum) * 0.67;
}

function compareText(a, b) {
  return (a ?? "").localeCompare(b ?? "", undefined, { sensitivity: "base", numeric: true });
}

/**
 * The order of Things' own pick (`Prioritization.getBest` of the Things app), with unlimited time:
 * the highest importance, then a Thing with a deadline, the nearest one first, then the longest
 * expected duration, then the Thing rejected longest ago, or never.
 */
function compareBest(a, b) {
  const byImportance = (b.importance ?? -1) - (a.importance ?? -1);
  if (byImportance !== 0) return byImportance;
  if (a.deadline !== b.deadline) {
    if (a.deadline === null) return 1;
    if (b.deadline === null) return -1;
    return Date.parse(a.deadline) - Date.parse(b.deadline);
  }
  const byDuration = expectedMinutes(b) - expectedMinutes(a);
  if (byDuration !== 0) return byDuration;
  return (
    (a.lastRejection === null ? 0 : Date.parse(a.lastRejection)) -
    (b.lastRejection === null ? 0 : Date.parse(b.lastRejection))
  );
}

const comparers = {
  best: compareBest,
  importance: (a, b) => (b.importance ?? -1) - (a.importance ?? -1) || compareBest(a, b),
  shortest: (a, b) => expectedMinutes(a) - expectedMinutes(b) || compareBest(a, b),
  group: (a, b) => compareText(a.groupName, b.groupName) || compareText(a.name, b.name),
  name: (a, b) => compareText(a.name, b.name) || compareText(a.groupName, b.groupName),
};

/** A sorted copy of the ready Things. An unknown order reads as the default, best first. */
export function sortReady(things, order) {
  return [...things].sort(comparers[order] ?? compareBest);
}

/**
 * The first `limit` ready Things in `order`, apart from the ones shown above the list, and how many more are
 * ready. `total` counts every ready Thing that the list stands for.
 */
export function readyList(snapshot, limit, order = sortOrders[0].id) {
  const shownAbove = new Set(
    [snapshot.activeThing, snapshot.nextThing]
      .filter((thing) => thing !== null && thing.id !== null)
      .map((thing) => thing.id),
  );
  const rest = sortReady(snapshot.readyThings, order).filter((thing) => thing.id === null || !shownAbove.has(thing.id));
  const total = Math.max(rest.length, snapshot.readyThingCount - (snapshot.readyThings.length - rest.length));
  const items = rest.slice(0, Math.max(0, limit));
  return { items, more: total - items.length, total };
}

/** Minutes as "45 min", "1 h" or "1 h 35 min". */
export function minutesWords(minutes) {
  const whole = Math.round(minutes);
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  if (hours === 0) return `${String(rest)} min`;
  return rest === 0 ? `${String(hours)} h` : `${String(hours)} h ${String(rest)} min`;
}

/** The duration of a Thing, from its minimum and maximum, or null when it has neither. */
export function durationWords(minimum, maximum) {
  if (minimum === null && maximum === null) return null;
  if (minimum === null) return `Up to ${minutesWords(maximum)}`;
  if (maximum === null) return `${minutesWords(minimum)} or more`;
  if (Math.round(minimum) === Math.round(maximum)) return minutesWords(minimum);
  // "15–30 min" reads better than "15 min–30 min" when both are under an hour.
  if (maximum < 60) return `${String(Math.round(minimum))}–${minutesWords(maximum)}`;
  return `${minutesWords(minimum)}–${minutesWords(maximum)}`;
}

/** The time left in the session, or null when the snapshot does not say. */
export function availableWords(minutes) {
  if (minutes === null) return null;
  return Math.round(minutes) <= 0 ? "No time left" : `${minutesWords(minutes)} left`;
}

function minutesSince(iso, nowMs) {
  return Math.floor((nowMs - Date.parse(iso)) / 60000);
}

/** How long ago a time was: "just now", "5 min ago", "3 h ago" or "2 days ago". */
export function agoWords(iso, nowMs) {
  const minutes = minutesSince(iso, nowMs);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${String(minutes)} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${String(hours)} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day ago" : `${String(days)} days ago`;
}

/** How long the active Thing has been active. */
export function sinceWords(iso, nowMs) {
  if (iso === null) return "Active";
  const minutes = minutesSince(iso, nowMs);
  return minutes < 1 ? "Active for less than a minute" : `Active for ${minutesWords(minutes)}`;
}

export function isStale(iso, nowMs) {
  return iso !== null && minutesSince(iso, nowMs) > staleAfterMinutes;
}

/** The importance level in words: Negligible, Desirable, Mandatory or Critical. */
export function levelWords(level) {
  return level === null ? null : level[0].toUpperCase() + level.slice(1);
}

/**
 * The example data moved to the present: each time moves by the same amount, so "active for 20 min"
 * and "updated just now" stay true in the demo on any day.
 */
export function shiftExample(value, nowMs) {
  if (!isObject(value) || time(value.generatedAt) === null) return value;
  const shift = nowMs - Date.parse(value.generatedAt);
  const moved = { ...value };
  for (const key of ["generatedAt", "activeThingSince", "nextAvailableAt"]) {
    if (time(value[key]) !== null) moved[key] = new Date(Date.parse(value[key]) + shift).toISOString();
  }
  return moved;
}
