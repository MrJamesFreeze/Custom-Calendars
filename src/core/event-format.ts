import { compareDates, formatDate, monthName } from "./calendar";
import { formatYear } from "./years";
import type { CalDate, CalendarDef, EventEntry, Repeat } from "./types";

// Opačný směr než event-parsing.ts: ze záznamu události udělat hodnotu pro YAML a text pro člověka.

const KNOWN_KEYS = ["date", "end", "name", "category", "calendar", "repeat"];

/**
 * Hodnota do property `event`. Klíče mají stálé pořadí a nevyplněné se nezapisují.
 * Když se upravuje existující záznam (`original`), zůstanou v něm klíče, které plugin nezná.
 */
export function eventToYaml(entry: EventEntry, original?: unknown): Record<string, unknown> {
  const date = (d: CalDate): CalDate => ({ year: d.year, month: d.month, day: d.day });
  const result: Record<string, unknown> = { date: date(entry.date) };
  if (entry.end !== undefined) result.end = date(entry.end);
  for (const key of ["name", "category", "calendar"] as const) {
    if (entry[key] !== undefined) result[key] = entry[key];
  }
  if (entry.repeat !== undefined) {
    const { every, unit, until } = entry.repeat;
    result.repeat = until === undefined ? { every, unit } : { every, unit, until: date(until) };
  }
  if (typeof original === "object" && original !== null && !Array.isArray(original)) {
    for (const [key, value] of Object.entries(original)) if (!KNOWN_KEYS.includes(key)) result[key] = value;
  }
  return result;
}

/** Datum nebo rozsah bez zbytečného opakování: "Fireseek 13 – 17, CY 996". */
export function formatRange(cal: CalendarDef, start: CalDate, end?: CalDate): string {
  if (end === undefined || compareDates(start, end) === 0) return formatDate(cal, start);
  const month = (d: CalDate): string => monthName(cal, d.month);
  if (start.year !== end.year) return `${formatDate(cal, start)} – ${formatDate(cal, end)}`;
  const last = start.month === end.month ? String(end.day) : `${month(end)} ${end.day}`;
  return `${month(start)} ${start.day} – ${last}, ${formatYear(cal, start.year)}`;
}

/** "every year", "every 2 weeks until Sunsebb 28, CY 996" */
export function formatRepeat(cal: CalendarDef, repeat: Repeat): string {
  const interval = repeat.every === 1 ? repeat.unit : `${repeat.every} ${repeat.unit}s`;
  return `every ${interval}${repeat.until === undefined ? "" : ` until ${formatDate(cal, repeat.until)}`}`;
}

/** Celá událost na jeden řádek. */
export function formatEvent(cal: CalendarDef, entry: EventEntry): string {
  const range = formatRange(cal, entry.date, entry.end);
  return entry.repeat === undefined ? range : `${range}, ${formatRepeat(cal, entry.repeat)}`;
}

