import { describe, expect, it } from "vitest";
import { moveMonth, removeMonth } from "../src/core/editing";
import { isLandscapeUsed, newWeather, removeLandscape, renameLandscape, usualLandscapes } from "../src/core/landscapes";
import { currentCampaign, moveParty, placeOn, replaceTrip, setCurrentCampaign, tripDays } from "../src/core/trips";
import type { CalDate, CalendarDef, Trip, WeatherDef, WeatherOverride } from "../src/core/types";
import { removeOverride, setOverride, unchangedWeather, weatherOn, weatherProblems } from "../src/core/weather";
import { normalizeCalendar } from "../src/settings/data";
import { greyhawk } from "./greyhawk-campaign";

/** A day of Coldeven, which has 28 days. Higher numbers go on to the seven days of Growfest. */
const d = (day: number): CalDate => (day > 28 ? { year: 996, month: 5, day: day - 28 } : { year: 996, month: 4, day });

const withTrips = (trips: Trip[], weather: Partial<WeatherDef> = {}): CalendarDef => ({
  ...structuredClone(greyhawk),
  campaigns: [],
  weather: { ...newWeather(996), trips, ...weather },
});
const at = (cal: CalendarDef, day: number) => weatherOn(cal, d(day))!;
/** How much warmer the day is than it would be without any trip. */
const warmer = (cal: CalendarDef, day: number): number => at(cal, day).temperature - at(withTrips([]), day).temperature;
const wherever = (cal: CalendarDef, from: number, to: number): string[] =>
  Array.from({ length: to - from + 1 }, (_, i) => {
    const place = placeOn(cal, d(from + i));
    return place === undefined ? "-" : `${place.landscape ?? "Default"}${place.way === undefined ? "" : ` ${place.way.day}/${place.way.days}`}`;
  });

/** Three days up to the mountains, two days there, then at once to a desert for four days, and two days back. */
const trip: Trip = {
  start: d(20),
  legs: [
    { landscape: "Mountains", travel: 3, stay: 2 },
    { landscape: "Desert", travel: 0, stay: 4 },
  ],
  back: 2,
};

describe("a trip", () => {
  it("goes through its landscapes and ends with the default weather", () => {
    expect(wherever(withTrips([trip]), 19, 31)).toEqual([
      "-",
      "Mountains 1/3",
      "Mountains 2/3",
      "Mountains 3/3",
      "Mountains",
      "Mountains",
      "Desert",
      "Desert",
      "Desert",
      "Desert",
      "Default 1/2",
      "Default 2/2",
      "-",
    ]);
  });

  it("changes the weather little by little on the way, and at once without any way", () => {
    const cal = withTrips([trip]);
    // Spread of temperatures is the same everywhere, so only the shift is left.
    const expected = [0, -10 / 3, -20 / 3, -10, -10, -10, 14, 14, 14, 14, 7, 0, 0];
    expected.forEach((change, i) => expect(warmer(cal, 19 + i)).toBeCloseTo(change, 9));
  });

  it("brings the same storm everywhere, as snow to the cold and rarely to the dry", () => {
    const stay = (landscape: string): CalendarDef => withTrips([{ start: { year: 996, month: 1, day: 1 }, legs: [{ landscape, travel: 0 }], back: 0 }]);
    const wetDays = (cal: CalendarDef): string[] => {
      const wet: string[] = [];
      for (let month = 1; month <= 16; month++) {
        for (let day = 1; day <= greyhawk.months[month - 1]!.length; day++) {
          if (!["clear", "partlyCloudy", "overcast"].includes(weatherOn(cal, { year: 996, month, day })!.sky)) wet.push(`${month}/${day}`);
        }
      }
      return wet;
    };
    const [usual, mountains, desert] = [withTrips([]), stay("Mountains"), stay("Desert")].map(wetDays);
    expect(mountains!.length).toBeGreaterThan(usual!.length);
    expect(desert!.length).toBeLessThan(usual!.length / 4);
    expect(usual!.every((day) => mountains!.includes(day))).toBe(true);
    expect(desert!.every((day) => usual!.includes(day))).toBe(true);
  });

  it("lasts until the next one without an end", () => {
    const open: Trip = { start: d(3), legs: [{ landscape: "Desert", travel: 0 }], back: 0 };
    expect(wherever(withTrips([open, trip]), 2, 4)).toEqual(["-", "Desert", "Desert"]);
    expect(placeOn(withTrips([open]), { year: 1010, month: 1, day: 1 })?.landscape).toBe("Desert");
  });

  it("gives way to the next one, which starts where the party was", () => {
    const next: Trip = { start: d(26), legs: [{ landscape: "Mountains", travel: 2, stay: 1 }], back: 0 };
    const cal = withTrips([trip, next]);
    expect(wherever(cal, 25, 29)).toEqual(["Desert", "Mountains 1/2", "Mountains 2/2", "Mountains", "-"]);
    expect(warmer(cal, 26)).toBeCloseTo((14 - 10) / 2, 9);
  });

  it("can pass through the default weather, and through a landscape without staying", () => {
    const cal = withTrips([{ start: d(1), legs: [{ landscape: "Mountains", travel: 2, stay: 0 }, { travel: 1, stay: 1 }, { landscape: "Coast", travel: 0, stay: 1 }], back: 0 }]);
    expect(wherever(cal, 1, 6)).toEqual(["Mountains 1/2", "Mountains 2/2", "Default 1/1", "Default", "Coast", "-"]);
  });

  it("tells on which days its legs are", () => {
    expect(tripDays(greyhawk, trip)).toEqual([
      { way: [d(20), d(22)], stay: [d(23), d(24)] },
      { stay: [d(25), d(28)] },
      { way: [d(29), d(30)] },
    ]);
    const open: Trip = { ...trip, legs: [trip.legs[0]!, { landscape: "Desert", travel: 1 }] };
    expect(tripDays(greyhawk, open)).toEqual([{ way: [d(20), d(22)], stay: [d(23), d(24)] }, { way: [d(25), d(25)], stay: [d(26)] }, {}]);
  });

  it("is ignored when it starts on a day that does not exist, or leads to an unknown landscape", () => {
    expect(placeOn(withTrips([{ ...trip, start: { year: 996, month: 4, day: 29 } }]), d(30))).toBeUndefined();
    expect(warmer(withTrips([{ start: d(1), legs: [{ landscape: "Moon", travel: 0 }], back: 0 }]), 2)).toBe(0);
  });
});

