import { describe, expect, it } from "vitest";
import { addDays, dayOfYear, formatDate, weekdayIndex } from "../src/core/calendar";
import { moonPhase } from "../src/core/moons";
import { seasonAt } from "../src/core/seasons";
import { faerun } from "../src/presets/faerun";

const d = (year: number, month: number, day: number) => ({ year, month, day });
const moon = faerun.moons[0]!;

describe("Calendar of Harptos", () => {
  it("has a full moon on the first day of every leap year", () => {
    for (let year = -8; year <= 1600; year += 4) {
      expect(moonPhase(faerun, moon, d(year, 1, 1))).toMatchObject({ name: "full" });
    }
    expect(moonPhase(faerun, moon, d(1493, 1, 1)).name).not.toBe("full");
  });

  // From the table of phases by Wizards of the Coast, which counts a festival as the last day of the month before it.
  it("has new and full moons on the same days of 1492 as the official table", () => {
    const phase = (month: string, day: number) => {
      const first = d(1492, faerun.months.findIndex(({ name }) => name === month) + 1, 1);
      return moonPhase(faerun, moon, addDays(faerun, first, day - 1)).name;
    };
    const newMoons = { Hammer: 16, Alturiak: 15, Ches: 16, Tarsakh: 16, Mirtul: 15, Kythorn: 16, Flamerule: 16, Eleasis: 15, Eleint: 15, Marpenoth: 15, Uktar: 15, Nightal: 15 };
    for (const [month, day] of Object.entries(newMoons)) expect([month, phase(month, day)]).toEqual([month, "new"]);
    // After Midwinter, Greengrass and Shieldmeet, the table has the full moon a day later than the length of the cycle allows.
    const fullMoons = { Hammer: 1, Tarsakh: 1, Kythorn: 1, Flamerule: 1, Alturiak: 30, Eleasis: 30, Eleint: 30, Marpenoth: 30, Uktar: 30, Nightal: 30 };
    for (const [month, day] of Object.entries(fullMoons)) expect([month, phase(month, day)]).toEqual([month, "full"]);
  });

  it("has the festivals between months, outside of tendays", () => {
    const nextTo = (month: number) => [-1, 0, 1].map((shift) => formatDate(faerun, addDays(faerun, d(1493, month, 1), shift)));
    expect(nextTo(2)).toEqual(["Hammer 30, 1493 DR", "Midwinter 1, 1493 DR", "Alturiak 1, 1493 DR"]);
    expect(nextTo(10)).toEqual(["Flamerule 30, 1493 DR", "Midsummer 1, 1493 DR", "Eleasis 1, 1493 DR"]);
    faerun.months.forEach((month, i) => {
      const isFestival = month.length < 30;
      expect(weekdayIndex(faerun, isFestival ? d(1492, i + 1, 1) : d(1493, i + 1, 30))).toBe(isFestival ? undefined : 9);
    });
    expect([dayOfYear(faerun, d(1492, 18, 30)), dayOfYear(faerun, d(1493, 18, 30))]).toEqual([366, 365]);
  });

  it("changes seasons on equinoxes and solstices", () => {
    const at = (month: number, day: number) => seasonAt(faerun, d(1492, month, day))?.name;
    expect([at(4, 18), at(4, 19), at(8, 20), at(13, 21), at(18, 20), at(1, 1)]).toEqual(["Winter", "Spring", "Summer", "Autumn", "Winter", "Winter"]);
  });

  it("writes years before 1 DR as negative ones", () => {
    expect([formatDate(faerun, d(0, 11, 1)), formatDate(faerun, d(-74, 1, 1))]).toEqual(["Shieldmeet 1, 0 DR", "Hammer 1, -74 DR"]);
  });
});
