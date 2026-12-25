import type { CalendarDef } from "./types";

// Úpravy kalendáře, které mění pořadí nebo počet položek. Odkazují na ně jiné části kalendáře
// (ročnímu období patří číslo měsíce, "dnešní" datum má číslo měsíce, první den týdne je číslo dne),
// takže po přesunu nebo smazání je potřeba tyto odkazy přepsat. Všechny funkce vracejí nový kalendář
// a původní nechávají beze změny.

/** Kam se dostane položka s indexem `index`, když se prvek z pozice `from` přesune na pozici `to`. */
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

// Nové položky mají prázdný název: v políčku je místo něj nápověda a kurzor.

export function addWeekday(cal: CalendarDef): CalendarDef {
  return { ...cal, weekdays: [...cal.weekdays, { name: "", abbr: "" }] };
}

/** Zkratka dne, který žádnou vlastní nemá: první tři písmena, u číslovaných názvů písmeno a číslo ("Starday" -> "Sta", "Day 12" -> "D12"). */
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

/** Poslední den týdne se smazat nedá. */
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
  // Měsíce v odkazech se číslují od 1, indexy v poli od 0.
  const remap = (month: number): number => indexAfterMove(month - 1, from, to) + 1;
  return {
    ...cal,
    months: moveItem(cal.months, from, to),
    seasons: cal.seasons.map((s) => ({ ...s, month: remap(s.month) })),
    current: { ...cal.current, month: remap(cal.current.month) },
  };
}

/**
 * Smaže měsíc. Poslední měsíc se smazat nedá. Roční období a "dnešní" datum, která v měsíci začínala,
 * se přesunou na měsíc, který na jeho místo nastoupil (nebo na poslední), aby nezmizela.
 */
export function removeMonth(cal: CalendarDef, index: number): CalendarDef {
  if (cal.months.length <= 1 || !inRange(cal.months.length, index)) return cal;
  const months = cal.months.filter((_, i) => i !== index);
  const lengthOf = (month: number): number => months[month - 1]?.length ?? 1;

  const remap = (month: number, day: number): { month: number; day: number } => {
    if (month - 1 === index) {
      const target = Math.min(month, months.length);
      return { month: target, day: Math.min(day, lengthOf(target)) };
    }
    return { month: month - 1 > index ? month - 1 : month, day };
  };

  return {
    ...cal,
    months,
    seasons: cal.seasons.map((s) => ({ ...s, ...remap(s.month, s.day) })),
    current: { ...cal.current, ...remap(cal.current.month, cal.current.day) },
  };
}
