import type { CalendarDef, EraDef } from "./types";

// Conversions between the "astronomical" year (as the core keeps it) and the year as people write it: "44 BC", "CY 996", "2026 AD".

export interface DisplayYear {
  era: EraDef;
  /** Number of the year within the era. */
  number: number;
}

/** Index of the era that the year belongs to. */
export function eraIndexAt(cal: CalendarDef, year: number): number {
  let index = 0;
  cal.eras.forEach((era, i) => {
    if (i > 0 && era.startYear !== undefined && era.startYear <= year) index = i;
  });
  return index;
}

export function displayYear(cal: CalendarDef, year: number): DisplayYear {
  const index = eraIndexAt(cal, year);
  const era = cal.eras[index];
  if (era === undefined) throw new RangeError(`Calendar "${cal.name}" has no eras`);

  const next = cal.eras[index + 1];
  if (era.reverse === true && next?.startYear !== undefined) return { era, number: next.startYear - year };
  if (era.startYear !== undefined) return { era, number: year - era.startYear + 1 };
  return { era, number: year };
}

/** The opposite conversion: year 44 in the era Before Christ -> -43. The era is given by its index. Returns undefined when the era does not exist or the year does not belong to it. */
export function yearFromDisplay(cal: CalendarDef, eraIndex: number, number: number): number | undefined {
  const era = cal.eras[eraIndex];
  if (era === undefined || !Number.isInteger(number)) return undefined;

  const next = cal.eras[eraIndex + 1];
  let year = number;
  if (era.reverse === true && next?.startYear !== undefined) year = next.startYear - number;
  else if (era.startYear !== undefined) year = number + era.startYear - 1;

  return eraIndexAt(cal, year) === eraIndex ? year : undefined;
}

export function formatYear(cal: CalendarDef, year: number): string {
  const { era, number } = displayYear(cal, year);
  // An empty format means just the number of the year.
  return era.format.trim() === "" ? String(number) : era.format.replace("{{year}}", String(number));
}
