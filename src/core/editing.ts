import { compareDates } from "./calendar";
import type { CalDate, CalendarDef, MonthDef, Trip, WeatherOverride } from "./types";

// Calendar edits that change the order or the number of items. Other parts of the calendar refer to those items
// (a season, the current date, trips and the weather set by hand have a month number, the first weekday is a day number),
// so these references have to be rewritten after a move or a removal. All functions return a new calendar
// and leave the original unchanged.

/** Where the item at `index` ends up when the element at position `from` moves to position `to`. */
export function indexAfterMove(index: number, from: number, to: number): number {
  if (index === from) return to;
  if (from < to && index > from && index <= to) return index - 1;
  if (from > to && index >= to && index < from) return index + 1;
  return index;
}

function inRange(length: number, ...indexes: number[]): boolean {
  return indexes.every((i) => Number.isInteger(i) && i >= 0 && i < length);
}

export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const copy = [...items];
  if (!inRange(items.length, from, to) || from === to) return copy;
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item as T);
  return copy;
}

// New items have an empty name: the field shows a placeholder and gets the cursor instead.

export function addWeekday(cal: CalendarDef): CalendarDef {
  return { ...cal, weekdays: [...cal.weekdays, { name: "", abbr: "" }] };
}

/** Short name for a day that has none of its own: the first three letters, or a letter and a number for numbered names ("Starday" -> "Sta", "Day 12" -> "D12"). */
export function shortName(name: string): string {
  const letters = Array.from(name.trim());
  const number = /\d+$/.exec(name.trim())?.[0];
  if (number !== undefined && number.length < letters.length) return `${letters[0] ?? ""}${number}`;
  return letters.slice(0, 3).join("");
}

export function moveWeekday(cal: CalendarDef, from: number, to: number): CalendarDef {
  if (!inRange(cal.weekdays.length, from, to)) return cal;
  return {
    ...cal,
    weekdays: moveItem(cal.weekdays, from, to),
    firstWeekday: indexAfterMove(cal.firstWeekday, from, to),
  };
}

/** The last weekday cannot be removed. */
export function removeWeekday(cal: CalendarDef, index: number): CalendarDef {
  if (cal.weekdays.length <= 1 || !inRange(cal.weekdays.length, index)) return cal;
  const weekdays = cal.weekdays.filter((_, i) => i !== index);
  let first = cal.firstWeekday;
  if (first > index) first -= 1;
  else if (first === index) first = Math.min(index, weekdays.length - 1);
  return { ...cal, weekdays, firstWeekday: first };
}

export function addMonth(cal: CalendarDef): CalendarDef {
  return { ...cal, months: [...cal.months, { name: "", length: 30 }] };
}

export function moveMonth(cal: CalendarDef, from: number, to: number): CalendarDef {
  if (!inRange(cal.months.length, from, to)) return cal;
  // References number months from 1, array indexes start at 0.
  const remap = (month: number): number => indexAfterMove(month - 1, from, to) + 1;
  return {
    ...cal,
    months: moveItem(cal.months, from, to),
    seasons: cal.seasons.map((s) => ({ ...s, month: remap(s.month) })),
    current: { ...cal.current, month: remap(cal.current.month) },
    ...changeDates(cal, (date) => ({ ...date, month: remap(date.month) })),
  };
}

/** Rewrites the dates of trips and of the weather set by hand. What has a date for which `change` returns undefined is left out. */
function changeDates(cal: CalendarDef, change: (date: CalDate) => CalDate | undefined): Pick<CalendarDef, "weather"> {
  const changeTrips = (trips: readonly Trip[]): Trip[] =>
    trips
      .flatMap((trip): Trip[] => {
        const start = change(trip.start);
        return start === undefined ? [] : [{ ...trip, start }];
      })
      .sort((a, b) => compareDates(a.start, b.start));
  // The only thing changed in place: a renamed campaign is recognized by its object (src/settings/renames.ts), so a copy will not do.
  for (const campaign of cal.campaigns) if (campaign.trips !== undefined) campaign.trips = changeTrips(campaign.trips);
  if (cal.weather === undefined) return {};
  const overrides = cal.weather.overrides.flatMap((override): WeatherOverride[] => {
    const date = change(override.date);
    if (date === undefined) return [];
    const { from, ...rest } = override;
    const changedFrom = from === undefined ? undefined : (change(from) ?? date);
    return [{ ...rest, date, ...(changedFrom === undefined ? {} : { from: changedFrom }) }];
  });
  return { weather: { ...cal.weather, overrides, trips: changeTrips(cal.weather.trips) } };
}

/**
 * Removes a month. The last month cannot be removed. Seasons and the current date that pointed to the month
 * move to the month that took its place (or to the last one), so that they do not disappear.
 */
export function removeMonth(cal: CalendarDef, index: number): CalendarDef {
  if (cal.months.length <= 1 || !inRange(cal.months.length, index)) return cal;
  const months = cal.months.filter((_, i) => i !== index);
  // A month that exists only in some years is not a good place to move to.
  const isRegular = (month: MonthDef): boolean => month.appears === undefined;
  const after = months.findIndex((month, i) => i >= index && isRegular(month));
  const target = Math.max(0, after === -1 ? months.findLastIndex(isRegular) : after);

  const remap = (month: number, day: number): { month: number; day: number } => {
    if (month - 1 === index) {
      return { month: target + 1, day: Math.min(day, months[target]?.length ?? 1) };
    }
    return { month: month - 1 > index ? month - 1 : month, day };
  };

  return {
    ...cal,
    months,
    seasons: cal.seasons.map((s) => ({ ...s, ...remap(s.month, s.day) })),
    current: { ...cal.current, ...remap(cal.current.month, cal.current.day) },
    // The weather of a day that no longer exists has nowhere to go, and neither has a trip that starts on it.
    ...changeDates(cal, (date) => (date.month - 1 === index ? undefined : { ...date, ...remap(date.month, date.day) })),
  };
}
