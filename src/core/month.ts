import {
  addDays,
  compareDates,
  formatDate,
  fromWeekOrdinal,
  isOutsideWeek,
  monthGrid,
  monthLength,
  weekOrdinal,
  weekdayIndex,
} from "./calendar";
import { eventsByDay } from "./events";
import { isSession } from "./groups";
import { seasonAt } from "./seasons";
import type { CalDate, CalendarDef, EventEntry, SeasonDef } from "./types";

/** Everything needed to draw one day in the month grid. */
export interface DayCell<T> {
  date: CalDate;
  /** The whole date in words, e.g. "Fireseek 19, CY 996". */
  label: string;
  season: SeasonDef | undefined;
  isCurrent: boolean;
  /** Without sessions, which are shown apart. */
  events: T[];
  sessions: T[];
}

function dayCell<T extends { entry: EventEntry }>(cal: CalendarDef, date: CalDate, events: T[]): DayCell<T> {
  return {
    date,
    label: formatDate(cal, date),
    season: seasonAt(cal, date),
    isCurrent: compareDates(date, cal.current) === 0,
    events: events.filter(({ entry }) => !isSession(entry)),
    sessions: events.filter(({ entry }) => isSession(entry)),
  };
}

/** Rows = weeks, cells = days; null is an empty cell before the start or after the end of the month. */
export function buildMonth<T extends { entry: EventEntry }>(
  cal: CalendarDef,
  events: readonly T[],
  year: number,
  month: number,
): (DayCell<T> | null)[][] {
  const byDay = eventsByDay(cal, events, year, month);
  return monthGrid(cal, year, month).map((week) =>
    week.map((day) => (day === null ? null : dayCell(cal, { year, month, day }, byDay[day - 1] ?? []))),
  );
}

/** The month `delta` months away, across years too. When it does not exist that year, the next one in the same direction. */
export function shiftMonth(cal: CalendarDef, year: number, month: number, delta: number): { year: number; month: number } {
  const perYear = cal.months.length;
  for (let index = year * perYear + (month - 1) + delta; ; index += delta < 0 ? -1 : 1) {
    const shiftedYear = Math.floor(index / perYear);
    const shifted = { year: shiftedYear, month: index - shiftedYear * perYear + 1 };
    if (monthLength(cal, shifted.year, shifted.month) > 0) return shifted;
  }
}

// ---------- Weeks ----------

/**
 * The days of the week that contains `date`, one for every weekday. When weeks restart every month, a week never
 * leaves its month, and null stands for the weekdays that the month does not have there. Days outside the week are
 * a row of their own: the week ends before them and its other days come after them, so no day is left out.
 */
function weekOf(cal: CalendarDef, date: CalDate): (CalDate | null)[] {
  const columns = cal.weekdays.length;
  const position = weekdayIndex(cal, date) ?? (date.day - 1) % columns;
  if (cal.weekRestartsEachMonth || isOutsideWeek(cal, date)) {
    const length = monthLength(cal, date.year, date.month);
    return cal.weekdays.map((_, i) => {
      const day = date.day + i - position;
      return day >= 1 && day <= length ? { ...date, day } : null;
    });
  }
  const week: (CalDate | null)[] = Array.from({ length: columns }, () => null);
  week[position] = date;
  for (const step of [-1, 1]) {
    for (let i = position + step; i >= 0 && i < columns; i += step) {
      const day = addDays(cal, date, i - position);
      if (isOutsideWeek(cal, day)) break;
      week[i] = day;
    }
  }
  return week;
}

/** The first and the last day of the week that contains `date`. */
export function weekRange(cal: CalendarDef, date: CalDate): { first: CalDate; last: CalDate } {
  const days = weekOf(cal, date).filter((d) => d !== null);
  return { first: days[0] ?? date, last: days.at(-1) ?? date };
}

/** A day in the next (`delta` = 1) or the previous (-1) week. */
export function shiftWeek(cal: CalendarDef, date: CalDate, delta: 1 | -1): CalDate {
  const { first, last } = weekRange(cal, date);
  return delta === 1 ? addDays(cal, last, 1) : addDays(cal, first, -1);
}

/** The same weekday in the next or the previous week. From a day outside the week, the nearest day in that direction that is in one. */
export function sameWeekday(cal: CalendarDef, date: CalDate, delta: 1 | -1): CalDate {
  if (isOutsideWeek(cal, date)) return shiftWeek(cal, date, delta);
  return fromWeekOrdinal(cal, weekOrdinal(cal, date) + delta * cal.weekdays.length);
}

/** The week that contains `date`, as one row of the month grid. It may include days of several months. */
export function buildWeek<T extends { entry: EventEntry }>(
  cal: CalendarDef,
  events: readonly T[],
  date: CalDate,
): (DayCell<T> | null)[] {
  const months = new Map<string, T[][]>();
  const eventsOn = ({ year, month, day }: CalDate): T[] => {
    const key = `${year}/${month}`;
    const byDay = months.get(key) ?? eventsByDay(cal, events, year, month);
    months.set(key, byDay);
    return byDay[day - 1] ?? [];
  };
  return weekOf(cal, date).map((d) => (d === null ? null : dayCell(cal, d, eventsOn(d))));
}
