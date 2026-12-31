import { describe, expect, it } from "vitest";
import { eventToYaml, formatEvent, formatRange } from "../src/core/event-format";
import { parseEntry } from "../src/core/event-parsing";
import type { EventEntry } from "../src/core/types";
import { greyhawk } from "./greyhawk-campaign";
import { gregorian } from "../src/presets/gregorian";
import { type CustomCalendarsSettings, defaultSettings } from "../src/settings/data";
import { allRenames, findRenames, renamedEntries, takeNames, withoutGroup } from "../src/settings/renames";

const d = (year: number, month: number, day: number) => ({ year, month, day });
const full: EventEntry = {
  date: d(996, 1, 4),
  end: d(996, 1, 5),
  name: "Mass",
  heading: "The Mass",
  category: "Miscellaneous Events",
  calendar: "Greyhawk",
  repeat: { every: 2, unit: "week", until: d(996, 16, 28) },
};

describe("eventToYaml", () => {
  it("round-trips through the parser", () => {
    for (const entry of [full, { date: d(-43, 3, 15) }, { date: d(1, 1, 1), repeat: { every: 1, unit: "year" as const, missing: "lastDay" as const } }]) {
      expect(parseEntry(eventToYaml(entry))).toEqual(entry);
    }
  });

  it("leaves out empty fields and keeps a stable order", () => {
    expect(Object.keys(eventToYaml(full))).toEqual(["date", "end", "name", "heading", "category", "calendar", "repeat"]);
    expect(eventToYaml({ date: d(1, 1, 1) })).toEqual({ date: d(1, 1, 1) });
  });

  it("keeps unknown keys of the edited event but drops cleared ones", () => {
    const original = { ...eventToYaml(full), location: "Niole Dra" };
    expect(eventToYaml({ date: d(996, 1, 6) }, original)).toEqual({ date: d(996, 1, 6), location: "Niole Dra" });
  });
});