describe("moving the party on one day", () => {
  it("stays in the landscape until the next trip", () => {
    const cal = withTrips([trip]);
    moveParty(cal, d(10), "Coast");
    expect(wherever(cal, 9, 11)).toEqual(["-", "Coast", "Coast"]);
    expect(wherever(cal, 19, 20)).toEqual(["Coast", "Mountains 1/3"]);
  });

  it("changes the trip in progress only from that day on", () => {
    const cal = withTrips([trip]);
    const before = [20, 21].map((day) => at(cal, day).temperature);
    moveParty(cal, d(22), "Swamp");
    expect(wherever(cal, 20, 24)).toEqual(["Mountains 1/3", "Mountains 2/3", "Swamp", "Swamp", "Swamp"]);
    expect([20, 21].map((day) => at(cal, day).temperature)).toEqual(before);
  });

  it("returns to the default weather, also from a trip without an end", () => {
    const cal = withTrips([trip]);
    moveParty(cal, d(3), undefined); // it is already there
    expect(cal.weather?.trips).toEqual([trip]);
    moveParty(cal, d(21), undefined);
    expect(wherever(cal, 20, 23)).toEqual(["Mountains 1/3", "Default", "-", "-"]);
    moveParty(cal, d(25), "Desert");
    moveParty(cal, d(27), undefined);
    expect(wherever(cal, 25, 29)).toEqual(["Desert", "Desert", "Default", "-", "-"]);
  });
});

describe("campaigns and their trips", () => {
  const cal = (): CalendarDef => ({
    ...withTrips([{ start: d(1), legs: [{ landscape: "Swamp", travel: 0 }], back: 0 }]),
    campaigns: [
      { name: "Shadows", color: "#111111", trips: [trip] },
      { name: "Harbor", color: "#222222" },
    ],
  });
  const choose = (c: CalendarDef, index: number): CalendarDef => {
    setCurrentCampaign(c, c.campaigns[index]);
    return c;
  };

  it("counts only trips of the current campaign", () => {
    const c = cal();
    expect(placeOn(c, d(25))?.landscape).toBe("Swamp");
    expect(placeOn(choose(c, 0), d(25))?.landscape).toBe("Desert");
    expect(placeOn(choose(c, 1), d(25))).toBeUndefined();
    expect(c.campaigns.map(({ current }) => current)).toEqual([undefined, true]);
    expect(currentCampaign(choose(c, -1))).toBeUndefined();
  });

  it("adds, replaces and deletes a trip of the current campaign only", () => {
    const c = choose(cal(), 1);
    const later = { ...trip, start: d(27) };
    replaceTrip(c, undefined, later);
    replaceTrip(c, undefined, trip);
    expect(c.campaigns[1]?.trips).toEqual([trip, later]);
    replaceTrip(c, later, { ...later, start: d(5) });
    expect(c.campaigns[1]?.trips?.map(({ start }) => start.day)).toEqual([5, 20]);
    replaceTrip(c, undefined, { ...trip, back: 7 }); // the same first day
    expect(c.campaigns[1]?.trips?.map(({ back }) => back)).toEqual([2, 7]);
    replaceTrip(c, c.campaigns[1]?.trips?.[0], undefined);
    expect(c.campaigns[1]?.trips).toHaveLength(1);
    expect([c.campaigns[0]?.trips, c.weather?.trips.length]).toEqual([[trip], 1]);
  });

  it("survives saving, and at most one campaign is the current one", () => {
    const c = choose(cal(), 0);
    expect(normalizeCalendar(JSON.parse(JSON.stringify(c)))).toEqual(c);
    const both = { ...c, campaigns: c.campaigns.map((campaign) => ({ ...campaign, current: true })) };
    expect(normalizeCalendar(both)?.campaigns.map(({ current }) => current)).toEqual([true, undefined]);
  });

  it("loads the usual landscapes for an older calendar, keeps a deleted list and repairs nonsense", () => {
    const load = (weather: object) => normalizeCalendar({ ...greyhawk, weather })?.weather;
    expect(load({ enabled: true })).toMatchObject({ landscapes: usualLandscapes(), trips: [] });
    expect(load({ landscapes: [] })?.landscapes).toEqual([]);
    expect(load({ landscapes: [{ name: "Moor", rain: -5 }, { name: "moor" }, { name: " " }, 5] })?.landscapes).toEqual([{ name: "Moor", warmer: 0, rain: 0, wind: 100 }]);
    const trips = [{ start: d(2), legs: [{ landscape: "Moor", travel: -1, stay: 1.6 }], back: "x" }, { start: d(1), legs: [{}] }, { legs: [{}] }, { start: d(1), legs: [] }];
    expect(load({ trips })?.trips).toEqual([
      { start: d(1), legs: [{ travel: 0 }], back: 0 },
      { start: d(2), legs: [{ landscape: "Moor", travel: 0, stay: 2 }], back: 0 },
    ]);
  });

  it("follows its month, and the campaign stays the same object", () => {
    const c = cal();
    const [campaign] = c.campaigns;
    const moved = moveMonth(c, 3, 0);
    expect(moved.campaigns[0]).toBe(campaign);
    expect([moved.campaigns[0]?.trips?.[0]?.start.month, moved.weather?.trips[0]?.start.month]).toEqual([1, 1]);
    const removed = removeMonth(moved, 0);
    expect([removed.campaigns[0]?.trips, removed.weather?.trips]).toEqual([[], []]);
  });
});

