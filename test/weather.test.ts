import { describe, expect, it } from "vitest";
import { addDays, fromOrdinal, toOrdinal } from "../src/core/calendar";
import { climateOn, seasonWeather } from "../src/core/climate";
import { moveMonth, removeMonth } from "../src/core/editing";
import { newWeather } from "../src/core/landscapes";
import type { CalDate, CalendarDef, SeasonWeather, Sky, TemperatureUnit, WeatherOverride } from "../src/core/types";
import { type Weather, removeOverride, setOverride, weatherOn } from "../src/core/weather";
import { formatDegrees, formatWeather, toCelsius, toUnit } from "../src/core/weather-format";
import { gregorian } from "../src/presets/gregorian";
import { greyhawk } from "../src/presets/greyhawk";
import { makeCalendar } from "./helpers";

const d = (year: number, month: number, day: number): CalDate => ({ year, month, day });
const withWeather = (cal: CalendarDef, overrides: WeatherOverride[] = [], seed = 996): CalendarDef => ({
  ...cal,
  weather: { ...newWeather(seed), overrides },
});

/** A year with a single season, so that the climate is the same every day. */
const steady = (weather: Partial<SeasonWeather>): CalendarDef =>
  withWeather({
    ...greyhawk,
    seasons: [
      {
        ...greyhawk.seasons[0]!,
        weather: { low: 10, high: 20, precipitation: 40, overcast: 30, strongWind: 10, ...weather },
      },
    ],
  });

const days = (cal: CalendarDef, count: number, from = 0): Weather[] =>
  Array.from({ length: count }, (_, i) => weatherOn(cal, fromOrdinal(cal, from + i))!);

const isWet = ({ sky }: Weather): boolean => !["clear", "partlyCloudy", "overcast", "fog"].includes(sky);
const share = (all: Weather[], test: (weather: Weather) => boolean): number => all.filter(test).length / all.length;

describe("generated weather", () => {
  it("is always the same for the same day and seed, whatever is computed before it", () => {
    const cal = withWeather(greyhawk);
    const forward = days(cal, 50);
    const backward = Array.from({ length: 50 }, (_, i) => weatherOn(cal, fromOrdinal(cal, 49 - i))).reverse();
    expect(backward).toEqual(forward);
    expect(days(withWeather(greyhawk, [], 997), 50)).not.toEqual(forward);
    expect(weatherOn(cal, d(-300, 5, 2))).toBeDefined();
  });

  it("rains as often as the season says", () => {
    for (const precipitation of [0, 10, 40, 75, 100]) {
      expect(share(days(steady({ precipitation }), 20_000), isWet)).toBeCloseTo(precipitation / 100, 1.5);
    }
  });

  it("keeps the other numbers of the season too", () => {
    const all = days(steady({ overcast: 50, precipitation: 20, strongWind: 25 }), 20_000);
    const dry = all.filter((weather) => !isWet(weather));
    expect(share(dry, ({ sky }) => sky === "overcast")).toBeCloseTo(0.5, 1.5);
    expect(share(all, ({ wind }) => wind === "strong")).toBeCloseTo(0.25, 1.5);
    expect(share(all, ({ temperature }) => temperature >= 10 && temperature <= 20)).toBeCloseTo(0.9, 1.5);
  });

  it("comes in spells, not in independent days", () => {
    const all = days(steady({}), 20_000);
    const spells = all.filter((weather, i) => isWet(weather) && !(i > 0 && isWet(all[i - 1]!))).length;
    const average = all.filter(isWet).length / spells;
    expect(average).toBeGreaterThan(2);
    expect(average).toBeLessThan(4);
    const change = all.slice(1).reduce((sum, w, i) => sum + Math.abs(w.temperature - all[i]!.temperature), 0) / all.length;
    expect(change).toBeLessThan(2.5);
  });

  it("snows only when it freezes, and leaves extremes for days set by hand", () => {
    const all = days(withWeather(greyhawk), 364 * 20);
    const snow: Sky[] = ["lightSnow", "heavySnow", "blizzard"];
    for (const { sky, temperature } of all.filter(isWet)) expect(snow.includes(sky)).toBe(Math.round(temperature) <= 0);
    expect(all.some(({ sky, wind }) => sky === "fog" || wind === "gale")).toBe(false);
  });

  it("exists only when it is turned on and the calendar has seasons", () => {
    expect(weatherOn(greyhawk, d(996, 2, 1))).toBeUndefined();
    expect(weatherOn({ ...greyhawk, weather: { ...newWeather(1), enabled: false } }, d(996, 2, 1))).toBeUndefined();
    expect(weatherOn(withWeather(makeCalendar()), d(1, 1, 1))).toBeUndefined();
  });
});

describe("climate", () => {
  it("matches the season in its middle and changes smoothly between seasons", () => {
    // Spring lasts from Readying 4 to Growfest 3, that is 56 days.
    const middle = climateOn(greyhawk, addDays(greyhawk, d(996, 3, 4), 28));
    expect(middle).toEqual(seasonWeather(greyhawk.seasons[0]!));
    for (const cal of [greyhawk, gregorian]) {
      let last = climateOn(cal, d(995, 1, 1))!;
      for (let i = 1; i < 800; i++) {
        const next = climateOn(cal, addDays(cal, d(995, 1, 1), i))!;
        expect(Math.abs(next.low - last.low)).toBeLessThan(0.5);
        last = next;
      }
    }
  });

  it("guesses the weather by the name of the season until it is set", () => {
    const low = (name: string): number => seasonWeather({ name, color: "", month: 1, day: 1 }).low;
    expect(low("Winter")).toBeLessThan(0);
    expect(low("High Summer")).toBeGreaterThan(low("Low Summer"));
    expect(low("Season of mists")).toBeGreaterThan(0);
  });

  it("copes with a season that begins on a leap day and with two on the same day", () => {
    const [spring] = gregorian.seasons;
    const leap = { ...gregorian, seasons: [{ ...spring!, month: 2, day: 29 }, spring!, { ...spring!, name: "Winter" }] };
    for (let i = 0; i < 1500; i++) expect(climateOn(leap, addDays(leap, d(2025, 1, 1), i))?.low).not.toBeNaN();
  });
});

