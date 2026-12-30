import { describe, expect, it } from "vitest";
import {
  calendarProblems,
  defaultSettings,
  findEntry,
  normalizeCalendar,
  normalizeSettings,
  uniqueCalendarName,
  type CustomCalendarsSettings,
} from "../src/settings/data";
import { presets } from "../src/presets";
import { blankCalendar } from "../src/presets/blank";
import { formatDate, validateCalendar } from "../src/core/calendar";
import { moonName, seasonName, weekdayName } from "../src/core/names";
import { gregorian } from "../src/presets/gregorian";
import { usualLandscapes } from "../src/core/landscapes";
import { findGroup, isUnknownGroup } from "../src/core/groups";
import { greyhawk } from "./greyhawk-campaign";

const withCalendars = (): CustomCalendarsSettings => ({
  version: 1,
  calendars: [
    { id: "a", calendar: structuredClone(greyhawk) },
    { id: "b", calendar: structuredClone(gregorian) },
  ],
  defaultCalendarId: "b",
  eventProperty: "event",
  eventFolder: "",
  calendarView: { eventsPerDay: 5 },
  dayView: { moonInfo: "tooltip", sessions: "current" },
  temperatureUnit: "fahrenheit",
  hiddenTags: ["session"],
});

describe("loading settings", () => {
  it("falls back to defaults for missing or broken data", () => {
    for (const raw of [undefined, null, "text", 42, [], {}, { calendars: "nope" }]) {
      expect(normalizeSettings(raw)).toEqual(defaultSettings());
    }
  });

  it("round-trips real calendars through JSON without loss", () => {
    const original = withCalendars();
    const loaded = normalizeSettings(JSON.parse(JSON.stringify(original)));
    expect(loaded).toEqual(original);
  });

  it("shows the phases next to the moons unless the settings say otherwise", () => {
    const moonInfo = (dayView: unknown): string => normalizeSettings({ dayView }).dayView.moonInfo;
    expect(moonInfo({ moonInfo: "tooltip" })).toBe("tooltip");
    for (const broken of [undefined, "tooltip", {}, { moonInfo: "elsewhere" }]) expect(moonInfo(broken)).toBe("beside");
  });

  it("keeps the number of events per day within its limits", () => {
    const eventsPerDay = (value: unknown): number =>
      normalizeSettings({ calendarView: { eventsPerDay: value } }).calendarView.eventsPerDay;
    expect([5, 0, 99, 2.4, "5", undefined, Number.NaN].map(eventsPerDay)).toEqual([5, 1, 10, 2, 3, 3, 3]);
  });

  it("keeps custom phases of a moon, and converts one that was always full in version 0.17.1", () => {
    const load = (moon: unknown) => normalizeCalendar({ ...structuredClone(greyhawk), moons: [moon] })?.moons[0];
    const ruidus = { name: "Ruidus", cycle: 164, offset: 0, faceColor: "#a63d33", shadowColor: "#000000" };
    const phases = [{ name: "new", days: 3 }, { name: "full", days: 2 }];
    expect(load({ ...ruidus, phases: [...phases, { name: "blue", days: 1 }] })).toEqual({ ...ruidus, cycle: 5, phases });
    expect(load({ ...ruidus, alwaysFull: true })).toEqual({ ...ruidus, phases: [{ name: "full", days: 164 }] });
    expect(load({ ...ruidus, phases: [] })).toEqual(ruidus);
  });

  it("keeps an era without year 0", () => {
    expect(normalizeCalendar(greyhawk)?.eras).toEqual(greyhawk.eras);
    expect(greyhawk.eras[0]?.yearZero).toBe(false);
  });

  it("keeps years of a month, and converts a month with 0 days from version 0.16.0", () => {
    const conditions = [{ every: 4, offset: 0 }];
    const load = (month: unknown) => normalizeCalendar({ ...structuredClone(greyhawk), months: [{ name: "A", length: 30 }, month] })?.months[1];
    const shieldmeet = { name: "Shieldmeet", length: 1, appears: { conditions }, outsideWeek: true };
    expect(load({ name: "Shieldmeet", length: 0, leap: { extraDays: 1, conditions }, outsideWeek: true })).toEqual(shieldmeet);
    expect(load(shieldmeet)).toEqual(shieldmeet);
    const both = { ...shieldmeet, leap: { extraDays: 1, conditions } };
    expect(load(both)).toEqual(both);
  });

  it("keeps months outside the week", () => {
    const months = [{ name: "A", length: 30 }, { name: "Feast", length: 1, outsideWeek: true }];
    expect(normalizeCalendar({ ...structuredClone(greyhawk), months })?.months).toEqual(months);
  });

  it("keeps the weather and drops days set by hand that make no sense", () => {
    const settings = withCalendars();
    const day = { date: { year: 996, month: 2, day: 22 }, temperature: -14, sky: "blizzard", wind: "gale", reach: 3 } as const;
    const weather = { enabled: true, seed: 7, overrides: [day, { ...day, date: { year: 996, month: 3, day: 1 }, from: day.date }], landscapes: [], trips: [] };
    const calendar = settings.calendars[0]!.calendar;
    calendar.weather = weather;
    calendar.seasons[0]!.weather = { low: 1, high: 9, precipitation: 50, overcast: 20, strongWind: 5 };
    expect(normalizeSettings(JSON.parse(JSON.stringify(settings)))).toEqual(settings);

    const broken = { ...calendar, weather: { enabled: 1, overrides: [day, { ...day, sky: "toString" }, { ...day, date: "today" }, 5] } };
    expect(normalizeCalendar(broken)?.weather).toEqual({ enabled: false, seed: 0, overrides: [day], landscapes: usualLandscapes(), trips: [] });
    expect(normalizeCalendar(gregorian)).not.toHaveProperty("weather");
  });

  it("drops categories that events could not refer to", () => {
    const categories = ["Battles", "", " battles ", "Travel"].map((name) => ({ name, color: "#112233" }));
    const calendar = normalizeCalendar({ ...greyhawk, categories })!;
    expect(calendar.categories.map((c) => c.name)).toEqual(["Battles", "Travel"]);
  });

  it("keeps the icon of a category and drops nonsense", () => {
    const icons = ["swords", "", 5, undefined];
    const categories = icons.map((icon, i) => ({ name: `Category ${i}`, color: "#112233", icon }));
    expect(normalizeCalendar({ ...greyhawk, categories })?.categories.map((c) => c.icon)).toEqual(["swords", undefined, undefined, undefined]);
  });

  it("reads hidden tags from an older or damaged file", () => {
    expect(normalizeSettings({}).hiddenTags).toEqual([]);
    expect(normalizeSettings({ hiddenTags: "session" }).hiddenTags).toEqual([]);
    expect(normalizeSettings({ hiddenTags: ["session", "", 5] }).hiddenTags).toEqual(["session"]);
  });

  it("recognizes a category that the calendar does not have", () => {
    expect(findGroup(greyhawk, "category", "religious holidays ")?.name).toBe("Religious Holidays");
    expect(findGroup({ ...greyhawk, categories: [{ name: "", color: "#112233" }] }, "category", undefined)).toBeUndefined();
    expect(["Religious Holidays", "RELIGIOUS HOLIDAYS", undefined, "", "Ghosts"].map((c) => isUnknownGroup(greyhawk, "category", c))).toEqual([
      false, false, false, false, true,
    ]);
  });

  it("calls items without a name by their position", () => {
    const unnamed = { ...greyhawk, seasons: greyhawk.seasons.map((s) => ({ ...s, name: " " })), moons: [{ ...greyhawk.moons[0]!, name: "" }] };
    expect(seasonName(unnamed, unnamed.seasons[1]!)).toBe("Season 2");
    expect(moonName(unnamed, 0)).toBe("Moon 1");
    expect(weekdayName(greyhawk, 0)).toBe("Starday");
  });

  it("keeps leap rules with their conditions", () => {
    const loaded = normalizeSettings(JSON.parse(JSON.stringify(withCalendars())));
    const february = loaded.calendars[1]?.calendar.months[1];
    expect(february?.leap?.conditions).toEqual([
      { every: 4, offset: 0 },
      { every: 100, offset: 0, exclude: true },
      { every: 400, offset: 0 },
    ]);
  });

  it("replaces bad values with fallbacks and drops unknown fields", () => {
    const calendar = normalizeCalendar({
      name: 42,
      weekdays: [{ name: "Monday" }, "junk", { abbr: "X" }],
      months: [{ name: "A", length: "long" }, null],
      moons: [{ name: "M", cycle: Number.NaN }],
      extra: "ignored",
    });
    expect(calendar?.name).toBe("Calendar");
    expect(calendar?.weekdays).toEqual([
      { name: "Monday", abbr: "" },
      { name: "", abbr: "X" },
    ]);
    expect(calendar?.months).toEqual([{ name: "A", length: 30 }]);
    expect(calendar?.moons[0]?.cycle).toBe(28);
    expect(calendar).not.toHaveProperty("extra");
  });

  it("returns nothing for something that is not a calendar", () => {
    expect(normalizeCalendar("x")).toBeUndefined();
    expect(normalizeCalendar([])).toBeUndefined();
  });

  it("skips entries without a calendar and repairs duplicate or missing ids", () => {
    const raw = {
      calendars: [
        { id: "x", calendar: blankCalendar("One") },
        { id: "x", calendar: blankCalendar("Two") },
        { calendar: blankCalendar("Three") },
        { id: "y" },
      ],
      defaultCalendarId: "missing",
    };
    const loaded = normalizeSettings(raw);
    expect(loaded.calendars.map((c) => c.calendar.name)).toEqual(["One", "Two", "Three"]);
    expect(new Set(loaded.calendars.map((c) => c.id)).size).toBe(3);
    expect(loaded.defaultCalendarId).toBe("x"); // a default that does not exist is replaced by the first calendar
  });

  it("finds the default calendar", () => {
    const settings = withCalendars();
    expect(findEntry(settings, settings.defaultCalendarId)?.calendar.name).toBe("Gregorian");
    expect(findEntry(defaultSettings(), null)).toBeUndefined();
  });
});

