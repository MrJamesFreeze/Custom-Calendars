import type { CalDate, CalendarDef, SeasonDef } from "./types";

/**
 * Roční období v daný den. Období začíná ve svůj den a trvá do začátku dalšího.
 * Dny před prvním začátkem v roce patří poslednímu období z předchozího roku,
 * takže zima, která začíná na konci roku, plynule pokračuje do začátku dalšího
 * (v Calendariu na to bylo potřeba zadat zimu dvakrát).
 */
export function seasonAt(cal: CalendarDef, date: CalDate): SeasonDef | undefined {
  const sorted = [...cal.seasons].sort((a, b) => a.month - b.month || a.day - b.day);
  let current = sorted[sorted.length - 1]; // výchozí je poslední období (kruhová návaznost)
  for (const season of sorted) {
    const started = season.month < date.month || (season.month === date.month && season.day <= date.day);
    if (!started) break;
    current = season;
  }
  return current;
}
