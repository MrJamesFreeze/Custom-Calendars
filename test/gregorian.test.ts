import { describe, expect, it } from "vitest";
import {
  addDays,
  formatDate,
  fromOrdinal,
  monthLength,
  ruleApplies,
  rulePeriod,
  toOrdinal,
  validateCalendar,
  weekdayIndex,
} from "../src/core/calendar";
import { moonPhase } from "../src/core/moons";
import { seasonAt } from "../src/core/seasons";
import { displayYear, eraIndexAt, formatYear, yearFromDisplay } from "../src/core/years";
import { gregorian } from "../src/presets/gregorian";
import { greyhawk } from "./greyhawk-campaign";
import { eventOccursOn, makeCalendar, yearLength } from "./helpers";

/** Ordinal of a day according to the built-in JS Date (proleptic Gregorian calendar). Serves as an independent reference. */
function referenceOrdinal(year: number, month: number, day: number): { ordinal: number; weekday: number } {
  const t = new Date(0);
  t.setUTCFullYear(year, month - 1, day);
  return { ordinal: Math.round(t.getTime() / 86_400_000) + 719_162, weekday: t.getUTCDay() };
}

function compareWithReference(fromYear: number, toYear: number): string[] {
  const mismatches: string[] = [];
  for (let year = fromYear; year <= toYear; year++) {
    for (let month = 1; month <= 12; month++) {
      for (let day = 1; day <= monthLength(gregorian, year, month); day++) {
        const expected = referenceOrdinal(year, month, day);
        const date = { year, month, day };
        if (toOrdinal(gregorian, date) !== expected.ordinal) mismatches.push(`ordinal ${year}-${month}-${day}`);
        if (weekdayIndex(gregorian, date) !== expected.weekday) mismatches.push(`weekday ${year}-${month}-${day}`);
        if (fromOrdinal(gregorian, expected.ordinal).day !== day) mismatches.push(`round trip ${year}-${month}-${day}`);
      }
    }
  }
  return mismatches;
}

describe("Gregorian leap years", () => {
  it("follows the 4 / 100 / 400 rule", () => {
    expect(yearLength(gregorian, 2024)).toBe(366);
    expect(yearLength(gregorian, 2023)).toBe(365);
    expect(yearLength(gregorian, 1900)).toBe(365);
    expect(yearLength(gregorian, 2000)).toBe(366);
    expect(yearLength(gregorian, 2100)).toBe(365);
  });

  it("works for years before year 1 (astronomical numbering)", () => {
    expect(yearLength(gregorian, 0)).toBe(366); // 1 BC
    expect(yearLength(gregorian, -100)).toBe(365);
    expect(yearLength(gregorian, -400)).toBe(366);
    expect(yearLength(gregorian, -3)).toBe(365);
    expect(yearLength(gregorian, -4)).toBe(366);
  });

  it("combines into a 400-year pattern", () => {
    const february = gregorian.months[1]?.leap;
    expect(february).toBeDefined();
    if (february) {
      expect(rulePeriod(february)).toBe(400);
      let leaps = 0;
      for (let year = 1; year <= 400; year++) if (ruleApplies(february, year)) leaps++;
      expect(leaps).toBe(97);
    }
  });
});

describe("Gregorian dates agree with JavaScript's Date", () => {
  it("1900 to 2100, every day (ordinal, weekday, round trip)", () => {
    expect(compareWithReference(1900, 2100)).toEqual([]);
  });

  it("years before year 1, every day", () => {
    expect(compareWithReference(-502, -496)).toEqual([]);
    expect(compareWithReference(-5, 5)).toEqual([]);
  });

  it("has known anchor dates", () => {
    expect(toOrdinal(gregorian, { year: 1, month: 1, day: 1 })).toBe(0);
    expect(toOrdinal(gregorian, { year: 1970, month: 1, day: 1 })).toBe(719_162);
    expect(toOrdinal(gregorian, { year: 2000, month: 1, day: 1 })).toBe(730_119);
    expect(toOrdinal(gregorian, { year: 0, month: 1, day: 1 })).toBe(-366);
    expect(fromOrdinal(gregorian, -1)).toEqual({ year: 0, month: 12, day: 31 });
  });

  it("knows that 25 December 2026 is a Friday", () => {
    expect(weekdayIndex(gregorian, { year: 2026, month: 12, day: 25 })).toBe(5);
    expect(gregorian.weekdays[5]?.name).toBe("Friday");
  });

  it("moves across the year 1 boundary", () => {
    expect(addDays(gregorian, { year: 1, month: 1, day: 1 }, -1)).toEqual({ year: 0, month: 12, day: 31 });
  });
});

