import type { MoonDef, PhaseDays } from "./types";

/** Dny hlavních fází u měsíce, který má všechny čtvrtiny cyklu stejně dlouhé. */
export function evenPhaseDays(cycle: number): PhaseDays {
  return { firstQuarter: cycle / 4, full: cycle / 2, lastQuarter: (cycle * 3) / 4 };
}

/** Jdou fáze po sobě a vejdou se do cyklu? */
export function phaseDaysFit({ phaseDays, cycle }: MoonDef): boolean {
  if (phaseDays === undefined) return true;
  const { firstQuarter, full, lastQuarter } = phaseDays;
  return 0 < firstQuarter && firstQuarter < full && full < lastQuarter && lastQuarter < cycle;
}
