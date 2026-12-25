import { describe, expect, it } from "vitest";
import {
  calendarProblems,
  defaultSettings,
  getDefaultCalendar,
  normalizeCalendar,
  normalizeSettings,
  uniqueCalendarName,
  type CustomCalendarsSettings,
} from "../src/settings/data";
import { presets } from "../src/presets";
import { blankCalendar } from "../src/presets/blank";
import { formatDate, validateCalendar } from "../src/core/calendar";
import { gregorian } from "../src/presets/gregorian";
import { greyhawk } from "../src/fixtures/greyhawk";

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
  dayView: { moonInfo: "tooltip" },
  temperatureUnit: "fahrenheit",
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

  it("keeps the weather and drops days set by hand that make no sense", () => {
    const settings = withCalendars();
    const day = { date: { year: 996, month: 2, day: 22 }, temperature: -14, sky: "blizzard", wind: "gale", reach: 3 } as const;
    const weather = { enabled: true, seed: 7, overrides: [day, { ...day, date: { year: 996, month: 3, day: 1 }, from: day.date }] };
    const calendar = settings.calendars[0]!.calendar;
    calendar.weather = weather;
    calendar.seasons[0]!.weather = { low: 1, high: 9, precipitation: 50, overcast: 20, strongWind: 5 };
    expect(normalizeSettings(JSON.parse(JSON.stringify(settings)))).toEqual(settings);

    const broken = { ...calendar, weather: { enabled: 1, overrides: [day, { ...day, sky: "toString" }, { ...day, date: "today" }, 5] } };
    expect(normalizeCalendar(broken)?.weather).toEqual({ enabled: false, seed: 0, overrides: [day] });
    expect(normalizeCalendar(gregorian)).not.toHaveProperty("weather");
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
    expect(getDefaultCalendar(withCalendars())?.name).toBe("Gregorian");
    expect(getDefaultCalendar(defaultSettings())).toBeUndefined();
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
