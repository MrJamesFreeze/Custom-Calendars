import { describe, expect, it } from "vitest";
import { seasonAt } from "../src/core/seasons";
import { greyhawk } from "../src/fixtures/greyhawk";
import { makeCalendar } from "./helpers";

const nameAt = (month: number, day: number) => seasonAt(greyhawk, { year: 996, month, day })?.name;

describe("seasons", () => {
  it("changes the seasons of the Greyhawk preset on the 4th, not on the 1st", () => {
    expect(nameAt(3, 3)).toBe("Winter"); // cyan line above days 1 to 3
    expect(nameAt(3, 4)).toBe("Spring"); // green from the fourth
    expect(nameAt(5, 4)).toBe("Low Summer");
    expect(nameAt(9, 4)).toBe("High Summer");
    expect(nameAt(13, 4)).toBe("Autumn");
    expect(nameAt(16, 4)).toBe("Winter");
  });

  it("wraps winter around the end of the year with a single entry", () => {
    expect(nameAt(16, 28)).toBe("Winter");
    expect(nameAt(1, 1)).toBe("Winter");
    expect(nameAt(2, 28)).toBe("Winter");
  });

  it("returns undefined without seasons", () => {
    expect(seasonAt(makeCalendar(), { year: 1, month: 1, day: 1 })).toBeUndefined();
  });

  it("does not depend on the order seasons are listed in", () => {
    const shuffled = { ...greyhawk, seasons: [...greyhawk.seasons].reverse() };
    expect(seasonAt(shuffled, { year: 996, month: 6, day: 1 })?.name).toBe("Low Summer");
  });
});
