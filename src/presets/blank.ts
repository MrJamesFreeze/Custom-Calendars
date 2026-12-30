import type { CalendarDef } from "../core/types";

/** A blank calendar: only what a calendar cannot do without, and one of each. The user adds the rest. */
export function blankCalendar(name: string): CalendarDef {
  return {
    name,
    weekdays: [{ name: "Day", abbr: "" }],
    weekRestartsEachMonth: false,
    firstWeekday: 0,
    months: [{ name: "Month", length: 30 }],
    eras: [{ name: "Era", format: "Year {{year}}" }],
    seasons: [],
    moons: [],
    categories: [],
    campaigns: [],
    current: { year: 1, month: 1, day: 1 },
  };
}
