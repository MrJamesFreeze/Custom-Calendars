import type { CalendarDef } from "../src/core/types";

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
    current: { year: 1, month: 1, day: 1 },
    ...overrides,
  };
}
