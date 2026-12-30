import { monthLength } from "../src/core/calendar";
import { eventProblems, occurrenceOn } from "../src/core/events";
import type { CalDate, CalendarDef, EventEntry } from "../src/core/types";

/** A small test calendar: a 5-day week and months of 31, 28 and 31 days (not divisible by five, which reveals errors in weeks). */
export function makeCalendar(overrides: Partial<CalendarDef> = {}): CalendarDef {
  return {
    name: "Test",
    weekdays: ["One", "Two", "Three", "Four", "Five"].map((name) => ({ name, abbr: name.slice(0, 3) })),
    weekRestartsEachMonth: false,
    firstWeekday: 0,
    months: [
      { name: "A", length: 31 },
      { name: "B", length: 28 },
      { name: "C", length: 31 },
    ],
    eras: [{ name: "Year", format: "{{year}}" }],
    seasons: [],
    moons: [],
    categories: [],
    campaigns: [],
    current: { year: 1, month: 1, day: 1 },
    ...overrides,
  };
}

export const yearLength = (cal: CalendarDef, year: number): number =>
  cal.months.reduce((days, _, i) => days + monthLength(cal, year, i + 1), 0);

/** Does the event take place on the given day? An invalid one is an error in the test. */
export function eventOccursOn(cal: CalendarDef, entry: EventEntry, date: CalDate): boolean {
  const problems = eventProblems(cal, entry);
  if (problems.length > 0) throw new RangeError(problems.join(" "));
  return occurrenceOn(cal, entry, date) !== undefined;
}
