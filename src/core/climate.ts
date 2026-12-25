import { monthLength, toOrdinal } from "./calendar";
import { smooth } from "./noise";
import type { CalDate, CalendarDef, SeasonDef, SeasonWeather } from "./types";

/** Usual weather for seasons that do not have their own, by a word in their name. The first match counts. */
const USUAL: readonly [RegExp, SeasonWeather][] = [
  [/winter/i, { low: -7, high: 2, precipitation: 40, overcast: 45, strongWind: 15 }],
  [/spring/i, { low: 6, high: 17, precipitation: 45, overcast: 35, strongWind: 10 }],
  [/(high|mid|late).*summer/i, { low: 20, high: 31, precipitation: 25, overcast: 15, strongWind: 8 }],
  [/summer/i, { low: 14, high: 24, precipitation: 35, overcast: 25, strongWind: 8 }],
  [/autumn|fall/i, { low: 6, high: 16, precipitation: 45, overcast: 45, strongWind: 15 }],
];
const MILD: SeasonWeather = { low: 8, high: 18, precipitation: 40, overcast: 35, strongWind: 10 };

export function seasonWeather(season: SeasonDef): SeasonWeather {
  return season.weather ?? USUAL.find(([word]) => word.test(season.name))?.[1] ?? MILD;
}

/**
 * What the weather is like at this time of the year. In the middle of a season it is exactly as the season says, and
 * between the middles it changes smoothly, so there is no jump on the first day of spring. Undefined without seasons.
 */
export function climateOn(cal: CalendarDef, date: CalDate): SeasonWeather | undefined {
  if (cal.seasons.length === 0) return undefined;
  // Two years on each side are enough even when the only season begins at the end of the year.
  const starts = [-2, -1, 0, 1, 2]
    .flatMap((shift) => cal.seasons.map((season) => ({ start: startOf(cal, season, date.year + shift), season })))
    .sort((a, b) => a.start - b.start);
  const middles = starts.slice(0, -1).map(({ start, season }, i) => ({
    day: (start + (starts[i + 1]?.start ?? start)) / 2,
    weather: seasonWeather(season),
  }));

  const today = toOrdinal(cal, date);
  const next = middles.findIndex(({ day }) => day > today);
  const [before, after] = [middles[next - 1], middles[next]];
  if (before === undefined || after === undefined) return middles[0]?.weather;
  return blend(before.weather, after.weather, smooth((today - before.day) / (after.day - before.day)));
}

/** A season may begin on a day that only a leap year has. */
function startOf(cal: CalendarDef, { month, day }: SeasonDef, year: number): number {
  return toOrdinal(cal, { year, month, day: Math.min(day, monthLength(cal, year, month)) });
}

function blend(a: SeasonWeather, b: SeasonWeather, weight: number): SeasonWeather {
  const mix = (key: keyof SeasonWeather): number => a[key] * (1 - weight) + b[key] * weight;
  return {
    low: mix("low"),
    high: mix("high"),
    precipitation: mix("precipitation"),
    overcast: mix("overcast"),
    strongWind: mix("strongWind"),
  };
}
