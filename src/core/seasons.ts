import type { CalDate, CalendarDef, SeasonDef } from "./types";

/**
 * The season on the given day. A season starts on its day and lasts until the next one starts.
 * Days before the first start in the year belong to the last season of the previous year,
 * so a winter that starts at the end of the year continues into the beginning of the next one
 * (Calendarium needed winter to be entered twice for this).
 */
export function seasonAt(cal: CalendarDef, date: CalDate): SeasonDef | undefined {
  const sorted = [...cal.seasons].sort((a, b) => a.month - b.month || a.day - b.day);
  let current = sorted[sorted.length - 1]; // the last season is the default (seasons go around in a circle)
  for (const season of sorted) {
    const started = season.month < date.month || (season.month === date.month && season.day <= date.day);
    if (!started) break;
    current = season;
  }
  return current;
}
