import { describe, expect, it } from "vitest";
import { addDays, dayOfYear, formatDate, weekdayIndex } from "../src/core/calendar";
import { moonPhases } from "../src/core/moons";
import { seasonAt } from "../src/core/seasons";
import type { CalDate, CalendarDef } from "../src/core/types";
import { formatYear } from "../src/core/years";
import { eberron } from "../src/presets/eberron";
import { krynn } from "../src/presets/krynn";

const fullMoons = (cal: CalendarDef, date: CalDate) => moonPhases(cal, date).filter(({ name }) => name === "full").map(({ moon }) => moon);
const seasons = (cal: CalendarDef) => cal.months.map((_, i) => seasonAt(cal, { ...cal.current, month: i + 1, day: 1 })?.name).join(" ");
const YEAR = "Winter Winter Spring Spring Spring Summer Summer Summer Autumn Autumn Autumn Winter";

describe.each([eberron, krynn])("$name", (cal) => {
  it("has 336 days, whole weeks in every month, and the usual seasons", () => {
    expect(dayOfYear(cal, { ...cal.current, month: 12, day: 28 })).toBe(336);
    cal.months.forEach((_, i) => expect(weekdayIndex(cal, { ...cal.current, month: i + 1, day: 28 })).toBe(6));
    expect(seasons(cal)).toBe(YEAR);
  });
});

describe("Eberron", () => {
  // From the Eberron Cosmology & Calendar Tool by Wizards of the Coast.
  it("has the cycles of the official tool, from a day when all moons were full", () => {
    const weeks = Object.fromEntries(eberron.moons.map(({ name, cycle }) => [name, cycle / 7]));
    expect(weeks).toEqual({
      Nymm: 4, Sypheros: 5, Therendor: 6, Rhaan: 7, Olarune: 8, Eyre: 9, Vult: 10, Zarantyr: 11, Aryth: 12, Dravago: 13, Lharvion: 14, Barrakas: 15,
    });
    expect(eberron.moons.map(({ name }) => name)).toEqual(eberron.months.map(({ name }) => name));
    expect(fullMoons(eberron, { year: -2203, month: 12, day: 28 })).toHaveLength(12);
  });

  it("has some moons full on the last day of their own month in 998 YK", () => {
    const onLastDay = eberron.months.filter(({ name }, i) => fullMoons(eberron, { year: 998, month: i + 1, day: 28 }).includes(name));
    expect(onLastDay.map(({ name }) => name)).toEqual(["Zarantyr", "Olarune", "Therendor", "Nymm", "Rhaan", "Sypheros"]);
    eberron.months.forEach((_, i) => expect(fullMoons(eberron, { year: 998, month: i + 1, day: 28 })).toContain("Nymm"));
  });
});

describe("Krynn", () => {
  it("counts years from the Cataclysm in both directions", () => {
    expect([-1, 0, 1, 351].map((year) => formatYear(krynn, year))).toEqual(["2 PC", "1 PC", "1 AC", "351 AC"]);
  });

  it("has the Night of the Eye every year and a half", () => {
    expect(fullMoons(krynn, { year: 348, month: 10, day: 15 })).toHaveLength(3); // Brothers Majere
    const nights: string[] = [];
    for (let i = 0; i < 336 * 3; i++) {
      const date = addDays(krynn, krynn.current, i);
      if (fullMoons(krynn, date).length === 3) nights.push(formatDate(krynn, date));
    }
    expect(nights).toEqual(["Gildember 15, 351 AC", "Yurthgreen 15, 353 AC"]);
  });
});