describe("heading of an event", () => {
  it("can be copied from the note with the marks before it", () => {
    const heading = (value: unknown): unknown => {
      const entry = parseEntry({ date: d(996, 1, 1), heading: value });
      return typeof entry === "string" ? entry : entry.heading;
    };
    expect(["Bridge", " ## Bridge ", "#Bridge", 12, "##", "", null, undefined, [1]].map(heading)).toEqual([
      "Bridge",
      "Bridge",
      "Bridge",
      "12",
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe("formatting", () => {
  it("shortens ranges", () => {
    expect(formatRange(greyhawk, d(996, 2, 13))).toBe("Fireseek 13, CY 996");
    expect(formatRange(greyhawk, d(996, 2, 13), d(996, 2, 13))).toBe("Fireseek 13, CY 996");
    expect(formatRange(greyhawk, d(996, 2, 13), d(996, 2, 17))).toBe("Fireseek 13 – 17, CY 996");
    expect(formatRange(greyhawk, d(996, 2, 13), d(996, 3, 2))).toBe("Fireseek 13 – Readying 2, CY 996");
    expect(formatRange(gregorian, d(0, 12, 31), d(1, 1, 1))).toBe("December 31, 1 BC – January 1, 1 AD");
  });

  it("describes repetition", () => {
    expect(formatEvent(greyhawk, full)).toBe("Needfest 4 – 5, CY 996, every 2 weeks until Sunsebb 28, CY 996");
    expect(formatEvent(greyhawk, { date: d(1, 1, 4), repeat: { every: 1, unit: "year" } })).toBe("Needfest 4, CY 1, every year");
    const leapDay: EventEntry = { date: d(2024, 2, 29), repeat: { every: 1, unit: "year", missing: "lastDay" } };
    expect(formatEvent(gregorian, leapDay)).toBe("February 29, 2024 AD, every year, otherwise on the last day of the month");
  });
});

describe("renames", () => {
  const settings = (): CustomCalendarsSettings => ({
    version: 2,
    calendars: [
      { id: "a", calendar: structuredClone(greyhawk) },
      { id: "b", calendar: structuredClone(gregorian) },
    ],
    defaultCalendarId: "a",
    eventProperty: "event",
    eventFolder: "",
    calendarView: { eventsPerDay: 3 },
    dayView: { moonInfo: "beside", sessions: "all" },
    temperatureUnit: "celsius",
    hiddenTags: [],
    oldNotes: false,
  });

  it("finds nothing when only case or order changed, or something was added or deleted", () => {
    const s = settings();
    const before = takeNames(s);
    const cal = s.calendars[0]!.calendar;
    cal.name = "GREYHAWK";
    cal.categories = [...cal.categories.slice(1).reverse(), { name: "New", color: "#000000" }];
    expect(allRenames(findRenames(before, s))).toEqual([]);
  });

  it("rewrites calendars and categories, but not events without a calendar", () => {
    const s = settings();
    const before = takeNames(s);
    s.calendars[0]!.calendar.name = "Oerth";
    s.calendars[0]!.calendar.categories[1]!.name = "Holy days";
    const raw = [
      { date: d(996, 1, 1), calendar: "greyhawk", category: "Religious Holidays" },
      { date: d(996, 1, 1), category: "Religious Holidays" },
      "junk",
      { date: d(2026, 1, 1), calendar: "Gregorian", category: "Religious Holidays" },
      { date: d(996, 1, 1), calendar: "Greyhawk" },
    ];
    const result = renamedEntries(s, findRenames(before, s), raw);
    expect(result.map((r) => [r.index, r.entry.calendar, r.entry.category])).toEqual([
      [0, "Oerth", "Holy days"],
      [4, "Oerth", undefined],
    ]);
  });

  it("rewrites a story together with a category, and removes it", () => {
    const s = settings();
    const cal = s.calendars[0]!.calendar;
    cal.stories = [{ name: "Shadows", color: "#112233" }];
    const before = takeNames(s);
    cal.stories[0]!.name = "Long shadows";
    cal.categories[1]!.name = "Holy days";
    const session = { date: d(996, 1, 1), calendar: "Greyhawk", category: "Religious Holidays", story: "shadows" };
    const [renamed] = renamedEntries(s, findRenames(before, s), [session]);
    expect(renamed?.entry).toEqual({ ...session, category: "Holy days", story: "Long shadows" });
    const [removed] = withoutGroup(s, s.calendars[0]!, "story", "Shadows", [session]);
    expect(removed?.entry).toEqual({ date: session.date, calendar: "Greyhawk", category: "Religious Holidays" });
  });

  it("handles two calendars swapping names", () => {
    const s = settings();
    const before = takeNames(s);
    s.calendars[0]!.calendar.name = "Gregorian";
    s.calendars[1]!.calendar.name = "Greyhawk";
    const result = renamedEntries(s, findRenames(before, s), [
      { date: d(1, 1, 1), calendar: "Greyhawk" },
      { date: d(1, 1, 1), calendar: "Gregorian" },
    ]);
    expect(result.map((r) => r.entry.calendar)).toEqual(["Gregorian", "Greyhawk"]);
  });
});

describe("removing a category from notes", () => {
  it("keeps everything else and leaves other categories and calendars alone", () => {
    const calendar = structuredClone(greyhawk);
    const settings = { ...defaultSettings(), calendars: [{ id: "a", calendar }, { id: "b", calendar: { ...calendar, name: "Other" } }], defaultCalendarId: "a" };
    const raw = [
      { date: d(996, 1, 1), calendar: "Greyhawk", category: "Ghosts", name: "Haunting", repeat: { every: 1, unit: "year" } },
      { date: d(996, 1, 1), calendar: " greyhawk ", category: " ghosts " },
      "junk",
      { date: d(996, 1, 1), calendar: "Other", category: "Ghosts" },
      { date: d(996, 1, 1), calendar: "Greyhawk", category: "Religious Holidays" },
      { date: d(996, 1, 1), category: "Ghosts" },
    ];
    expect(withoutGroup(settings, settings.calendars[0]!, "category", "Ghosts", raw)).toEqual([
      { index: 0, entry: { date: d(996, 1, 1), calendar: "Greyhawk", name: "Haunting", repeat: { every: 1, unit: "year" } } },
      { index: 1, entry: { date: d(996, 1, 1), calendar: expect.stringMatching(/greyhawk/) as string } },
    ]);
  });
});
