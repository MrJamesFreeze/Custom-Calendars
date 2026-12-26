import type { MoonDef, PhaseDays, PhaseName, PhaseSpan } from "./types";

/** All phases in the order in which a moon goes through them. */
export const PHASE_NAMES: readonly PhaseName[] = [
  "new",
  "waxing crescent",
  "first quarter",
  "waxing gibbous",
  "full",
  "waning gibbous",
  "last quarter",
  "waning crescent",
];

export const totalDays = (phases: readonly PhaseSpan[]): number => phases.reduce((sum, { days }) => sum + days, 0);

/** All eight phases in whole days, as equally long as the cycle allows. A very short cycle does not have all of them. */
export function evenPhases(cycle: number): PhaseSpan[] {
  const start = (index: number): number => Math.round((cycle * index) / PHASE_NAMES.length);
  const phases = PHASE_NAMES.map((name, i) => ({ name, days: start(i + 1) - start(i) })).filter(({ days }) => days > 0);
  return phases.length > 0 ? phases : [{ name: "full", days: 1 }];
}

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
