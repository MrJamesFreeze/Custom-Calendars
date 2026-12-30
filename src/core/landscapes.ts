import { sameName } from "./names";
import type { CalendarDef, LandscapeDef, SeasonWeather, Trip, WeatherChange, WeatherDef } from "./types";

// Landscapes: a desert, mountains... Each one only says how its weather differs from the weather of the seasons, so it fits
// any calendar, and it follows when the seasons change. Trips (trips.ts) say when the party is where.

/** The weather of the seasons as it is. */
export const NO_CHANGE: WeatherChange = { warmer: 0, rain: 100, wind: 100 };

/** What a calendar starts with. The numbers are a guess, not from any book. */
const USUAL: readonly LandscapeDef[] = [
  { name: "Desert", warmer: 14, rain: 12, wind: 130 },
  { name: "Mountains", warmer: -10, rain: 120, wind: 200 },
  { name: "Coast", warmer: 2, rain: 115, wind: 180 },
  { name: "Forest", warmer: -1, rain: 110, wind: 40 },
  { name: "Swamp", warmer: 2, rain: 140, wind: 60 },
  { name: "Arctic", warmer: -25, rain: 60, wind: 150 },
];

/** A copy, because the user may change them. */
export const usualLandscapes = (): LandscapeDef[] => USUAL.map((landscape) => ({ ...landscape }));

export const newWeather = (seed: number): WeatherDef => ({ enabled: true, seed, overrides: [], landscapes: usualLandscapes(), trips: [] });

export function findLandscape(cal: CalendarDef, name: string | undefined): LandscapeDef | undefined {
  return name === undefined ? undefined : cal.weather?.landscapes.find((landscape) => sameName(landscape.name, name));
}

/** The ones that trips can lead to: with a name, and only the first one of each name. */
export function usableLandscapes(landscapes: readonly LandscapeDef[]): LandscapeDef[] {
  return landscapes.filter((l, i) => l.name.trim() !== "" && landscapes.findIndex((other) => sameName(other.name, l.name)) === i);
}

/** Between two landscapes: 0 = still the first one, 1 = already the second one. */
export function blendChanges(a: WeatherChange, b: WeatherChange, share: number): WeatherChange {
  const mix = (key: keyof WeatherChange): number => a[key] * (1 - share) + b[key] * share;
  return { warmer: mix("warmer"), rain: mix("rain"), wind: mix("wind") };
}

/** Less rain means fewer clouds too, so both change together. */
export function changeWeather(weather: SeasonWeather, { warmer, rain, wind }: WeatherChange): SeasonWeather {
  const percent = (value: number, change: number): number => Math.min(100, (value * change) / 100);
  return {
    low: weather.low + warmer,
    high: weather.high + warmer,
    precipitation: percent(weather.precipitation, rain),
    overcast: percent(weather.overcast, rain),
    strongWind: percent(weather.strongWind, wind),
  };
}

// ---------- Changes of the list ----------
// Trips and days set by hand refer to a landscape by its name, and all of them are in the calendar. They change right away.

const allTrips = (cal: CalendarDef): Trip[] => [...(cal.weather?.trips ?? []), ...cal.campaigns.flatMap(({ trips }) => trips ?? [])];

/** Does anything refer to the landscape? */
export function isLandscapeUsed(cal: CalendarDef, name: string): boolean {
  const isIt = ({ landscape }: { landscape?: string }): boolean => landscape !== undefined && sameName(landscape, name);
  return allTrips(cal).some(({ legs }) => legs.some(isIt)) || (cal.weather?.overrides ?? []).some(isIt);
}

/** Trips and days set by hand go on with the new name. Changes the calendar itself. */
export function renameLandscape(cal: CalendarDef, landscape: LandscapeDef, name: string): void {
  const old = landscape.name;
  landscape.name = name;
  if (old.trim() === "") return; // a new one, nothing refers to it yet
  for (const place of [...allTrips(cal).flatMap(({ legs }) => legs), ...(cal.weather?.overrides ?? [])]) {
    if (place.landscape !== undefined && sameName(place.landscape, old)) place.landscape = name;
  }
}

/** Trips keep their days, only with the default weather. Days set by hand in the landscape are gone. Changes the calendar itself. */
export function removeLandscape(cal: CalendarDef, name: string): void {
  const { weather } = cal;
  if (weather === undefined) return;
  const isIt = (other: string | undefined): boolean => other !== undefined && sameName(other, name);
  for (const { legs } of allTrips(cal)) for (const leg of legs) if (isIt(leg.landscape)) delete leg.landscape;
  weather.overrides = weather.overrides.filter(({ landscape }) => !isIt(landscape));
  weather.landscapes = weather.landscapes.filter((landscape) => !isIt(landscape.name));
}