describe("AD and BC", () => {
  it("shows years before year 1 counting backwards, with no year zero", () => {
    expect(displayYear(gregorian, 1)).toMatchObject({ number: 1, era: { name: "Anno Domini" } });
    expect(displayYear(gregorian, 0)).toMatchObject({ number: 1, era: { name: "Before Christ" } });
    expect(displayYear(gregorian, -43)).toMatchObject({ number: 44, era: { name: "Before Christ" } });
    expect(formatYear(gregorian, 2026)).toBe("2026 AD");
    expect(formatYear(gregorian, -43)).toBe("44 BC");
  });

  it("formats whole dates", () => {
    expect(formatDate(gregorian, { year: -43, month: 3, day: 15 })).toBe("March 15, 44 BC");
    expect(formatDate(gregorian, { year: 2000, month: 1, day: 1 })).toBe("January 1, 2000 AD");
  });

  it("converts displayed years back to the internal year", () => {
    expect(yearFromDisplay(gregorian, 0, 44)).toBe(-43);
    expect(yearFromDisplay(gregorian, 1, 2026)).toBe(2026);
    expect(yearFromDisplay(gregorian, 1, 0)).toBeUndefined(); // there is no 0 AD
    expect(yearFromDisplay(gregorian, 0, 0)).toBeUndefined();
    expect(yearFromDisplay(gregorian, 2, 5)).toBeUndefined();
  });

  it("round-trips every year from 1000 BC to 3000 AD", () => {
    for (let year = -1000; year <= 3000; year++) {
      const { number } = displayYear(gregorian, year);
      expect(yearFromDisplay(gregorian, eraIndexAt(gregorian, year), number)).toBe(year);
    }
  });

  it("keeps a single-era calendar showing years as they are", () => {
    expect(formatYear(greyhawk, 996)).toBe("CY 996");
    // No year 0: the year before CY 1 is CY -1.
    expect([2, 1, 0, -1].map((year) => formatYear(greyhawk, year))).toEqual(["CY 2", "CY 1", "CY -1", "CY -2"]);
    expect([1, 0, -1, -2].map((number) => yearFromDisplay(greyhawk, 0, number))).toEqual([1, undefined, 0, -1]);
    const withZero = { ...greyhawk, eras: [{ name: "Common Year", format: "CY {{year}}" }] };
    expect([1, 0, -1].map((year) => formatYear(withZero, year))).toEqual(["CY 1", "CY 0", "CY -1"]);
    const late = { ...greyhawk, eras: [{ name: "", format: "", startYear: 100, yearZero: false }] };
    expect([100, 99].map((year) => formatYear(late, year))).toEqual(["1", "-1"]);
    expect([1, 0, -1].map((number) => yearFromDisplay(late, 0, number))).toEqual([100, undefined, 99]);
  });

  it("shows just the number when the format is empty", () => {
    expect(formatYear(makeCalendar({ eras: [{ name: "", format: "" }] }), 12)).toBe("12");
  });

  it("supports eras that restart the numbering", () => {
    const cal = makeCalendar({
      eras: [
        { name: "Old", format: "Old {{year}}" },
        { name: "New", format: "New {{year}}", startYear: 100 },
      ],
    });
    expect(formatYear(cal, 99)).toBe("Old 99");
    expect(formatYear(cal, 100)).toBe("New 1");
    expect(formatYear(cal, 150)).toBe("New 51");
    expect(yearFromDisplay(cal, 1, 51)).toBe(150);
  });
});

