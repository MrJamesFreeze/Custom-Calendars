import { describe, expect, it } from "vitest";
import { addDays, dayOfYear, formatDate, validateCalendar, weekdayIndex } from "../src/core/calendar";
import { moonPhases } from "../src/core/moons";
import { weekdayName } from "../src/core/names";
import { seasonAt } from "../src/core/seasons";
import { displayYear, eraIndexAt, formatYear, yearFromDisplay } from "../src/core/years";
import { tamriel } from "../src/presets/tamriel";

const start = tamriel.current; // the beginning of Skyrim

describe("Calendar of Tamriel", () => {
  it("begins Skyrim on Sundas with full moons", () => {
    expect(formatDate(tamriel, start)).toBe("Last Seed 17, 4E 201");
    expect(weekdayName(tamriel, weekdayIndex(tamriel, start) ?? -1)).toBe("Sundas");
    expect(moonPhases(tamriel, start).map(({ moon, name }) => `${moon} ${name}`)).toEqual(["Masser full", "Secunda full"]);
  });

  it("has eight phases of three days, as in the game", () => {
    const phase = (days: number) => moonPhases(tamriel, addDays(tamriel, start, days))[0]?.name;
    expect([-1, 0, 1, 2, 3].map(phase)).toEqual(["waxing gibbous", "full", "full", "full", "waning gibbous"]);
    expect([11, 12, 14, 15, 24].map(phase)).toEqual(["waning crescent", "new", "new", "waxing crescent", "full"]); // new until Last Seed 31
  });

  it("never has a leap year", () => {
    for (let year = 4400; year < 4500; year++) expect(dayOfYear(tamriel, { year, month: 12, day: 31 })).toBe(365);
  });

  it("has seasons of three months", () => {
    const names = tamriel.months.map((_, i) => seasonAt(tamriel, { year: 4451, month: i + 1, day: 1 })?.name);
    expect(names.join(" ")).toBe("Winter Spring Spring Spring Summer Summer Summer Autumn Autumn Autumn Winter Winter");
  });

  it("starts an era with year 0 or 1", () => {
    expect(validateCalendar(tamriel)).toEqual([]);
    const around = (year: number) => [formatYear(tamriel, year - 1), formatYear(tamriel, year)];
    expect([-2500, 0, 2921, 3817, 4251].map(around)).toEqual([
      ["DE 1", "ME 2500"],
      ["ME 1", "1E 0"],
      ["1E 2920", "2E 1"],
      ["2E 896", "3E 0"],
      ["3E 433", "4E 1"],
    ]);
    for (let year = -2600; year < 4500; year++) {
      expect(yearFromDisplay(tamriel, eraIndexAt(tamriel, year), displayYear(tamriel, year).number)).toBe(year);
    }
    expect([yearFromDisplay(tamriel, 2, 0), yearFromDisplay(tamriel, 3, 0), yearFromDisplay(tamriel, 5, 201)]).toEqual([0, undefined, 4451]);
  });
});
