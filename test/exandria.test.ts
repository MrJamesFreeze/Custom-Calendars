import { describe, expect, it } from "vitest";
import { addDays, dayOfYear, formatDate, toOrdinal, weekdayIndex } from "../src/core/calendar";
import { moonPhases } from "../src/core/moons";
import { seasonAt } from "../src/core/seasons";
import { exandria } from "../src/presets/exandria";

const d = (year: number, month: number, day: number) => ({ year, month, day });

describe("Calendar of Exandria", () => {
  it("has 328 days in 11 months", () => {
    expect(exandria.months).toHaveLength(11);
    expect(dayOfYear(exandria, d(836, 11, 32))).toBe(328);
  });

  it("has seasons of 74, 68, 84 and 102 days", () => {
    const starts = exandria.seasons.map(({ month, day }) => toOrdinal(exandria, d(836, month, day)));
    const next = [...starts.slice(1), toOrdinal(exandria, d(837, 3, 13))];
    expect(next.map((day, i) => day - starts[i]!)).toEqual([74, 68, 84, 102]);
    expect(seasonAt(exandria, d(836, 1, 1))?.name).toBe("Winter");
  });

  it("begins 836 PD on Miresen, and weeks run on", () => {
    expect([d(836, 1, 1), d(836, 1, 29), d(836, 2, 1), d(837, 1, 1)].map((date) => weekdayIndex(exandria, date))).toEqual([0, 0, 1, 6]);
  });

  /** Days of 836 PD on which the moon is full. */
  const fullDays = (name: string): string[] =>
    Array.from({ length: 328 }, (_, i) => addDays(exandria, d(836, 1, 1), i))
      .filter((date) => moonPhases(exandria, date).some(({ moon, name: phase }) => moon === name && phase === "full"))
      .map((date) => formatDate(exandria, date).replace(", 836 PD", ""));

  it("has Catha full about once a month", () => {
    // Half of 33 days is between two days, so both are called full.
    expect(fullDays("Catha").slice(0, 4)).toEqual(["Horisal 11", "Horisal 12", "Misuthar 15", "Misuthar 16"]);
  });

  it("has Ruidus full twice a year, and the first time in the middle of the time when it was seen in 836 PD", () => {
    expect(fullDays("Ruidus")).toContain("Thunsheer 10");
    expect(fullDays("Ruidus").every((day) => /^(Thunsheer|Quen'pillar) /.test(day))).toBe(true);
    const lit = (month: number, day: number) => moonPhases(exandria, d(836, month, day))[1]?.illumination ?? 0;
    expect(Math.min(lit(2, 22), lit(5, 26))).toBeGreaterThan(0.35);
    expect(lit(1, 17)).toBeLessThan(0.01);
  });

  it("begins with the year 0", () => {
    expect([1, 0, -1].map((year) => formatDate(exandria, d(year, 1, 1)))).toEqual(["Horisal 1, 1 PD", "Horisal 1, 0 PD", "Horisal 1, -1 PD"]);
  });
});