describe("real Moon", () => {
  // Real new and full moons (UTC). The mean synodic month differs from reality by many hours, hence the tolerance of 1 day.
  const newMoons = ["2000-01-06", "2023-01-21", "2024-01-11", "2025-01-29"];
  const fullMoons = ["2000-01-21", "2024-01-25", "2025-01-13"];
  const moon = gregorian.moons[0]!;

  function distanceFrom(date: string, target: number): number {
    const [year, month, day] = date.split("-").map(Number) as [number, number, number];
    const { cycleDay } = moonPhase(gregorian, moon, { year, month, day });
    const diff = Math.abs(cycleDay - target);
    return Math.min(diff, moon.cycle - diff);
  }

  it("is new on the dates of real new moons", () => {
    for (const date of newMoons) expect(distanceFrom(date, 0)).toBeLessThanOrEqual(1);
  });

  it("is full on the dates of real full moons", () => {
    for (const date of fullMoons) expect(distanceFrom(date, moon.cycle / 2)).toBeLessThanOrEqual(1);
  });

  it("works for fractional cycles far from the reference date", () => {
    const phase = moonPhase(gregorian, moon, { year: -43, month: 3, day: 15 });
    expect(phase.fraction).toBeGreaterThanOrEqual(0);
    expect(phase.fraction).toBeLessThan(1);
  });
});

describe("Gregorian seasons, events and validation", () => {
  it("switches seasons on the solstices and equinoxes", () => {
    const at = (month: number, day: number) => seasonAt(gregorian, { year: 2026, month, day })?.name;
    expect(at(3, 19)).toBe("Winter");
    expect(at(3, 20)).toBe("Spring");
    expect(at(12, 20)).toBe("Autumn");
    expect(at(12, 21)).toBe("Winter");
    expect(at(1, 1)).toBe("Winter");
  });

  it("leaves out a yearly 29 February in non-leap years", () => {
    const entry = { date: { year: 2000, month: 2, day: 29 }, repeat: { every: 1, unit: "year" as const } };
    expect(eventOccursOn(gregorian, entry, { year: 2004, month: 2, day: 29 })).toBe(true);
    expect(eventOccursOn(gregorian, entry, { year: 2001, month: 2, day: 28 })).toBe(false);
    expect(eventOccursOn(gregorian, entry, { year: 2001, month: 3, day: 1 })).toBe(false);
  });

  it("is a valid definition", () => {
    expect(validateCalendar(gregorian)).toEqual([]);
  });

  it("rejects eras that are out of order or missing a format", () => {
    const wrong = makeCalendar({
      eras: [
        { name: "A", format: "{{year}}", reverse: true },
        { name: "B", format: "no number" },
      ],
    });
    const problems = validateCalendar(wrong);
    expect(problems.some((p) => /format/i.test(p))).toBe(true);
    expect(problems.some((p) => /start year/i.test(p))).toBe(true);
  });

  it("rejects a leap rule whose pattern is too long to handle", () => {
    const cal = makeCalendar({
      months: [
        {
          name: "A",
          length: 30,
          leap: { extraDays: 1, conditions: [{ every: 7919, offset: 0 }, { every: 7907, offset: 0 }] },
        },
      ],
    });
    expect(validateCalendar(cal).some((p) => /too complex/i.test(p))).toBe(true);
  });

  it("rejects fractional moon cycles only when they are not positive", () => {
    const ok = makeCalendar({ moons: [{ name: "M", cycle: 29.53, offset: 0.5, faceColor: "#fff", shadowColor: "#000" }] });
    expect(validateCalendar(ok)).toEqual([]);
    const bad = makeCalendar({ moons: [{ name: "M", cycle: 0, offset: 0, faceColor: "#fff", shadowColor: "#000" }] });
    expect(validateCalendar(bad).length).toBeGreaterThan(0);
  });
});
