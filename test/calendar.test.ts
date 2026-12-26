import { describe, expect, it } from "vitest";
import {
  addDays,
  dateProblem,
  dayOfYear,
  formatDate,
  fromOrdinal,
  isValidDate,
  monthGrid,
  monthLength,
  nextYears,
  toOrdinal,
  validateCalendar,
  weekdayIndex,
} from "../src/core/calendar";
import { greyhawk } from "./greyhawk-campaign";
import type { CalendarDef } from "../src/core/types";
import { faerun } from "../src/presets/faerun";
import { gregorian } from "../src/presets/gregorian";
import { makeCalendar, yearLength } from "./helpers";

describe("Greyhawk calendar", () => {
  it("has 16 months and 364 days per year", () => {
    expect(greyhawk.months).toHaveLength(16);
    expect(yearLength(greyhawk, 1)).toBe(364);
    expect(yearLength(greyhawk, 996)).toBe(364);
  });

  it("matches the day numbers shown by Calendarium (Fireseek 25 = day 32, Readying 11 = day 46)", () => {
    expect(dayOfYear(greyhawk, { year: 996, month: 2, day: 25 })).toBe(32);
    expect(dayOfYear(greyhawk, { year: 996, month: 3, day: 11 })).toBe(46);
  });

  it("counts days from year 1", () => {
    expect(toOrdinal(greyhawk, { year: 1, month: 1, day: 1 })).toBe(0);
    expect(toOrdinal(greyhawk, { year: 2, month: 1, day: 1 })).toBe(364);
  });

  it("converts back and forth without loss", () => {
    for (let ordinal = 0; ordinal < 5000; ordinal++) {
      expect(toOrdinal(greyhawk, fromOrdinal(greyhawk, ordinal))).toBe(ordinal);
    }
  });

  it("restarts the week every month, as in the Calendarium view", () => {
    expect(weekdayIndex(greyhawk, { year: 996, month: 2, day: 1 })).toBe(0); // Starday
    expect(weekdayIndex(greyhawk, { year: 996, month: 2, day: 28 })).toBe(6); // Freeday
  });

  it("builds month grids", () => {
    const fireseek = monthGrid(greyhawk, 996, 2);
    expect(fireseek).toHaveLength(4);
    expect(fireseek[0]).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(fireseek[3]).toEqual([22, 23, 24, 25, 26, 27, 28]);
    expect(monthGrid(greyhawk, 996, 1)).toEqual([[1, 2, 3, 4, 5, 6, 7]]);
  });

  it("formats dates with the year format", () => {
    expect(formatDate(greyhawk, { year: 996, month: 2, day: 19 })).toBe("Fireseek 19, CY 996");
  });

  it("adds days across month and year boundaries", () => {
    expect(addDays(greyhawk, { year: 996, month: 1, day: 7 }, 1)).toEqual({ year: 996, month: 2, day: 1 });
    expect(addDays(greyhawk, { year: 996, month: 16, day: 28 }, 1)).toEqual({ year: 997, month: 1, day: 1 });
    expect(addDays(greyhawk, { year: 997, month: 1, day: 1 }, -1)).toEqual({ year: 996, month: 16, day: 28 });
  });

  it("rejects dates that do not exist", () => {
    expect(isValidDate(greyhawk, { year: 996, month: 1, day: 8 })).toBe(false);
    expect(isValidDate(greyhawk, { year: 996, month: 17, day: 1 })).toBe(false);
    expect(isValidDate(greyhawk, { year: 996, month: 0, day: 1 })).toBe(false);
    expect(() => toOrdinal(greyhawk, { year: 996, month: 1, day: 8 })).toThrow(RangeError);
  });

  it("is a valid definition", () => {
    expect(validateCalendar(greyhawk)).toEqual([]);
  });
});

