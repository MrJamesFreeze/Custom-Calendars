import { describe, expect, it } from "vitest";
import { eventOccursOn, eventProblems } from "../src/core/events";
import type { EventEntry } from "../src/core/types";
import { greyhawk } from "../src/fixtures/greyhawk";
import { makeCalendar } from "./helpers";

const on = (entry: EventEntry, year: number, month: number, day: number, cal = greyhawk) =>
  eventOccursOn(cal, entry, { year, month, day });

describe("one-off events", () => {
  const entry: EventEntry = { date: { year: 996, month: 3, day: 10 }, end: { year: 996, month: 3, day: 12 } };

  it("cover every day of the span", () => {
    expect(on(entry, 996, 3, 9)).toBe(false);
    expect(on(entry, 996, 3, 10)).toBe(true);
    expect(on(entry, 996, 3, 11)).toBe(true);
    expect(on(entry, 996, 3, 12)).toBe(true);
    expect(on(entry, 996, 3, 13)).toBe(false);
  });

  it("do not repeat in other years", () => {
    expect(on(entry, 997, 3, 11)).toBe(false);
  });
});

describe("yearly events (Winter Solstice, Needfest 4)", () => {
  const solstice: EventEntry = {
    date: { year: 1, month: 1, day: 4 },
    repeat: { every: 1, unit: "year" },
  };

  it("occur on the same day every year", () => {
    expect(on(solstice, 1, 1, 4)).toBe(true);
    expect(on(solstice, 996, 1, 4)).toBe(true);
    expect(on(solstice, 996, 1, 5)).toBe(false);
    expect(on(solstice, 996, 2, 4)).toBe(false);
  });

  it("support longer intervals", () => {
    const everyThird: EventEntry = { date: { year: 10, month: 3, day: 11 }, repeat: { every: 3, unit: "year" } };
    expect(on(everyThird, 10, 3, 11)).toBe(true);
    expect(on(everyThird, 13, 3, 11)).toBe(true);
    expect(on(everyThird, 12, 3, 11)).toBe(false);
    expect(on(everyThird, 7, 3, 11)).toBe(false); // before the start
  });
});

describe("weekly events (The Mass of Knowledge)", () => {
  // One entry instead of four: every 7 days from Needfest 4, 996, until the end of the year.
  const mass: EventEntry = {
    date: { year: 996, month: 1, day: 4 },
    repeat: { every: 1, unit: "week", until: { year: 996, month: 16, day: 28 } },
  };

  it("replaces the four separate Calendarium events", () => {
    for (const month of [2, 3, 6, 16]) {
      for (const day of [4, 11, 18, 25]) expect(on(mass, 996, month, day)).toBe(true);
    }
    expect(on(mass, 996, 1, 4)).toBe(true); // the fourth day exists even in the seven-day Needfest
    expect(on(mass, 996, 5, 4)).toBe(true); // Growfest
  });

  it("does not occur on other days", () => {
    expect(on(mass, 996, 3, 5)).toBe(false);
    expect(on(mass, 996, 2, 1)).toBe(false);
  });

  it("stops after the end date", () => {
    expect(on(mass, 997, 1, 4)).toBe(false);
  });

  it("does not occur before the start", () => {
    expect(on(mass, 995, 16, 25)).toBe(false);
  });
});

describe("repeat units", () => {
  const cal = makeCalendar(); // 5-day week, months of 31/28/31 days

  it("uses the calendar's week length for weeks", () => {
    const entry: EventEntry = { date: { year: 1, month: 1, day: 1 }, repeat: { every: 1, unit: "week" } };
    expect(on(entry, 1, 1, 6, cal)).toBe(true);
    expect(on(entry, 1, 1, 7, cal)).toBe(false);
    expect(on(entry, 1, 1, 11, cal)).toBe(true);
  });

  it("repeats every N days across months", () => {
    const entry: EventEntry = { date: { year: 1, month: 1, day: 1 }, repeat: { every: 10, unit: "day" } };
    expect(on(entry, 1, 1, 11, cal)).toBe(true);
    expect(on(entry, 1, 2, 10, cal)).toBe(true); // day 10 of month B is day 40 from the start (40 is a multiple of ten)
    expect(on(entry, 1, 2, 9, cal)).toBe(false);
  });

  it("shortens a monthly day that does not exist to the last day of the month", () => {
    const entry: EventEntry = { date: { year: 1, month: 1, day: 31 }, repeat: { every: 1, unit: "month" } };
    expect(on(entry, 1, 2, 28, cal)).toBe(true); // B has only 28 days
    expect(on(entry, 1, 2, 27, cal)).toBe(false);
    expect(on(entry, 1, 3, 31, cal)).toBe(true);
    expect(on(entry, 2, 1, 31, cal)).toBe(true); // continues into the next year
  });

  it("repeats every other month", () => {
    const entry: EventEntry = { date: { year: 1, month: 1, day: 5 }, repeat: { every: 2, unit: "month" } };
    expect(on(entry, 1, 1, 5, cal)).toBe(true);
    expect(on(entry, 1, 2, 5, cal)).toBe(false);
    expect(on(entry, 1, 3, 5, cal)).toBe(true);
    expect(on(entry, 2, 2, 5, cal)).toBe(true); // year 2, month 2 is exactly 4 months after the start, that is two intervals
  });

  it("covers a multi-day span on each repetition", () => {
    const entry: EventEntry = {
      date: { year: 1, month: 1, day: 10 },
      end: { year: 1, month: 1, day: 12 },
      repeat: { every: 1, unit: "month" },
    };
    expect(on(entry, 1, 2, 11, cal)).toBe(true);
    expect(on(entry, 1, 2, 13, cal)).toBe(false);
  });
});

describe("validation", () => {
  it("rejects an end before the start", () => {
    const entry: EventEntry = { date: { year: 996, month: 3, day: 11 }, end: { year: 996, month: 3, day: 10 } };
    expect(eventProblems(greyhawk, entry)).not.toEqual([]);
    expect(() => on(entry, 996, 3, 11)).toThrow(RangeError);
  });

  it("rejects dates that do not exist in the calendar", () => {
    expect(eventProblems(greyhawk, { date: { year: 996, month: 1, day: 8 } })).not.toEqual([]);
  });

  it("rejects a repeat interval below 1", () => {
    const entry: EventEntry = { date: { year: 996, month: 3, day: 11 }, repeat: { every: 0, unit: "day" } };
    expect(eventProblems(greyhawk, entry)).not.toEqual([]);
  });

  it("rejects a day-based event that is longer than its repeat interval", () => {
    const entry: EventEntry = {
      date: { year: 996, month: 3, day: 1 },
      end: { year: 996, month: 3, day: 10 },
      repeat: { every: 7, unit: "day" },
    };
    expect(eventProblems(greyhawk, entry)).not.toEqual([]);
  });

  it("accepts a valid entry", () => {
    expect(eventProblems(greyhawk, { date: { year: 996, month: 3, day: 11 } })).toEqual([]);
  });
});
