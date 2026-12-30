import { compareDates, formatDate, monthName } from "./calendar";
import { formatYear } from "./years";
import type { CalDate, CalendarDef, EventEntry, Repeat } from "./types";

// The opposite direction of event-parsing.ts: turns an event entry into a value for YAML and into text for people.

const KNOWN_KEYS = ["date", "end", "name", "heading", "category", "campaign", "calendar", "repeat"];

/**
 * Value for the `event` property. The keys have a fixed order and empty ones are not written.
 * When an existing entry (`original`) is edited, the keys that the plugin does not know stay in it.
 */
export function eventToYaml(entry: EventEntry, original?: unknown): Record<string, unknown> {
  const date = (d: CalDate): CalDate => ({ year: d.year, month: d.month, day: d.day });
  const result: Record<string, unknown> = { date: date(entry.date) };
  if (entry.end !== undefined) result.end = date(entry.end);
  for (const key of ["name", "heading", "category", "campaign", "calendar"] as const) {
    if (entry[key] !== undefined) result[key] = entry[key];
  }
  if (entry.repeat !== undefined) {
    const { every, unit, until, missing } = entry.repeat;
    result.repeat = {
      every,
      unit,
      ...(until === undefined ? {} : { until: date(until) }),
      ...(missing === undefined ? {} : { missing }),
    };
  }
  if (typeof original === "object" && original !== null && !Array.isArray(original)) {
    for (const [key, value] of Object.entries(original)) if (!KNOWN_KEYS.includes(key)) result[key] = value;
  }
  return result;
}

/** A date or a range without needless repetition: "Fireseek 13 – 17, CY 996". */
export function formatRange(cal: CalendarDef, start: CalDate, end?: CalDate): string {
  if (end === undefined || compareDates(start, end) === 0) return formatDate(cal, start);
  if (start.year !== end.year) return `${formatDate(cal, start)} – ${formatDate(cal, end)}`;
  return `${formatDaysOfYear(cal, start, end)}, ${formatYear(cal, start.year)}`;
}

/** A range within one year, without the year: "Fireseek 13 – 17", "Fireseek 26 – Readying 2". */
export function formatDaysOfYear(cal: CalendarDef, start: CalDate, end: CalDate): string {
  const first = `${monthName(cal, start.month)} ${start.day}`;
  if (compareDates(start, end) === 0) return first;
  return `${first} – ${start.month === end.month ? "" : `${monthName(cal, end.month)} `}${end.day}`;
}

/** "every year", "every 2 weeks until Sunsebb 28, CY 996" */
function formatRepeat(cal: CalendarDef, repeat: Repeat): string {
  const interval = repeat.every === 1 ? repeat.unit : `${repeat.every} ${repeat.unit}s`;
  const until = repeat.until === undefined ? "" : ` until ${formatDate(cal, repeat.until)}`;
  return `every ${interval}${until}${repeat.missing === undefined ? "" : ", otherwise on the last day of the month"}`;
}

/** The whole event on one line. */
export function formatEvent(cal: CalendarDef, entry: EventEntry): string {
  const range = formatRange(cal, entry.date, entry.end);
  return entry.repeat === undefined ? range : `${range}, ${formatRepeat(cal, entry.repeat)}`;
}

