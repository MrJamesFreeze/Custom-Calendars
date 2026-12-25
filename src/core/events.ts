import { monthLength, mod, toOrdinal, isValidDate } from "./calendar";
import type { CalDate, CalendarDef, EventEntry } from "./types";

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
 * Does the event start or take place on the given day?
 * This is computed directly from the repetition rule, no list of occurrences is created,
 * so "every 7 days" and "every year" are equally cheap.
 */
export function eventOccursOn(cal: CalendarDef, entry: EventEntry, date: CalDate): boolean {
  const problems = eventProblems(cal, entry);
  if (problems.length > 0) throw new RangeError(problems.join(" "));
  return occursOn(cal, entry, date);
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
    const { entry } = event;
    const start = toOrdinal(cal, entry.date);
    if (start > last) continue; // starts after this month
    if (entry.repeat === undefined) {
      // Without repetition the overlap of two ranges is enough, no need to try day by day.
      const end = entry.end === undefined ? start : toOrdinal(cal, entry.end);
      for (let day = Math.max(start, first); day <= Math.min(end, last); day++) days[day - first]?.push(event);
    } else {
      days.forEach((list, i) => {
        if (occursOn(cal, entry, { year, month, day: i + 1 })) list.push(event);
      });
    }
  }
  return days;
}

/** Like eventOccursOn, but without checking that the entry is valid. */
const occursOn = (cal: CalendarDef, entry: EventEntry, date: CalDate): boolean => occurrenceOn(cal, entry, date) !== undefined;

/**
 * The occurrence of an event that takes place on the given day: the ordinals of its first and last day.
 * Undefined when there is none. The entry must be valid (see eventProblems).
 */
export function occurrenceOn(cal: CalendarDef, entry: EventEntry, date: CalDate): { start: number; end: number } | undefined {
  const first = toOrdinal(cal, entry.date);
  const span = entry.end === undefined ? 0 : toOrdinal(cal, entry.end) - first;
  const day = toOrdinal(cal, date);
  if (day < first) return undefined;

  const start = entry.repeat === undefined ? first : latestOccurrenceStart(cal, entry, date, day, first);
  if (start === undefined || day > start + span) return undefined;
  if (entry.repeat?.until !== undefined && start > toOrdinal(cal, entry.repeat.until)) return undefined;
  return { start, end: start + span };
}

/** Which day of an event lasting several days it is, e.g. day 2 of 5. Undefined for an event of a single day. */
export function dayOfEvent(cal: CalendarDef, entry: EventEntry, date: CalDate): { day: number; days: number } | undefined {
  const occurrence = occurrenceOn(cal, entry, date);
  if (occurrence === undefined || occurrence.start === occurrence.end) return undefined;
  return { day: toOrdinal(cal, date) - occurrence.start + 1, days: occurrence.end - occurrence.start + 1 };
}

/** Ordinal of the start of the last occurrence that began no later than on `day`. */
function latestOccurrenceStart(
  cal: CalendarDef,
  entry: EventEntry,
  date: CalDate,
  day: number,
  start: number,
): number | undefined {
  const repeat = entry.repeat;
  if (repeat === undefined) return undefined;

  switch (repeat.unit) {
    case "day":
    case "week": {
      // A week = as many days as a week has in this calendar.
      const step = repeat.every * (repeat.unit === "week" ? cal.weekdays.length : 1);
      return start + Math.floor((day - start) / step) * step;
    }
    case "month": {
      const perYear = cal.months.length;
      // Occurrence number n: n * every months after the start. A day that the month does not have (February 31) becomes its last day.
      const at = (n: number): number => {
        const total = entry.date.month - 1 + n * repeat.every;
        const year = entry.date.year + Math.floor(total / perYear);
        const month = mod(total, perYear) + 1;
        return toOrdinal(cal, { year, month, day: Math.min(entry.date.day, monthLength(cal, year, month)) });
      };
      const elapsed = (date.year - entry.date.year) * perYear + (date.month - entry.date.month);
      const k = Math.floor(elapsed / repeat.every);
      const candidate = at(k);
      if (candidate <= day) return candidate;
      return k > 0 ? at(k - 1) : undefined;
    }
    case "year": {
      const at = (n: number): number => {
        const year = entry.date.year + n * repeat.every;
        const month = entry.date.month;
        return toOrdinal(cal, { year, month, day: Math.min(entry.date.day, monthLength(cal, year, month)) });
      };
      const k = Math.floor((date.year - entry.date.year) / repeat.every);
      const candidate = at(k);
      if (candidate <= day) return candidate;
      return k > 0 ? at(k - 1) : undefined;
    }
  }
}
