import type { CalDate, EventEntry, Repeat, RepeatUnit } from "./types";

// Converts the `event` property of a note to event entries.
// The note may be written by hand, so nothing is taken for granted: what cannot be read ends up in the list of problems
// and the other entries in the same note keep working.

export interface ParsedEvent {
  /** Position of the entry in the note (from 0). Tells which entry to edit. */
  index: number;
  entry: EventEntry;
}

export interface ParsedEvents {
  entries: ParsedEvent[];
  problems: string[];
}

const UNITS: readonly RepeatUnit[] = ["day", "week", "month", "year"];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A whole number; accepts the text "996" too, because quotes are easy to add in YAML by mistake. */
function toInteger(v: unknown): number | undefined {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) ? n : undefined;
}

function toText(v: unknown): string | undefined {
  if (typeof v === "number") return String(v);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

function parseDate(v: unknown): CalDate | undefined {
  if (!isRecord(v)) return undefined;
  const year = toInteger(v.year);
  const month = toInteger(v.month);
  const day = toInteger(v.day);
  return year === undefined || month === undefined || day === undefined ? undefined : { year, month, day };
}

/** Returns the repetition, or the text of a problem. */
function parseRepeat(v: unknown): Repeat | string {
  if (!isRecord(v)) return "The repeat setting needs an interval and a unit.";
  const every = v.every === undefined ? 1 : toInteger(v.every);
  if (every === undefined || every < 1) return "The repeat interval must be a whole number of at least 1.";
  // "days" and "day" mean the same.
  const unit = UNITS.find((u) => u === toText(v.unit)?.toLowerCase().replace(/s$/, ""));
  if (unit === undefined) return "The repeat unit must be day, week, month or year.";
  const repeat: Repeat = { every, unit };
  if (v.until !== undefined && v.until !== null) {
    const until = parseDate(v.until);
    if (until === undefined) return "The repeat end date needs a year, month and day.";
    repeat.until = until;
  }
  if (v.missing !== undefined && v.missing !== null) {
    if (toText(v.missing)?.toLowerCase() !== "lastday") return "The only choice for a missing day is lastDay.";
    repeat.missing = "lastDay";
  }
  return repeat;
}

/** Someone may copy a heading from the note with the marks before it. */
export const parseHeading = (v: unknown): string | undefined => toText(toText(v)?.replace(/^#+/, ""));

/** Returns the entry, or the text of a problem. */
export function parseEntry(v: unknown): EventEntry | string {
  if (!isRecord(v)) return "An event must be an object with a date.";
  const date = parseDate(v.date);
  if (date === undefined) return "The event date needs a year, month and day.";
  const entry: EventEntry = { date };

  if (v.end !== undefined && v.end !== null) {
    const end = parseDate(v.end);
    if (end === undefined) return "The end date needs a year, month and day.";
    entry.end = end;
  }
  if (v.repeat !== undefined && v.repeat !== null) {
    const repeat = parseRepeat(v.repeat);
    if (typeof repeat === "string") return repeat;
    entry.repeat = repeat;
  }
  for (const key of ["calendar", "name", "category", "campaign"] as const) {
    const text = toText(v[key]);
    if (text !== undefined) entry[key] = text;
  }
  const heading = parseHeading(v.heading);
  if (heading !== undefined) entry.heading = heading;
  return entry;
}

/** Reads the `event` property. It is usually a list, but a single object works too. */
export function parseEvents(raw: unknown): ParsedEvents {
  const result: ParsedEvents = { entries: [], problems: [] };
  rawEvents(raw).forEach((item, index) => {
    const parsed = parseEntry(item);
    if (typeof parsed === "string") result.problems.push(parsed);
    else result.entries.push({ index, entry: parsed });
  });
  return result;
}

/** The content of the property as a list, however it is written in the note. */
export function rawEvents(raw: unknown): unknown[] {
  if (raw === undefined || raw === null || raw === "") return [];
  return Array.isArray(raw) ? raw : [raw];
}
