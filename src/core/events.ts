import {
  dateProblem,
  fromOrdinal,
  fromWeekOrdinal,
  hasDaysOutsideWeek,
  isOutsideWeek,
  mod,
  monthLength,
  monthStartOrdinal,
  toOrdinal,
  weekOrdinal,
} from "./calendar";
import type { CalDate, CalendarDef, EventEntry, Repeat } from "./types";

/** What is wrong with an event entry, and in which part of it. */
export interface EventProblem {
  field: "date" | "end" | "repeats" | "interval" | "until";
  message: string;
}

/** Problems of an event entry (empty = all good). The form shows them next to its fields. */
export function findEventProblems(cal: CalendarDef, entry: EventEntry): EventProblem[] {
  const problems: EventProblem[] = [];
  const add = (field: EventProblem["field"], message: string): void => void problems.push({ field, message });
  const checkDate = (field: EventProblem["field"], date: CalDate): void => {
    const problem = dateProblem(cal, date);
    if (problem !== undefined) add(field, problem.message);
  };

  checkDate("date", entry.date);
  const { end, repeat } = entry;
  if (end !== undefined) {
    checkDate("end", end);
    if (problems.length === 0 && toOrdinal(cal, end) < toOrdinal(cal, entry.date)) add("end", "The event cannot end before it starts.");
  }
  if (repeat === undefined) return problems;

  if (!Number.isInteger(repeat.every) || repeat.every < 1) add("interval", "The repeat interval must be at least 1.");
  if (repeat.until !== undefined) checkDate("until", repeat.until);
  if (problems.length > 0) return problems;
  if (repeat.unit === "week" && isOutsideWeek(cal, entry.date)) {
    add("repeats", "A day outside the week cannot repeat by weeks.");
  } else if (repeat.unit === "day" || repeat.unit === "week") {
    const span = end === undefined ? 0 : toOrdinal(cal, end) - toOrdinal(cal, entry.date);
    if (span >= stepInDays(cal, repeat)) add("interval", "The event must be shorter than the repeat interval.");
  }
  return problems;
}

/** The same problems as sentences, for places where they are not next to a field. */
export function eventProblems(cal: CalendarDef, entry: EventEntry): string[] {
  const names: Partial<Record<EventProblem["field"], string>> = { end: "Last day", until: "Repeats until" };
  return findEventProblems(cal, entry).map(({ field, message }) => {
    const name = names[field];
    return name === undefined ? message : `${name}: ${message}`;
  });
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
  if (length === 0) return days;
  const first = monthStartOrdinal(cal, year, month);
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
    const { day, exists } = occurrenceStart(cal, entry, start, n);
    if (day > until) return occurrences;
    if (exists && day + span >= first) occurrences.push({ start: day, end: day + span });
  }
}

/** Do weeks leave out some days, so that the same weekday is not always the same number of days away? */
const skipsDays = (cal: CalendarDef, repeat: Repeat): boolean => repeat.unit === "week" && hasDaysOutsideWeek(cal);

/** A week = as many days as a week has in this calendar. */
const stepInDays = (cal: CalendarDef, repeat: Repeat): number => repeat.every * (repeat.unit === "week" ? cal.weekdays.length : 1);

/**
 * Ordinal of the start of occurrence number n (0 = the event itself). One that does not take place, because the year does
 * not have its day, still says where it would be, so that the caller knows when to stop.
 */
function occurrenceStart(
  cal: CalendarDef,
  { date, repeat }: EventEntry,
  start: number,
  n: number,
): { day: number; exists: boolean } {
  if (repeat === undefined) return { day: start, exists: true };
  if (skipsDays(cal, repeat)) {
    const day = fromWeekOrdinal(cal, weekOrdinal(cal, date) + n * stepInDays(cal, repeat));
    return { day: toOrdinal(cal, day), exists: true };
  }
  if (repeat.unit === "day" || repeat.unit === "week") return { day: start + n * stepInDays(cal, repeat), exists: true };

  const perYear = cal.months.length;
  const total = date.month - 1 + (repeat.unit === "month" ? n * repeat.every : 0);
  const year = date.year + (repeat.unit === "month" ? Math.floor(total / perYear) : n * repeat.every);
  const month = mod(total, perYear) + 1;
  const length = monthLength(cal, year, month);
  // By months, a day that the month does not have (February 31) becomes its last day. By years, only when the user wants it.
  const mayMove = repeat.unit === "month" || repeat.missing === "lastDay";
  return {
    day: monthStartOrdinal(cal, year, month) + Math.min(date.day, length) - 1,
    exists: date.day <= length || (mayMove && length > 0),
  };
}

/** Number of the first occurrence that may start on `day` or later. It may be one too low, never too high. */
function firstOccurrence(cal: CalendarDef, { date, repeat }: EventEntry, start: number, day: number): number {
  if (repeat === undefined || day <= start) return 0;
  if (!skipsDays(cal, repeat) && (repeat.unit === "day" || repeat.unit === "week")) {
    return Math.ceil((day - start) / stepInDays(cal, repeat));
  }
  const target = fromOrdinal(cal, day);
  if (skipsDays(cal, repeat)) return Math.ceil((weekOrdinal(cal, target) - weekOrdinal(cal, date)) / stepInDays(cal, repeat));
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
