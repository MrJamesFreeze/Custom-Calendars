import { mod, toOrdinal } from "./calendar";
import { evenPhaseDays } from "./phase-days";
import type { CalDate, CalendarDef, MoonDef } from "./types";

export type PhaseName =
  | "new"
  | "waxing crescent"
  | "first quarter"
  | "waxing gibbous"
  | "full"
  | "waning gibbous"
  | "last quarter"
  | "waning crescent";

/** Hlavní fáze nastávají v přesný okamžik cyklu, mezi nimi jsou fáze přechodné. */
const MAIN_PHASES: readonly PhaseName[] = ["new", "first quarter", "full", "last quarter"];
const BETWEEN_PHASES: readonly PhaseName[] = ["waxing crescent", "waxing gibbous", "waning gibbous", "waning crescent"];

export interface MoonPhase {
  moon: string;
  /** Kolikátý den cyklu to je (0 = nov). */
  cycleDay: number;
  /** Poloha v cyklu, 0 až <1. 0 = nov, 0.5 = úplněk. */
  fraction: number;
  /** Osvětlená část kotouče, 0 (nov) až 1 (úplněk). */
  illumination: number;
  waxing: boolean;
  name: PhaseName;
}

/**
 * Fáze měsíce v daný den. Vzorec: (pořadí dne - offset) mod cyklus, kde 0 je nov.
 * Pořadí dne je počet dní od 1. 1. roku 1 (viz toOrdinal), takže fáze plynule navazují i mezi roky.
 */
export function moonPhase(cal: CalendarDef, moon: MoonDef, date: CalDate): MoonPhase {
  const cycleDay = mod(toOrdinal(cal, date) - moon.offset, moon.cycle);
  const { fraction, name } = phaseAt(moon, cycleDay);
  const illumination = (1 - Math.cos(2 * Math.PI * fraction)) / 2;
  return { moon: moon.name, cycleDay, fraction, illumination, waxing: fraction > 0 && fraction < 0.5, name };
}

/**
 * Najde čtvrtinu cyklu, do které den patří, a polohu v ní. Čtvrtiny nemusí být stejně dlouhé: kratší měsíc projde
 * rychleji, delší pomaleji, takže se podoba měsíce mění plynule a hlavní fáze vyjdou přesně na zadané dny.
 *
 * Hlavní fáze (nov, čtvrti, úplněk) trvá jeden den, u měsíců s dlouhým cyklem úměrně déle
 * (28denní cyklus: 1 den, 91denní: 3 dny). Zbytek času patří srpku nebo dorůstajícímu/couvajícímu měsíci.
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
 * Obrys osvětlené části měsíce jako cesta pro SVG, střed kotouče je v bodě 0,0.
 * Skládá se ze dvou oblouků: okraj kotouče na osvětlené straně a rozhraní světla a stínu (polovina elipsy).
 * Dorůstající měsíc svítí vpravo, couvající vlevo, jako při pohledu ze severní polokoule.
 */
export function moonLitPath(fraction: number, radius: number): string {
  const r = radius;
  const waxing = fraction < 0.5;
  const terminator = Math.round(Math.abs(Math.cos(2 * Math.PI * fraction)) * r * 1000) / 1000;
  const crescent = fraction < 0.25 || fraction > 0.75;
  const edgeSweep = waxing ? 1 : 0;
  // U srpku se rozhraní vyklenuje na osvětlenou stranu, jinak na opačnou.
  const terminatorSweep = crescent ? 1 - edgeSweep : edgeSweep;
  return `M 0 ${-r} A ${r} ${r} 0 0 ${edgeSweep} 0 ${r} A ${terminator} ${r} 0 0 ${terminatorSweep} 0 ${-r} Z`;
}

export function moonPhases(cal: CalendarDef, date: CalDate): MoonPhase[] {
  return cal.moons.map((moon) => moonPhase(cal, moon, date));
}