describe("leap days as part of a month", () => {
  for (const offset of [0, 1, 2, 3]) {
    describe(`every 4 years, offset ${offset}`, () => {
      const cal = makeCalendar({
        months: [
          { name: "A", length: 30 },
          { name: "B", length: 30, leap: { extraDays: 1, conditions: [{ every: 4, offset }] } },
        ],
      });

      it("adds the extra day only in leap years", () => {
        for (let year = 1; year <= 20; year++) {
          const leap = (year + offset) % 4 === 0;
          expect(monthLength(cal, year, 2)).toBe(leap ? 31 : 30);
          expect(yearLength(cal, year)).toBe(leap ? 61 : 60);
        }
      });

      it("keeps ordinals consistent across many years", () => {
        let previous = -1;
        for (let ordinal = 0; ordinal < 20 * 61; ordinal++) {
          const date = fromOrdinal(cal, ordinal);
          expect(toOrdinal(cal, date)).toBe(ordinal);
          expect(ordinal).toBe(previous + 1);
          previous = ordinal;
        }
      });
    });
  }

  it("moves from the leap day straight into the next year", () => {
    const cal = makeCalendar({
      months: [
        { name: "A", length: 30 },
        { name: "B", length: 30, leap: { extraDays: 1, conditions: [{ every: 4, offset: 0 }] } },
      ],
    });
    expect(addDays(cal, { year: 4, month: 2, day: 30 }, 1)).toEqual({ year: 4, month: 2, day: 31 });
    expect(addDays(cal, { year: 4, month: 2, day: 31 }, 1)).toEqual({ year: 5, month: 1, day: 1 });
    expect(toOrdinal(cal, { year: 5, month: 1, day: 1 })).toBe(4 * 60 + 1);
  });
});

describe("a month that exists only in some years", () => {
  it("is skipped in the other years", () => {
    expect(validateCalendar(faerun)).toEqual([]);
    expect([yearLength(faerun, 1492), yearLength(faerun, 1493)]).toEqual([366, 365]);
    expect(addDays(faerun, { year: 1492, month: 10, day: 1 }, 1)).toEqual({ year: 1492, month: 11, day: 1 });
    expect(addDays(faerun, { year: 1493, month: 10, day: 1 }, 1)).toEqual({ year: 1493, month: 12, day: 1 });
    expect(isValidDate(faerun, { year: 1493, month: 11, day: 1 })).toBe(false);
    expect(monthGrid(faerun, 1493, 11)).toEqual([]);
  });

  it("converts back and forth without loss, also before year 1", () => {
    for (let o = -1000; o < 1000; o++) expect(toOrdinal(faerun, fromOrdinal(faerun, o))).toBe(o);
  });

  it("counts its leap days only in the years in which it exists", () => {
    const everyFour = { conditions: [{ every: 4, offset: 0 }] };
    const other = { extraDays: 2, conditions: [{ every: 2, offset: 0 }] };
    const cal = makeCalendar({ months: [{ name: "A", length: 10 }, { name: "B", length: 3, appears: everyFour, leap: other }] });
    const lengths = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => monthLength(cal, from + i, 2));
    // Year 4 is the first time, year 8 the second one, year 0 the one before the first.
    expect(lengths(-4, 12)).toEqual([3, 0, 0, 0, 5, 0, 0, 0, 3, 0, 0, 0, 5, 0, 0, 0, 3]);
    let ordinal = toOrdinal(cal, { year: -40, month: 1, day: 1 });
    for (let year = -40; year < 60; year++) {
      expect(toOrdinal(cal, { year, month: 1, day: 1 })).toBe(ordinal);
      ordinal += yearLength(cal, year);
    }
    for (let o = -400; o < 400; o++) expect(toOrdinal(cal, fromOrdinal(cal, o))).toBe(o);
    expect(nextYears(1, 3, (year) => monthLength(cal, year, 2) > 3)).toEqual([8, 16, 24]);
  });

  it("cannot be the only month or the start of a season", () => {
    const appears = { conditions: [{ every: 4, offset: 0 }] };
    const onlyB = makeCalendar({ months: [{ name: "B", length: 1, appears }] });
    expect(validateCalendar(onlyB)).toContain("The calendar needs at least one month that exists every year.");
    const seasons = [{ name: "Spring", color: "#000000", month: 11, day: 1 }];
    expect(validateCalendar({ ...faerun, seasons })).toEqual([expect.stringMatching(/does not exist every year/)]);
    const months = [{ name: "A", length: 10 }, { name: "B", length: 1, appears: { conditions: [] } }];
    expect(validateCalendar(makeCalendar({ months }))).toEqual([expect.stringMatching(/needs at least one condition/)]);
  });
});

