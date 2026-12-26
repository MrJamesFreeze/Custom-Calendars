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

  it("has Catha with a cycle, and Ruidus always full", () => {
    const phases = Array.from({ length: 328 }, (_, i) => moonPhases(exandria, addDays(exandria, d(836, 1, 1), i)));
    expect(phases.every(([, ruidus]) => ruidus?.name === "full" && ruidus.illumination === 1)).toBe(true);
    const full = phases.flatMap(([catha], i) => (catha?.name === "full" ? [i] : []));
    // Half of 33 days is between two days, so both are called full.
    expect(new Set(full.slice(1).map((day, i) => day - full[i]!))).toEqual(new Set([1, 32]));
  });

  it("begins with the year 0", () => {
    expect([1, 0, -1].map((year) => formatDate(exandria, d(year, 1, 1)))).toEqual(["Horisal 1, 1 PD", "Horisal 1, 0 PD", "Horisal 1, -1 PD"]);
  });
});
