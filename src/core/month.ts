import { compareDates, formatDate, monthGrid } from "./calendar";
import { eventsByDay } from "./events";
import { seasonAt } from "./seasons";
import type { CalDate, CalendarDef, EventEntry, SeasonDef } from "./types";

/** Všechno, co je potřeba k vykreslení jednoho dne v měsíční mřížce. */
export interface DayCell<T> {
  date: CalDate;
  /** Celé datum slovy, např. "Fireseek 19, CY 996". */
  label: string;
  season: SeasonDef | undefined;
  isCurrent: boolean;
  events: T[];
}

/** Řádky = týdny, buňky = dny; null je prázdné políčko před začátkem nebo po konci měsíce. */
export function buildMonth<T extends { entry: EventEntry }>(
  cal: CalendarDef,
  events: readonly T[],
  year: number,
  month: number,
): (DayCell<T> | null)[][] {
  const byDay = eventsByDay(cal, events, year, month);
  return monthGrid(cal, year, month).map((week) =>
    week.map((day) => {
      if (day === null) return null;
      const date = { year, month, day };
      return {
        date,
        label: formatDate(cal, date),
        season: seasonAt(cal, date),
        isCurrent: compareDates(date, cal.current) === 0,
        events: byDay[day - 1] ?? [],
      };
    }),
  );
}

/** Měsíc vzdálený o `delta` měsíců, i přes hranice roku. */
export function shiftMonth(cal: CalendarDef, year: number, month: number, delta: number): { year: number; month: number } {
  const perYear = cal.months.length;
  const index = year * perYear + (month - 1) + delta;
  const shiftedYear = Math.floor(index / perYear);
  return { year: shiftedYear, month: index - shiftedYear * perYear + 1 };
}