describe("calendar names and problems", () => {
  it("creates unique names", () => {
    const settings = withCalendars();
    expect(uniqueCalendarName(settings, "Fantasy")).toBe("Fantasy");
    expect(uniqueCalendarName(settings, "greyhawk")).toBe("greyhawk 2");
    settings.calendars.push({ id: "c", calendar: blankCalendar("greyhawk 2") });
    expect(uniqueCalendarName(settings, "Greyhawk")).toBe("Greyhawk 3");
  });

  it("reports a name that another calendar already uses", () => {
    const settings = withCalendars();
    const second = settings.calendars[1]!;
    second.calendar.name = " GREYHAWK ";
    expect(calendarProblems(settings, second)[0]).toMatch(/already uses this name/);
  });

  it("reports nothing for valid calendars", () => {
    const settings = withCalendars();
    for (const entry of settings.calendars) expect(calendarProblems(settings, entry)).toEqual([]);
  });

  it("the blank preset is a valid calendar", () => {
    for (const preset of presets) expect(validateCalendar(preset.create())).toEqual([]);
    const blank = blankCalendar("Test");
    expect(validateCalendar(blank)).toEqual([]);
    // Only the required things, one of each.
    expect([blank.weekdays, blank.months, blank.eras].map((items) => items.length)).toEqual([1, 1, 1]);
    expect([blank.seasons, blank.moons, blank.categories].flat()).toEqual([]);
    expect(formatDate(blank, blank.current)).toBe("Month 1, Year 1");
  });
});
