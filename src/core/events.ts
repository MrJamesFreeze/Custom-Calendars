import { fromOrdinal, isValidDate, mod, monthLength, toOrdinal } from "./calendar";
import type { CalDate, CalendarDef, EventEntry, Repeat } from "./types";

/** List of problems with an event entry (empty = all good). The form uses it to validate its input. */
export function eventProblems(cal: CalendarDef, entry: EventEntry): string[] {
  const problems: string[] = [];
  if (!isValidDate(cal, entry.date)) problems.push("The event date does not exist in this calendar.");
  if (entry.end !== undefined) {
    if (!isValidDate(cal, entry.end)) problems.push("The end date does not exist in this calendar.");
    else if (isValidDate(cal, entry.date) && toOrdinal(cal, entry.end) < toOrdinal(cal, entry.date)) {
      problems.push("The event cannot end before it starts.");
    }
  }
  const repeat = entry.repeat;
  if (repeat !== undefined) {
    if (!Number.isInteger(repeat.every) || repeat.every < 1) problems.push("The repeat interval must be at least 1.");
    if (repeat.until !== undefined && !isValidDate(cal, repeat.until)) {
      problems.push("The repeat end date does not exist in this calendar.");
    }
    if (problems.length === 0 && (repeat.unit === "day" || repeat.unit === "week")) {
      const span = entry.end === undefined ? 0 : toOrdinal(cal, entry.end) - toOrdinal(cal, entry.date);
      const step = repeat.every * (repeat.unit === "week" ? cal.weekdays.length : 1);
      if (span >= step) problems.push("The event must be shorter than the repeat interval.");
    }
  }
  return problems;
}

/**
 * Sorts events into the days of one month. The result has a list for every day (index 0 = day 1)
 * with the events in the same order as in the input. All events must be valid (see eventProblems).
 */
export function eventsByDay<T extends { entry: EventEntry }>(
  cal: CalendarDef,
  events: readonly T[],
  year: number,
  month: number,
): T[][] {
  const length = monthLength(cal, year, month);
  const days: T[][] = Array.from({ length }, () => []);
  const first = toOrdinal(cal, { year, month, day: 1 });
  const last = first + length - 1;

  for (const event of events) {
    let next = first; // occurrences of a long event may overlap, but a day has the event only once
    for (const { start, end } of occurrencesBetween(cal, event.entry, first, last)) {
      for (let day = Math.max(start, next); day <= Math.min(end, last); day++) {
        days[day - first]?.push(event);
        next = day + 1;
      }
    }
  }
  return days;
}

/** One occurrence of an event: the ordinals of its first and last day. */
export interface Occurrence {
  start: number;
  end: number;
}

/** The occurrence that takes place on the given day, the latest one if there are more. The entry must be valid (see eventProblems). */
export function occurrenceOn(cal: CalendarDef, entry: EventEntry, date: CalDate): Occurrence | undefined {
  const day = toOrdinal(cal, date);
  return occurrencesBetween(cal, entry, day, day).at(-1);
}

/**
 * All occurrences that touch the days from `first` to `last` (ordinals), from the earliest one. They are computed directly
 * from the rule: the number of the first one comes from a division, so it does not matter how long ago the event began.
 */
function occurrencesBetween(cal: CalendarDef, entry: EventEntry, first: number, last: number): Occurrence[] {
  const start = toOrdinal(cal, entry.date);
  if (start > last) return [];
  const span = entry.end === undefined ? 0 : toOrdinal(cal, entry.end) - start;
  const { repeat } = entry;
  if (repeat === undefined) return start + span >= first ? [{ start, end: start + span }] : [];

  const until = repeat.until === undefined ? last : Math.min(last, toOrdinal(cal, repeat.until));
  const occurrences: Occurrence[] = [];
  for (let n = firstOccurrence(cal, entry, start, first - span); ; n++) {
    const day = occurrenceStart(cal, entry, start, n);
    if (day > until) return occurrences;
    if (day + span >= first) occurrences.push({ start: day, end: day + span });
  }
}

/** A week = as many days as a week has in this calendar. */
const stepInDays = (cal: CalendarDef, repeat: Repeat): number => repeat.every * (repeat.unit === "week" ? cal.weekdays.length : 1);

/** Ordinal of the start of occurrence number n (0 = the event itself). */
function occurrenceStart(cal: CalendarDef, { date, repeat }: EventEntry, start: number, n: number): number {
  if (repeat === undefined) return start;
  if (repeat.unit === "day" || repeat.unit === "week") return start + n * stepInDays(cal, repeat);

  const perYear = cal.months.length;
  const total = date.month - 1 + (repeat.unit === "month" ? n * repeat.every : 0);
  const year = date.year + (repeat.unit === "month" ? Math.floor(total / perYear) : n * repeat.every);
  const month = mod(total, perYear) + 1;
  // A day that the month does not have (February 31) becomes its last day.
  return toOrdinal(cal, { year, month, day: Math.min(date.day, monthLength(cal, year, month)) });
}

/** Number of the first occurrence that may start on `day` or later. It may be one too low, never too high. */
function firstOccurrence(cal: CalendarDef, { date, repeat }: EventEntry, start: number, day: number): number {
  if (repeat === undefined || day <= start) return 0;
  if (repeat.unit === "day" || repeat.unit === "week") return Math.ceil((day - start) / stepInDays(cal, repeat));
  const target = fromOrdinal(cal, day);
  const years = target.year - date.year;
  const elapsed = repeat.unit === "year" ? years : years * cal.months.length + (target.month - date.month);
  return Math.floor(elapsed / repeat.every);
}

/** Which day of an event lasting several days it is, e.g. day 2 of 5. Undefined for an event of a single day. */
export function dayOfEvent(cal: CalendarDef, entry: EventEntry, date: CalDate): { day: number; days: number } | undefined {
  const occurrence = occurrenceOn(cal, entry, date);
  if (occurrence === undefined || occurrence.start === occurrence.end) return undefined;
  return { day: toOrdinal(cal, date) - occurrence.start + 1, days: occurrence.end - occurrence.start + 1 };
}
