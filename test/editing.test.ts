import { describe, expect, it } from "vitest";
import {
  addMonth,
  addWeekday,
  indexAfterMove,
  moveItem,
  moveMonth,
  moveWeekday,
  removeMonth,
  removeWeekday, shortName } from "../src/core/editing";
import { faerun } from "../src/presets/faerun";
import { makeCalendar } from "./helpers";

const season = (month: number, day: number) => ({ name: `S${month}-${day}`, color: "#000000", month, day });

describe("moving items", () => {
  it("tracks every item to its new position", () => {
    const items = ["a", "b", "c", "d", "e"];
    for (let from = 0; from < items.length; from++) {
      for (let to = 0; to < items.length; to++) {
        const moved = moveItem(items, from, to);
        items.forEach((item, index) => expect(moved[indexAfterMove(index, from, to)]).toBe(item));
      }
    }
  });

  it("ignores moves outside the list", () => {
    expect(moveItem(["a", "b"], 0, 5)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], -1, 1)).toEqual(["a", "b"]);
  });
});

describe("months", () => {
  it("moveMonth takes seasons and the current date along", () => {
    const cal = makeCalendar({ seasons: [season(1, 5), season(3, 2)], current: { year: 1, month: 2, day: 3 } });
    const moved = moveMonth(cal, 0, 2);
    expect(moved.months.map((m) => m.name)).toEqual(["B", "C", "A"]);
    expect(moved.seasons.map((s) => s.month)).toEqual([3, 2]);
    expect(moved.current.month).toBe(1);
  });

  it("does not change the original calendar", () => {
    const cal = makeCalendar({ seasons: [season(1, 5)] });
    moveMonth(cal, 0, 2);
    expect(cal.months.map((m) => m.name)).toEqual(["A", "B", "C"]);
    expect(cal.seasons[0]?.month).toBe(1);
  });

  it("removeMonth shifts references to later months", () => {
    const cal = makeCalendar({ seasons: [season(3, 4)], current: { year: 1, month: 3, day: 9 } });
    const result = removeMonth(cal, 0);
    expect(result.months.map((m) => m.name)).toEqual(["B", "C"]);
    expect(result.seasons[0]?.month).toBe(2);
    expect(result.current.month).toBe(2);
  });

  it("removeMonth keeps a season of the removed month, moved to the month that took its place", () => {
    const cal = makeCalendar({ seasons: [season(2, 20)] });
    const result = removeMonth(cal, 1);
    expect(result.seasons).toEqual([{ ...season(2, 20), month: 2, day: 20 }]); // the original C has 31 days
  });

  it("removeMonth clamps the day when the new month is shorter", () => {
    const cal = makeCalendar({ seasons: [season(3, 30)], current: { year: 1, month: 3, day: 31 } });
    const result = removeMonth(cal, 2); // month C disappears and B (28 days) takes its place
    expect(result.seasons[0]).toMatchObject({ month: 2, day: 28 });
    expect(result.current).toMatchObject({ month: 2, day: 28 });
  });

  it("removeMonth never moves anything to a month that exists only in some years", () => {
    const cal = { ...faerun, seasons: [season(10, 1)], current: { year: 1493, month: 10, day: 1 } };
    const result = removeMonth(cal, 9); // Shieldmeet takes the place of Midsummer
    expect(result.current).toEqual({ year: 1493, month: 11, day: 1 });
    expect(result.seasons[0]).toMatchObject({ month: 11, day: 1 });
  });

  it("refuses to remove the last month", () => {
    const cal = makeCalendar({ months: [{ name: "Only", length: 10 }] });
    expect(removeMonth(cal, 0)).toBe(cal);
  });

  it("addMonth appends a month waiting for its name", () => {
    expect(addMonth(makeCalendar()).months.at(-1)).toEqual({ name: "", length: 30 });
  });
});

describe("weekdays", () => {
  it("moveWeekday keeps the first weekday on the same day", () => {
    const cal = makeCalendar({ firstWeekday: 0 });
    const moved = moveWeekday(cal, 0, 4);
    expect(moved.weekdays[4]?.name).toBe("One");
    expect(moved.firstWeekday).toBe(4);
  });

  it("removeWeekday shifts or clamps the first weekday", () => {
    expect(removeWeekday(makeCalendar({ firstWeekday: 2 }), 0).firstWeekday).toBe(1);
    expect(removeWeekday(makeCalendar({ firstWeekday: 2 }), 4).firstWeekday).toBe(2);
    expect(removeWeekday(makeCalendar({ firstWeekday: 4 }), 4).firstWeekday).toBe(3);
  });

  it("refuses to remove the last weekday", () => {
    const cal = makeCalendar({ weekdays: [{ name: "Only", abbr: "Onl" }] });
    expect(removeWeekday(cal, 0)).toBe(cal);
  });

  it("addWeekday appends a weekday waiting for its name", () => {
    expect(addWeekday(makeCalendar()).weekdays.at(-1)).toEqual({ name: "", abbr: "" });
  });

  it("suggests a short name", () => {
    expect(shortName("Starday")).toBe("Sta");
    expect(shortName(" Čtvrtek ")).toBe("Čtv");
    expect(shortName("Day 12")).toBe("D12");
    expect(shortName("7")).toBe("7");
    expect(shortName("")).toBe("");
  });
});
