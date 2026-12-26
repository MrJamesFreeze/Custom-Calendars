import { describe, expect, it } from "vitest";
import { compareDates, monthLength, toOrdinal } from "../src/core/calendar";
import { parseEvents } from "../src/core/event-parsing";
import { eventsByDay } from "../src/core/events";
import { buildMonth, buildWeek, sameWeekday, shiftMonth, shiftWeek, weekRange } from "../src/core/month";
import type { EventEntry } from "../src/core/types";
import { greyhawk } from "./greyhawk-campaign";
import { faerun } from "../src/presets/faerun";
import { gregorian } from "../src/presets/gregorian";
import { eventOccursOn, makeCalendar } from "./helpers";

const d = (year: number, month: number, day: number) => ({ year, month, day });

describe("parseEvents", () => {
  it("reads a full entry", () => {
    const raw = [
      {
        date: d(996, 1, 4),
        end: d(996, 1, 5),
        calendar: "Greyhawk",
        name: "The Mass of Knowledge",
        category: "Miscellaneous Events",
        repeat: { every: 1, unit: "week", until: d(996, 16, 28) },
      },
    ];
    expect(parseEvents(raw)).toEqual({ entries: [{ index: 0, entry: raw[0] }], problems: [] });
  });

  it("accepts a single object, numbers in quotes and plural units", () => {
    const { entries, problems } = parseEvents({
      date: { year: "996", month: "3", day: 11 },
      name: 1984,
      repeat: { unit: "Years" },
    });
    expect(problems).toEqual([]);
    expect(entries.map((e) => e.entry)).toEqual([{ date: d(996, 3, 11), name: "1984", repeat: { every: 1, unit: "year" } }]);
  });

  it("treats a missing property as no events", () => {
    for (const raw of [undefined, null, "", []]) expect(parseEvents(raw)).toEqual({ entries: [], problems: [] });
  });

  it("reports broken entries and keeps the good ones", () => {
    const { entries, problems } = parseEvents([
      "2026-12-25",
      { name: "No date" },
      { date: { year: 996, month: "Readying", day: 1 } },
      { date: d(996, 1, 1), repeat: { every: 0, unit: "day" } },
      { date: d(996, 1, 1), repeat: { every: 1, unit: "fortnight" } },
      { date: d(996, 1, 1), end: 5 },
      { date: d(996, 1, 1) },
    ]);
    expect(entries).toEqual([{ index: 6, entry: { date: d(996, 1, 1) } }]);
    expect(problems).toHaveLength(6);
  });
});

describe("eventsByDay", () => {
  it("agrees with eventOccursOn for every kind of event and month", () => {
    const entries: EventEntry[] = [
      { date: d(1, 1, 31) },
      { date: d(1, 1, 25), end: d(2, 2, 5) },
      { date: d(1, 1, 30), end: d(1, 2, 2), repeat: { every: 1, unit: "month" } },
      { date: d(1, 2, 3), repeat: { every: 4, unit: "day", until: d(2, 1, 15) } },
      { date: d(1, 1, 2), repeat: { every: 3, unit: "week" } },
      { date: d(-1, 3, 31), repeat: { every: 2, unit: "year" } },
    ];
    const cal = makeCalendar();
    const events = entries.map((entry) => ({ entry }));
    for (let year = -2; year <= 4; year++) {
      for (let month = 1; month <= 3; month++) {
        const days = eventsByDay(cal, events, year, month);
        expect(days).toHaveLength(monthLength(cal, year, month));
        days.forEach((list, i) => {
          const expected = events.filter((e) => eventOccursOn(cal, e.entry, d(year, month, i + 1)));
          expect(list).toEqual(expected);
        });
      }
    }
  });
});

describe("buildMonth", () => {
  it("matches the Calendarium screenshot of Readying 996", () => {
    const glory = { entry: { date: d(1, 3, 11), repeat: { every: 1, unit: "year" as const } }, id: "glory" };
    const mass = { entry: { date: d(996, 1, 4), repeat: { every: 1, unit: "week" as const } }, id: "mass" };
    const weeks = buildMonth(greyhawk, [glory, mass], 996, 3);
    const cells = weeks.flat();
    expect(weeks).toHaveLength(4);
    expect(cells.filter((c) => c && c.events.length > 0).map((c) => c?.date.day)).toEqual([4, 11, 18, 25]);
    expect(cells[10]?.events.map((e) => e.id)).toEqual(["glory", "mass"]);
    expect(cells.slice(0, 4).map((c) => c?.season?.name)).toEqual(["Winter", "Winter", "Winter", "Spring"]);
    expect(cells[10]?.label).toBe("Readying 11, CY 996");
    expect(cells.some((c) => c?.isCurrent)).toBe(false);
  });

  it("marks the current date once", () => {
    const current = buildMonth(greyhawk, [], 996, 2).flat().filter((c) => c?.isCurrent);
    expect(current.map((c) => c?.date.day)).toEqual([19]);
  });

  it("leaves gaps where the week does not start with the month", () => {
    const weeks = buildMonth(gregorian, [], 2026, 12); // December 1, 2026 is a Tuesday
    expect(weeks[0]?.slice(0, 3).map((c) => c?.date.day)).toEqual([undefined, undefined, 1]);
  });
});

