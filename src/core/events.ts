import { monthLength, mod, toOrdinal, isValidDate } from "./calendar";
import type { CalDate, CalendarDef, EventEntry } from "./types";

/** Seznam problémů se záznamem události (prázdný = v pořádku). Formulář to použije k ověření vstupu. */
export function eventProblems(cal: CalendarDef, entry: EventEntry): string[] {
  const problems: string[] = [];
  if (!isValidDate(cal, entry.date)) problems.push("The event date does not exist in this calendar.");
  if (entry.end !== undefined) {
    if (!isValidDate(cal, entry.end)) problems.push("The end date does not exist in this calendar.");
    else if (isValidDate(cal, entry.date) && toOrdinal(cal, entry.end) < toOrdinal(cal, entry.date)) {
      problems.push("The event cannot end before it starts.");
    }
  }
  const repeat = entry.repeat;
  if (repeat !== undefined) {
    if (!Number.isInteger(repeat.every) || repeat.every < 1) problems.push("The repeat interval must be at least 1.");
    if (repeat.until !== undefined && !isValidDate(cal, repeat.until)) {
      problems.push("The repeat end date does not exist in this calendar.");
    }
    if (problems.length === 0 && (repeat.unit === "day" || repeat.unit === "week")) {
      const span = entry.end === undefined ? 0 : toOrdinal(cal, entry.end) - toOrdinal(cal, entry.date);
      const step = repeat.every * (repeat.unit === "week" ? cal.weekdays.length : 1);
      if (span >= step) problems.push("The event must be shorter than the repeat interval.");
    }
  }
  return problems;
}

/**
 * Začíná nebo probíhá událost v daný den?
 * Počítá se rovnou z pravidla opakování, žádný seznam výskytů se nevytváří,
 * takže "každých 7 dní" nebo "každý rok" jsou stejně levné.
 */
export function eventOccursOn(cal: CalendarDef, entry: EventEntry, date: CalDate): boolean {
  const problems = eventProblems(cal, entry);
  if (problems.length > 0) throw new RangeError(problems.join(" "));
  return occursOn(cal, entry, date);
}

/**
 * Rozdělí události do dnů jednoho měsíce. Výsledek má pro každý den seznam (index 0 = 1. den)
 * a pořadí událostí v něm je stejné jako na vstupu. Všechny události musí být platné (viz eventProblems).
 */
export function eventsByDay<T extends { entry: EventEntry }>(
  cal: CalendarDef,
  events: readonly T[],
  year: number,
  month: number,
): T[][] {
  const length = monthLength(cal, year, month);
  const days: T[][] = Array.from({ length }, () => []);
  const first = toOrdinal(cal, { year, month, day: 1 });
  const last = first + length - 1;

  for (const event of events) {
    const { entry } = event;
    const start = toOrdinal(cal, entry.date);
    if (start > last) continue; // začíná až po tomto měsíci
    if (entry.repeat === undefined) {
      // Bez opakování stačí průnik dvou úseků, není potřeba zkoušet den po dni.
      const end = entry.end === undefined ? start : toOrdinal(cal, entry.end);
      for (let day = Math.max(start, first); day <= Math.min(end, last); day++) days[day - first]?.push(event);
    } else {
      days.forEach((list, i) => {
        if (occursOn(cal, entry, { year, month, day: i + 1 })) list.push(event);
      });
    }
  }
  return days;
}

/** Jako eventOccursOn, ale bez kontroly, že je záznam platný. */
function occursOn(cal: CalendarDef, entry: EventEntry, date: CalDate): boolean {
  const start = toOrdinal(cal, entry.date);
  const span = entry.end === undefined ? 0 : toOrdinal(cal, entry.end) - start;
  const day = toOrdinal(cal, date);

  if (entry.repeat === undefined) return day >= start && day <= start + span;
  if (day < start) return false;

  const occurrence = latestOccurrenceStart(cal, entry, date, day, start);
  if (occurrence === undefined) return false;
  if (entry.repeat.until !== undefined && occurrence > toOrdinal(cal, entry.repeat.until)) return false;
  return day <= occurrence + span;
}

/** Ordinal začátku posledního výskytu, který nastal nejpozději v den `day`. */
function latestOccurrenceStart(
  cal: CalendarDef,
  entry: EventEntry,
  date: CalDate,
  day: number,
  start: number,
): number | undefined {
  const repeat = entry.repeat;
  if (repeat === undefined) return undefined;

  switch (repeat.unit) {
    case "day":
    case "week": {
      // Týden = tolik dní, kolik dní má týden v tomto kalendáři.
      const step = repeat.every * (repeat.unit === "week" ? cal.weekdays.length : 1);
      return start + Math.floor((day - start) / step) * step;
    }
    case "month": {
      const perYear = cal.months.length;
      // Výskyt číslo n: n * every měsíců po počátku. Den, který v měsíci neexistuje (31. v únoru), se zkrátí na poslední den.
      const at = (n: number): number => {
        const total = entry.date.month - 1 + n * repeat.every;
        const year = entry.date.year + Math.floor(total / perYear);
        const month = mod(total, perYear) + 1;
        return toOrdinal(cal, { year, month, day: Math.min(entry.date.day, monthLength(cal, year, month)) });
      };
      const elapsed = (date.year - entry.date.year) * perYear + (date.month - entry.date.month);
      const k = Math.floor(elapsed / repeat.every);
      const candidate = at(k);
      if (candidate <= day) return candidate;
      return k > 0 ? at(k - 1) : undefined;
    }
    case "year": {
      const at = (n: number): number => {
        const year = entry.date.year + n * repeat.every;
        const month = entry.date.month;
        return toOrdinal(cal, { year, month, day: Math.min(entry.date.day, monthLength(cal, year, month)) });
      };
      const k = Math.floor((date.year - entry.date.year) / repeat.every);
      const candidate = at(k);
      if (candidate <= day) return candidate;
      return k > 0 ? at(k - 1) : undefined;
    }
  }
}
