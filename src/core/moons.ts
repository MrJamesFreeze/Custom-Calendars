import { mod, toOrdinal } from "./calendar";
import { PHASE_NAMES, evenPhaseDays } from "./phase-days";
import type { CalDate, CalendarDef, MoonDef, PhaseName, PhaseSpan } from "./types";

/** Main phases happen at an exact moment of the cycle, the phases between them are transitional. */
const MAIN_PHASES: readonly PhaseName[] = ["new", "first quarter", "full", "last quarter"];
const BETWEEN_PHASES: readonly PhaseName[] = ["waxing crescent", "waxing gibbous", "waning gibbous", "waning crescent"];

export interface MoonPhase {
  moon: string;
  /** Which day of the cycle it is (0 = new moon). */
  cycleDay: number;
  /** Position in the cycle, 0 to <1. 0 = new moon, 0.5 = full moon. */
  fraction: number;
  /** Lit part of the disc, 0 (new moon) to 1 (full moon). */
  illumination: number;
  waxing: boolean;
  name: PhaseName;
}

/**
 * Phase of the moon on the given day. Formula: (ordinal of the day - offset) mod cycle, where 0 is the new moon.
 * The ordinal counts days from day 1 of year 1 (see toOrdinal), so phases continue smoothly from year to year.
 */
export function moonPhase(cal: CalendarDef, moon: MoonDef, date: CalDate): MoonPhase {
  return phaseOnDay(moon, mod(toOrdinal(cal, date) - moon.offset, moon.cycle));
}

/** Phase of the moon on a day of its cycle, 0 = the first one. */
export function phaseOnDay(moon: MoonDef, cycleDay: number): MoonPhase {
  const { fraction, name } = moon.phases === undefined ? phaseAt(moon, cycleDay) : phaseInList(moon.phases, cycleDay);
  const illumination = (1 - Math.cos(2 * Math.PI * fraction)) / 2;
  return { moon: moon.name, cycleDay, fraction, illumination, waxing: fraction > 0 && fraction < 0.5, name };
}

/** The phase from a list that the day belongs to. It does not change until the next one begins. */
function phaseInList(phases: readonly PhaseSpan[], cycleDay: number): { fraction: number; name: PhaseName } {
  let rest = cycleDay;
  const phase = phases.find(({ days }) => {
    rest -= days;
    return rest < 0;
  });
  const name = phase?.name ?? "full";
  return { fraction: PHASE_NAMES.indexOf(name) / PHASE_NAMES.length, name };
}

/**
 * Finds the quarter of the cycle that the day belongs to and the position in it. Quarters may differ in length: the moon
 * goes through a shorter one faster and a longer one slower, so its look changes smoothly and the main phases fall exactly on the given days.
 *
 * A main phase (new, quarters, full) lasts one day, and proportionally longer for moons with a long cycle
 * (28-day cycle: 1 day, 91-day cycle: 3 days). The rest of the time is a crescent or a gibbous moon.
 */
function phaseAt(moon: MoonDef, cycleDay: number): { fraction: number; name: PhaseName } {
  const { firstQuarter, full, lastQuarter } = moon.phaseDays ?? evenPhaseDays(moon.cycle);
  const starts = [0, firstQuarter, full, lastQuarter];
  const quarter = Math.max(0, starts.findLastIndex((start) => start <= cycleDay));
  const start = starts[quarter] ?? 0;
  const end = starts[quarter + 1] ?? moon.cycle;

  const fraction = (quarter + (cycleDay - start) / (end - start)) / 4;
  const fromStart = cycleDay - start;
  const toEnd = end - cycleDay;
  const tolerance = Math.max(0.5, moon.cycle / 56);
  if (Math.min(fromStart, toEnd) > tolerance) return { fraction, name: BETWEEN_PHASES[quarter] ?? "new" };
  return { fraction, name: MAIN_PHASES[(fromStart <= toEnd ? quarter : quarter + 1) % 4] ?? "new" };
}

/**
 * Outline of the lit part of the moon as an SVG path, with the center of the disc at 0,0.
 * It consists of two arcs: the edge of the disc on the lit side and the border between light and shadow (half of an ellipse).
 * A waxing moon is lit on the right, a waning one on the left, as seen from the northern hemisphere.
 */
export function moonLitPath(fraction: number, radius: number): string {
  const r = radius;
  const waxing = fraction < 0.5;
  const terminator = Math.round(Math.abs(Math.cos(2 * Math.PI * fraction)) * r * 1000) / 1000;
  const crescent = fraction < 0.25 || fraction > 0.75;
  const edgeSweep = waxing ? 1 : 0;
  // The border of a crescent bulges towards the lit side, otherwise towards the other one.
  const terminatorSweep = crescent ? 1 - edgeSweep : edgeSweep;
  return `M 0 ${-r} A ${r} ${r} 0 0 ${edgeSweep} 0 ${r} A ${terminator} ${r} 0 0 ${terminatorSweep} 0 ${-r} Z`;
}

export function moonPhases(cal: CalendarDef, date: CalDate): MoonPhase[] {
  return cal.moons.map((moon) => moonPhase(cal, moon, date));
}
