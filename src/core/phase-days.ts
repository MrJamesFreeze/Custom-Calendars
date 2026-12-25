import type { MoonDef, PhaseDays } from "./types";

/** Days of the main phases of a moon whose quarters are all equally long. */
export function evenPhaseDays(cycle: number): PhaseDays {
  return { firstQuarter: cycle / 4, full: cycle / 2, lastQuarter: (cycle * 3) / 4 };
}

/** Do the phases follow one another and fit into the cycle? */
export function phaseDaysFit({ phaseDays, cycle }: MoonDef): boolean {
  if (phaseDays === undefined) return true;
  const { firstQuarter, full, lastQuarter } = phaseDays;
  return 0 < firstQuarter && firstQuarter < full && full < lastQuarter && lastQuarter < cycle;
}