describe("landscapes", () => {
  const blizzard: WeatherOverride = { date: d(23), temperature: -20, sky: "blizzard", wind: "gale", reach: 1, landscape: "Mountains" };

  it("keeps days set by hand to themselves", () => {
    const cal = withTrips([trip], { overrides: [blizzard] });
    expect(at(cal, 23)).toMatchObject({ temperature: -20, override: blizzard });
    expect(at(cal, 24).override).toEqual(blizzard);
    expect(at(withTrips([], { overrides: [blizzard] }), 23)).toEqual(at(withTrips([]), 23));
    // The other way round: the party in the mountains does not have the weather from home.
    const { landscape: _, ...home } = blizzard;
    expect(at(withTrips([trip], { overrides: [home] }), 23).override).toBeUndefined();
  });

  it("still tells what a changed day would have by default", () => {
    const { landscape: _, ...home } = blizzard;
    const unchanged = (cal: CalendarDef, day: number) => unchangedWeather(cal, d(day), at(cal, day));
    const usual = at(withTrips([]), 23);
    expect(unchanged(withTrips([trip]), 23)).toEqual(usual); // by a landscape
    expect(unchanged(withTrips([], { overrides: [home] }), 23)).toEqual(usual); // by hand
    expect(unchanged(withTrips([], { overrides: [home] }), 24)).toEqual(at(withTrips([]), 24)); // by the day next to it
    expect(unchanged(withTrips([trip], { overrides: [blizzard] }), 23)).toEqual(usual);
    expect(unchanged(withTrips([trip]), 10)).toBeUndefined();
  });

  it("can have a day set by hand in each of them", () => {
    const { landscape: _, ...home } = blizzard;
    const both = setOverride(setOverride([], home), blizzard);
    expect(both).toHaveLength(2);
    expect(weatherProblems(withTrips([], { overrides: both }))).toEqual([]);
    expect(weatherProblems(withTrips([], { overrides: [home, home] }))).toHaveLength(1);
    expect(removeOverride(both, home.date)).toEqual([blizzard]);
    expect(removeOverride(both, home.date, "mountains")).toEqual([home]);
  });

  it("can be renamed and deleted together with everything that refers to them", () => {
    const cal = withTrips([structuredClone(trip)], { overrides: [structuredClone(blizzard)] });
    const [desert, mountains] = cal.weather!.landscapes;
    renameLandscape(cal, mountains!, "Barrier Peaks");
    expect(wherever(cal, 23, 25)).toEqual(["Barrier Peaks", "Barrier Peaks", "Desert"]);
    expect(at(cal, 23).temperature).toBe(-20);
    expect([isLandscapeUsed(cal, "Mountains"), isLandscapeUsed(cal, "Desert"), isLandscapeUsed(cal, "Coast")]).toEqual([false, true, false]);

    removeLandscape(cal, "Barrier Peaks");
    expect(wherever(cal, 22, 25)).toEqual(["Default 3/3", "Default", "Default", "Desert"]);
    expect(cal.weather).toMatchObject({ overrides: [] });
    expect(cal.weather?.landscapes[0]).toBe(desert);
    expect(cal.weather?.landscapes.map(({ name }) => name)).not.toContain("Barrier Peaks");
  });
});