describe("days set by hand", () => {
  const blizzard: WeatherOverride = { date: d(996, 2, 22), temperature: -14, sky: "blizzard", wind: "gale", reach: 3 };
  const temperature = (cal: CalendarDef, day: number): number => weatherOn(cal, d(996, 2, day))!.temperature;
  const difference = (overrides: WeatherOverride[], day: number): number =>
    temperature(withWeather(greyhawk, overrides), day) - temperature(withWeather(greyhawk), day);

  it("has exactly what was set and pulls the days around, less and less", () => {
    expect(weatherOn(withWeather(greyhawk, [blizzard]), d(996, 2, 22))).toMatchObject({
      temperature: -14,
      sky: "blizzard",
      wind: "gale",
      override: blizzard,
    });
    // How far each day has moved from its own weather towards the anchor: 1 = completely.
    const moved = (day: number): number => difference([blizzard], day) / (-14 - temperature(withWeather(greyhawk), day));
    expect(moved(22)).toBeCloseTo(1, 9);
    expect(moved(23)).toBeCloseTo(0.854, 3);
    expect(moved(24)).toBeCloseTo(0.5, 9);
    expect(moved(25)).toBeCloseTo(0.146, 3);
    expect(moved(26)).toBe(-0);
    for (let day = 1; day <= 3; day++) expect(moved(22 - day)).toBeCloseTo(moved(22 + day), 9);
  });

  it("leaves days before the given date alone", () => {
    const later = { ...blizzard, from: d(996, 2, 21) };
    expect(difference([later], 20)).toBe(0);
    expect(difference([later], 21)).not.toBe(0);
    const past = { ...blizzard, from: d(996, 2, 24) }; // a day already played: only itself and the days still to come
    expect(difference([past], 22)).not.toBe(0);
    expect(difference([past], 23)).toBe(0);
    expect(difference([past], 24)).not.toBe(0);
  });

  it("changes only itself with no reach", () => {
    expect([21, 23].map((day) => difference([{ ...blizzard, reach: 0 }], day))).toEqual([0, 0]);
  });

  it("never makes a day around colder than the coldest of them, not even with several close to each other", () => {
    const cold = [21, 22, 23].map((day) => ({ ...blizzard, date: d(996, 2, day), reach: 7 }));
    for (let day = 15; day <= 28; day++) {
      const coldest = Math.min(-14, temperature(withWeather(greyhawk), day));
      expect(temperature(withWeather(greyhawk, cold), day)).toBeGreaterThanOrEqual(coldest - 1e-9);
    }
  });

  it("replaces and removes days by date", () => {
    const first = setOverride([], blizzard);
    expect(setOverride(first, { ...blizzard, temperature: 5 })).toEqual([{ ...blizzard, temperature: 5 }]);
    expect(setOverride(first, { ...blizzard, date: d(996, 1, 1) }).map((o) => o.date.month)).toEqual([1, 2]);
    expect(removeOverride(first, d(996, 2, 22))).toEqual([]);
  });

  it("follows its month when months are reordered or removed", () => {
    const cal = withWeather(greyhawk, [{ ...blizzard, from: d(996, 2, 19) }]);
    expect(moveMonth(cal, 1, 4).weather?.overrides[0]).toMatchObject({ date: d(996, 5, 22), from: d(996, 5, 19) });
    expect(removeMonth(cal, 0).weather?.overrides[0]).toMatchObject({ date: d(996, 1, 22), from: d(996, 1, 19) });
    // Its own month is gone and so is the day: there is nothing to keep.
    expect(removeMonth(cal, 1).weather?.overrides).toEqual([]);
  });
});

describe("units", () => {
  it("writes temperatures in both units", () => {
    expect(formatWeather({ temperature: -14.2, sky: "blizzard" }, "celsius")).toBe("−14\u00a0°C, blizzard");
    expect(formatWeather({ temperature: -14, sky: "partlyCloudy" }, "fahrenheit")).toBe("7\u00a0°F, partly cloudy");
    expect(formatWeather({ temperature: -14, sky: "clear" }, "kelvin")).toBe("259\u00a0K, clear");
    expect(["celsius", "fahrenheit", "kelvin"].map((unit) => formatDegrees(-14, unit as TemperatureUnit))).toEqual(["−14°", "7°", "259\u00a0K"]);
    expect(Object.is(toUnit(-0.3, "celsius"), 0)).toBe(true);
  });

  it("returns to the same number after a conversion", () => {
    for (const unit of ["celsius", "fahrenheit", "kelvin"] as const) {
      for (let n = -40; n <= 320; n++) expect(toUnit(toCelsius(n, unit), unit)).toBe(n);
    }
  });

  it("does not depend on the calendar having the same length of all years", () => {
    const cal = withWeather(gregorian);
    expect(toOrdinal(cal, d(2025, 1, 1)) - toOrdinal(cal, d(2024, 1, 1))).toBe(366);
    expect(days(cal, 1000, toOrdinal(cal, d(2023, 12, 1))).every((w) => Number.isFinite(w.temperature))).toBe(true);
  });
});
