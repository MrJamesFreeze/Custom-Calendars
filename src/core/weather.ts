import { compareDates, isValidDate, toOrdinal } from "./calendar";
import { climateOn, seasonWeather } from "./climate";
import { seasonName } from "./names";
import { smoothNoise, toUniform } from "./noise";
import type { CalDate, CalendarDef, SeasonWeather, Sky, WeatherOverride, Wind } from "./types";

// The weather of a day is computed from the seed of the calendar, the number of the day and its climate. Only days set by
// hand are saved. Such a day is an anchor: the days around it are pulled towards its weather too, less and less with
// distance. They end up between what would be generated and the anchor, so none of them is more extreme than both.

export interface Weather {
  /** In degrees Celsius. */
  temperature: number;
  sky: Sky;
  wind: Wind;
  /** The day set by hand that decides about this weather, or at least influences it. */
  override?: WeatherOverride;
}

/** The weather in numbers, so that it can change little by little. Texts are made from it at the end. */
interface Conditions {
  temperature: number;
  /** 0 = clear, 1 = the first drop, 2 = the heaviest rain. */
  sky: number;
  /** 0 = calm, 1 = breeze, 2 = strong wind, 3 = the strongest one generated. */
  wind: number;
}

/** Where every kind of sky is on the scale of `Conditions.sky`. Days around an anchor move towards this number. */
const SKY_SCALE: Record<Sky, number> = {
  clear: 0.2,
  partlyCloudy: 0.55,
  overcast: 0.85,
  fog: 0.85,
  lightRain: 1.3,
  lightSnow: 1.3,
  heavyRain: 1.85,
  heavySnow: 1.85,
  thunderstorm: 1.85,
  blizzard: 1.85,
};
const WIND_SCALE: Record<Wind, number> = { calm: 0.5, breeze: 1.5, strong: 2.5, gale: 3 };

/** Undefined when the calendar does not generate weather, or has no seasons to tell what it should be like. */
export function weatherOn(cal: CalendarDef, date: CalDate): Weather | undefined {
  if (cal.weather?.enabled !== true) return undefined;
  const generated = generate(cal, date);
  if (generated === undefined) return undefined;

  const overrides = cal.weather.overrides.filter((override) => isValidDate(cal, override.date));
  const own = overrides.find((override) => compareDates(override.date, date) === 0);
  if (own !== undefined) return { temperature: own.temperature, sky: own.sky, wind: own.wind, override: own };

  const influences = overrides
    .map((override) => ({ override, weight: influence(cal, override, date) }))
    .filter(({ weight }) => weight > 0)
    .sort((a, b) => b.weight - a.weight);
  const strongest = influences[0];
  if (strongest === undefined) return describe(generated);

  const result = { ...generated };
  // Several anchors close to each other share the day.
  const total = Math.max(1, influences.reduce((sum, { weight }) => sum + weight, 0));
  for (const { override, weight } of influences) {
    const share = weight / total;
    result.temperature += share * (override.temperature - generated.temperature);
    result.sky += share * (SKY_SCALE[override.sky] - generated.sky);
    result.wind += share * (WIND_SCALE[override.wind] - generated.wind);
  }
  return { ...describe(result), override: strongest.override };
}

/** How much a day set by hand changes another day: 1 = completely, 0 = not at all. */
function influence(cal: CalendarDef, override: WeatherOverride, date: CalDate): number {
  if (override.from !== undefined && compareDates(date, override.from) < 0) return 0;
  const distance = Math.abs(toOrdinal(cal, date) - toOrdinal(cal, override.date));
  if (distance > override.reach) return 0;
  return (1 + Math.cos((Math.PI * distance) / (override.reach + 1))) / 2;
}

function generate(cal: CalendarDef, date: CalDate): Conditions | undefined {
  const climate = climateOn(cal, date);
  if (climate === undefined) return undefined;
  const seed = cal.weather?.seed ?? 0;
  const day = toOrdinal(cal, date);
  // 90 % of days are between the lowest and the highest temperature of the season (1.64 is that part of the normal distribution).
  const spread = (climate.high - climate.low) / 2 / 1.64;
  return {
    temperature: (climate.low + climate.high) / 2 + spread * smoothNoise(seed, 1, day, 4),
    sky: skyScale(toUniform(smoothNoise(seed, 2, day, 3)), climate),
    wind: windScale(toUniform(smoothNoise(seed, 3, day, 3)), climate),
  };
}

/**
 * Converts a number from 0 to 1, where all values are equally likely, to the scale of the sky. The highest values are
 * precipitation, exactly as many of them as the season has. The rest is divided by how often it is overcast.
 */
function skyScale(value: number, climate: SeasonWeather): number {
  const dry = 1 - climate.precipitation / 100;
  if (value >= dry) return 1 + part(value - dry, 1 - dry);
  const bright = dry * (1 - climate.overcast / 100);
  return value >= bright ? 0.7 + 0.3 * part(value - bright, dry - bright) : 0.7 * part(value, bright);
}

function windScale(value: number, climate: SeasonWeather): number {
  const usual = 1 - climate.strongWind / 100;
  return value >= usual ? 2 + part(value - usual, 1 - usual) : 2 * part(value, usual);
}

const part = (value: number, whole: number): number => (whole <= 0 ? 0 : Math.min(value / whole, 0.9999));

/** Fog and a gale are never here, they can only be set by hand. */
function describe({ temperature, sky, wind }: Conditions): Weather {
  return { temperature, sky: skyName(temperature, sky, wind), wind: wind < 1 ? "calm" : wind < 2 ? "breeze" : "strong" };
}

function skyName(temperature: number, sky: number, wind: number): Sky {
  if (sky < 0.4) return "clear";
  if (sky < 0.7) return "partlyCloudy";
  if (sky < 1) return "overcast";
  // Rounded as it is shown. Otherwise 0.3 °C would say "0 °C, light rain", and it should snow at zero.
  const shown = Math.round(temperature);
  const freezing = shown <= 0;
  if (sky < 1.65) return freezing ? "lightSnow" : "lightRain";
  if (freezing) return wind >= 2 ? "blizzard" : "heavySnow";
  return shown >= 12 ? "thunderstorm" : "heavyRain";
}

// ---------- Days set by hand ----------

/** Adds a day set by hand, or replaces the one with the same date. */
export function setOverride(overrides: readonly WeatherOverride[], override: WeatherOverride): WeatherOverride[] {
  return [...removeOverride(overrides, override.date), override].sort((a, b) => compareDates(a.date, b.date));
}

export function removeOverride(overrides: readonly WeatherOverride[], date: CalDate): WeatherOverride[] {
  return overrides.filter((other) => compareDates(other.date, date) !== 0);
}

/** Problems of the weather, in addition to those of the calendar (see validateCalendar). */
export function weatherProblems(cal: CalendarDef): string[] {
  if (cal.weather?.enabled !== true) return [];
  const problems = cal.seasons
    .filter((season) => seasonWeather(season).low > seasonWeather(season).high)
    .map((season) => `Season "${seasonName(cal, season)}": the lowest temperature must not be above the highest.`);
  const dates = cal.weather.overrides.map((override) => override.date);
  if (dates.some((date) => !isValidDate(cal, date))) problems.push("Weather is set by hand for a day that does not exist.");
  if (dates.some((date, i) => dates.findIndex((other) => compareDates(other, date) === 0) !== i)) {
    problems.push("Weather is set by hand twice for the same day.");
  }
  return problems;
}