describe("shiftMonth", () => {
  it("moves across years in both directions, including before year 1", () => {
    expect(shiftMonth(gregorian, 2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(gregorian, 1, 1, -1)).toEqual({ year: 0, month: 12 });
    expect(shiftMonth(gregorian, 0, 1, -1)).toEqual({ year: -1, month: 12 });
    expect(shiftMonth(greyhawk, 996, 16, 17)).toEqual({ year: 998, month: 1 });
  });

  it("skips a month that does not exist that year", () => {
    expect(shiftMonth(faerun, 1492, 10, 1)).toEqual({ year: 1492, month: 11 });
    expect(shiftMonth(faerun, 1493, 10, 1)).toEqual({ year: 1493, month: 12 });
    expect(shiftMonth(faerun, 1493, 12, -1)).toEqual({ year: 1493, month: 10 });
  });
});

describe("weeks", () => {
  /** Weeks run on, and two days between the months do not belong to them. */
  const interrupted = makeCalendar({ months: [{ name: "A", length: 31 }, { name: "Feast", length: 2, outsideWeek: true }, { name: "B", length: 28 }] });
  const days = (cal: typeof gregorian, date: ReturnType<typeof d>) => buildWeek(cal, [], date).map((c) => c?.date.day);

  it("crosses months and years when weeks run on", () => {
    // December 31, 2026 is a Thursday and the week starts on Sunday.
    expect(days(gregorian, d(2026, 12, 31))).toEqual([27, 28, 29, 30, 31, 1, 2]);
    expect(weekRange(gregorian, d(2027, 1, 1))).toEqual({ first: d(2026, 12, 27), last: d(2027, 1, 2) });
  });

  it("stays in its month when weeks restart", () => {
    expect(days(greyhawk, d(996, 2, 19))).toEqual([15, 16, 17, 18, 19, 20, 21]);
    const cal = makeCalendar({ weekRestartsEachMonth: true }); // months of 31, 28 and 31 days, a week of 5
    expect(days(cal, d(1, 1, 31))).toEqual([31, undefined, undefined, undefined, undefined]);
    expect(days(cal, d(1, 2, 27))).toEqual([26, 27, 28, undefined, undefined]);
  });

  it("end before days outside the week and go on after them", () => {
    expect(days(interrupted, d(1, 1, 31))).toEqual([31, undefined, undefined, undefined, undefined]);
    expect(days(interrupted, d(1, 2, 2))).toEqual([1, 2, undefined, undefined, undefined]);
    expect(days(interrupted, d(1, 3, 1))).toEqual([undefined, 1, 2, 3, 4]);
  });

  it("moves to the same weekday over days outside the week", () => {
    expect(sameWeekday(interrupted, d(1, 1, 29), 1)).toEqual(d(1, 3, 3));
    expect(sameWeekday(interrupted, d(1, 3, 3), -1)).toEqual(d(1, 1, 29));
    expect([sameWeekday(interrupted, d(1, 2, 1), 1), sameWeekday(interrupted, d(1, 2, 1), -1)]).toEqual([d(1, 3, 1), d(1, 1, 31)]);
    expect(sameWeekday(greyhawk, d(996, 2, 27), 1)).toEqual(d(996, 3, 6));
  });

  it("is a row of the month grid", () => {
    for (const cal of [greyhawk, makeCalendar({ weekRestartsEachMonth: true, firstWeekday: 2 })]) {
      for (const week of buildMonth(cal, [], 3, 2)) {
        const day = week.find((c) => c !== null)?.date;
        expect(day && buildWeek(cal, [], day)).toEqual(week);
      }
    }
  });

  it("turns through all days without a gap, there and back", () => {
    for (const cal of [gregorian, greyhawk, makeCalendar({ weekRestartsEachMonth: true }), faerun, interrupted]) {
      let date = d(-1, 1, 1);
      for (let i = 0; i < 200; i++) {
        const next = shiftWeek(cal, date, 1);
        const [week, following] = [weekRange(cal, date), weekRange(cal, next)];
        expect(toOrdinal(cal, following.first)).toBe(toOrdinal(cal, week.last) + 1);
        expect(compareDates(weekRange(cal, shiftWeek(cal, next, -1)).first, week.first)).toBe(0);
        date = next;
      }
    }
  });

  it("collects events from both months of a week", () => {
    const events = [{ entry: { date: d(2026, 12, 30), end: d(2027, 1, 1) } }];
    expect(buildWeek(gregorian, events, d(2027, 1, 2)).map((c) => c?.events.length)).toEqual([0, 0, 0, 1, 1, 1, 0]);
  });
});
