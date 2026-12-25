import type { CalendarDef, EraDef } from "./types";

// Převody mezi "astronomickým" rokem (jak ho drží jádro) a rokem tak, jak se píše: "44 BC", "CY 996", "2026 AD".

export interface DisplayYear {
  era: EraDef;
  /** Číslo roku v rámci éry. */
  number: number;
}

/** Index éry, do které rok patří. */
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

/** Opačný převod: rok 44 v éře Before Christ -> -43. Éra se zadává indexem. Vrátí undefined, když éra neexistuje nebo rok do ní nepatří. */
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
  // Prázdný formát znamená jen číslo roku.
  return era.format.trim() === "" ? String(number) : era.format.replace("{{year}}", String(number));
}
