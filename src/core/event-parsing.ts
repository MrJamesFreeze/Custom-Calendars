import type { CalDate, EventEntry, Repeat, RepeatUnit } from "./types";

// Převod property `event` z poznámky na záznamy událostí.
// Obsah poznámky může být ručně psaný, takže se nic nepředpokládá: co nejde přečíst, skončí v seznamu problémů
// a ostatní záznamy ve stejné poznámce fungují dál.

export interface ParsedEvent {
  /** Kolikátý je záznam v poznámce (od 0). Podle toho se pozná, který upravit. */
  index: number;
  entry: EventEntry;
}

export interface ParsedEvents {
  entries: ParsedEvent[];
  problems: string[];
}

const UNITS: readonly RepeatUnit[] = ["day", "week", "month", "year"];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Celé číslo; bere i text "996", protože uvozovky se v YAML snadno přidají omylem. */
function toInteger(v: unknown): number | undefined {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) ? n : undefined;
}

function toText(v: unknown): string | undefined {
  if (typeof v === "number") return String(v);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

function parseDate(v: unknown): CalDate | undefined {
  if (!isRecord(v)) return undefined;
  const year = toInteger(v.year);
  const month = toInteger(v.month);
  const day = toInteger(v.day);
  return year === undefined || month === undefined || day === undefined ? undefined : { year, month, day };
}

/** Vrátí opakování, nebo text problému. */
function parseRepeat(v: unknown): Repeat | string {
  if (!isRecord(v)) return "The repeat setting needs an interval and a unit.";
  const every = v.every === undefined ? 1 : toInteger(v.every);
  if (every === undefined || every < 1) return "The repeat interval must be a whole number of at least 1.";
  // "days" i "day" znamenají totéž.
  const unit = UNITS.find((u) => u === toText(v.unit)?.toLowerCase().replace(/s$/, ""));
  if (unit === undefined) return "The repeat unit must be day, week, month or year.";
  if (v.until === undefined || v.until === null) return { every, unit };
  const until = parseDate(v.until);
  return until === undefined ? "The repeat end date needs a year, month and day." : { every, unit, until };
}

/** Vrátí záznam, nebo text problému. */
export function parseEntry(v: unknown): EventEntry | string {
  if (!isRecord(v)) return "An event must be an object with a date.";
  const date = parseDate(v.date);
  if (date === undefined) return "The event date needs a year, month and day.";
  const entry: EventEntry = { date };

  if (v.end !== undefined && v.end !== null) {
    const end = parseDate(v.end);
    if (end === undefined) return "The end date needs a year, month and day.";
    entry.end = end;
  }
  if (v.repeat !== undefined && v.repeat !== null) {
    const repeat = parseRepeat(v.repeat);
    if (typeof repeat === "string") return repeat;
    entry.repeat = repeat;
  }
  for (const key of ["calendar", "name", "category"] as const) {
    const text = toText(v[key]);
    if (text !== undefined) entry[key] = text;
  }
  return entry;
}

/** Přečte property `event`. Obvykle je to seznam, ale jeden samostatný objekt funguje také. */
export function parseEvents(raw: unknown): ParsedEvents {
  const result: ParsedEvents = { entries: [], problems: [] };
  rawEvents(raw).forEach((item, index) => {
    const parsed = parseEntry(item);
    if (typeof parsed === "string") result.problems.push(parsed);
    else result.entries.push({ index, entry: parsed });
  });
  return result;
}

/** Obsah property jako seznam, ať je v poznámce napsaný jakkoli. */
export function rawEvents(raw: unknown): unknown[] {
  if (raw === undefined || raw === null || raw === "") return [];
  return Array.isArray(raw) ? raw : [raw];
}
