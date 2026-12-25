import type { CalendarDef } from "../core/types";

/** Prázdný kalendář: jen to, bez čeho kalendář nemůže být, a od všeho jeden kus. Zbytek si přidá uživatel. */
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
    current: { year: 1, month: 1, day: 1 },
  };
}