describe("weekdays", () => {
  it("flow across months when the week does not restart", () => {
    const cal = makeCalendar({ weekRestartsEachMonth: false });
    expect(weekdayIndex(cal, { year: 1, month: 1, day: 1 })).toBe(0);
    expect(weekdayIndex(cal, { year: 1, month: 2, day: 1 })).toBe(1); // 31 days after the start, 31 % 5 = 1
  });

  it("start on the configured first weekday", () => {
    const cal = makeCalendar({ firstWeekday: 2 });
    expect(weekdayIndex(cal, { year: 1, month: 1, day: 1 })).toBe(2);
  });

  it("leave out months outside the week", () => {
    const months = [{ name: "A", length: 31 }, { name: "Feast", length: 2, outsideWeek: true }, { name: "B", length: 28 }];
    const cal = makeCalendar({ months });
    const at = (year: number, month: number, day: number) => weekdayIndex(cal, { year, month, day });
    expect([at(1, 1, 31), at(1, 2, 1), at(1, 2, 2), at(1, 3, 1), at(1, 3, 28), at(2, 1, 1)]).toEqual([0, undefined, undefined, 1, 3, 4]);
    expect(monthGrid(cal, 1, 2)).toEqual([[1, 2, null, null, null]]);
    expect(validateCalendar(cal)).toEqual([]);
    const none = makeCalendar({ months: months.map((month) => ({ ...month, outsideWeek: true })) });
    expect(validateCalendar(none)).toEqual([expect.stringMatching(/not outside the week/)]);
  });

  it("pad the month grid with empty cells", () => {
    const cal = makeCalendar({ firstWeekday: 2 });
    const grid = monthGrid(cal, 1, 1);
    expect(grid[0]).toEqual([null, null, 1, 2, 3]);
    expect(grid.every((week) => week.length === 5)).toBe(true);
  });
});

describe("dateProblem", () => {
  const problem = (cal: CalendarDef, year: number, month: number, day: number) => dateProblem(cal, { year, month, day });

  it("says why a date does not exist and which part is wrong", () => {
    expect(problem(faerun, 1492, 11, 1)).toBeUndefined();
    const message = "Shieldmeet does not exist in 1493 DR. The next years with it are 1496 DR, 1500 DR, 1504 DR.";
    expect(problem(faerun, 1493, 11, 1)).toEqual({ field: "month", message });
    expect(problem(faerun, 1492, 11, 2)).toEqual({ field: "day", message: "Shieldmeet has only 1 day in 1492 DR." });
    expect(problem(gregorian, 2025, 2, 29)).toEqual({ field: "day", message: "February has only 28 days in 2025 AD." });
    expect(problem(gregorian, 2025, 4, 31)).toEqual({ field: "day", message: "April has only 30 days." });
    expect(problem(gregorian, 2025, 13, 1)).toEqual({ field: "month", message: "There is no month 13 in this calendar." });
  });
});

describe("validateCalendar", () => {
  it("reports broken definitions", () => {
    const broken = makeCalendar({ name: " ", months: [], weekdays: [] });
    const problems = validateCalendar(broken);
    expect(problems.some((p) => /name/i.test(p))).toBe(true);
    expect(problems.some((p) => /month/i.test(p))).toBe(true);
    expect(problems.some((p) => /weekday/i.test(p))).toBe(true);
  });

  it("reports bad leap rules and moons", () => {
    const cal = makeCalendar({
      months: [{ name: "A", length: 10, leap: { extraDays: 1, conditions: [{ every: 0, offset: 0 }] } }],
      moons: [{ name: "Bad", cycle: 0, offset: 0, faceColor: "#fff", shadowColor: "#000" }],
    });
    const problems = validateCalendar(cal);
    expect(problems.some((p) => /leap/i.test(p))).toBe(true);
    expect(problems.some((p) => /moon/i.test(p))).toBe(true);
  });

  it("reports a current date that does not exist", () => {
    const cal = makeCalendar({ current: { year: 1, month: 2, day: 30 } });
    expect(validateCalendar(cal).some((p) => /current date/i.test(p))).toBe(true);
  });
});
