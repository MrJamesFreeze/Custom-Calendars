// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { usualLandscapes } from "../src/core/landscapes";
import { convertOldEvent } from "../src/core/old-events";
import { calendarFromText, calendarToText } from "../src/settings/calendar-file";
import { defaultSettings, normalizeCalendar, normalizeSettings } from "../src/settings/data";
import { FORMAT, isOldFormat, migrateCalendar, migrateSettings } from "../src/settings/migrate";
import { convertOldEvents } from "../src/events/note-events";
import { greyhawk } from "./greyhawk-campaign";

const { stories: _, ...withoutStories } = greyhawk;
const campaigns = [{ name: "Shadows", color: "#111111", icon: "swords" }, { name: "Harbor", color: "#222222" }];
/** The way 0.23.0 saved it. */
const old = { ...withoutStories, campaigns, weather: { enabled: true, seed: 7, overrides: [] } };

describe("settings of older versions", () => {
  it("become the current ones, with notes left for later", () => {
    const raw = { version: 1, calendars: [{ id: "a", calendar: old }], defaultCalendarId: "a", hiddenTags: ["secret"] };
    const settings = normalizeSettings(migrateSettings(raw));
    expect(settings).toMatchObject({ version: FORMAT, hiddenTags: ["secret"], oldNotes: true });
    expect(settings.calendars[0]?.calendar.stories).toEqual(campaigns);
    expect(settings.calendars[0]?.calendar).not.toHaveProperty("campaigns");
    expect(settings.calendars[0]?.calendar.weather).toEqual({ ...old.weather, landscapes: usualLandscapes(), trips: [] });
    expect(raw.calendars[0]?.calendar).toBe(old); // the original stays as it was
  });

  it("are converted only once, and never the ones of a new installation", () => {
    const current = migrateSettings({ version: 1, calendars: [] });
    expect(isOldFormat(current)).toBe(false);
    expect(migrateSettings(current)).toBe(current);
    for (const nothing of [null, undefined, "text", []]) expect(isOldFormat(nothing)).toBe(false);
    expect(normalizeSettings(migrateSettings(null))).toEqual(defaultSettings());
  });

  it("are not understood without the conversion", () => {
    expect(normalizeCalendar(old)?.stories).toEqual([]);
  });

  it("converts a moon that was always full in version 0.17.1", () => {
    const ruidus = { name: "Ruidus", cycle: 164, offset: 0, faceColor: "#a63d33", shadowColor: "#000000" };
    const load = (moon: object) => normalizeCalendar(migrateCalendar({ ...old, moons: [moon] }, 1))?.moons[0];
    expect(load({ ...ruidus, alwaysFull: true })).toEqual({ ...ruidus, phases: [{ name: "full", days: 164 }] });
    expect(load(ruidus)).toEqual(ruidus);
  });

  it("converts a month with 0 days from version 0.16.0", () => {
    const leap = { extraDays: 1, conditions: [{ every: 4, offset: 0 }] };
    const load = (month: object) => normalizeCalendar(migrateCalendar({ ...old, months: [month] }, 1))?.months[0];
    const shieldmeet = { name: "Shieldmeet", length: 1, appears: { conditions: leap.conditions }, outsideWeek: true };
    expect(load({ name: "Shieldmeet", length: 0, leap, outsideWeek: true })).toEqual(shieldmeet);
    expect(load({ ...shieldmeet, leap })).toEqual({ ...shieldmeet, leap });
    expect(load(shieldmeet)).toEqual(shieldmeet);
  });
});

describe("a calendar in a file of an older version", () => {
  it("is converted by the version of the file", () => {
    const text = (version: number): string => JSON.stringify({ format: "custom-calendars", version, calendar: old });
    expect(calendarFromText(text(1))).toMatchObject({ stories: campaigns, weather: { landscapes: usualLandscapes() } });
    expect(calendarFromText(text(FORMAT))).toMatchObject({ stories: [], weather: { landscapes: [] } });
    expect(calendarFromText(text(FORMAT + 1))).toMatch(/newer version/);
    expect(JSON.parse(calendarToText(greyhawk))).toMatchObject({ version: FORMAT });
  });
});

describe("events of older versions", () => {
  it("get the current keys in the same order and keep everything else", () => {
    const event = { date: { year: 1, month: 1, day: 1 }, campaign: "Shadows", calendar: "Greyhawk", mine: 5 };
    const converted = convertOldEvent(event);
    expect(Object.entries(converted!)).toEqual([["date", event.date], ["story", "Shadows"], ["calendar", "Greyhawk"], ["mine", 5]]);
    expect(convertOldEvent(converted)).toBeUndefined();
    expect(convertOldEvent({ ...event, story: "Harbor" })).toBeUndefined();
    for (const other of [null, "text", 5, [event]]) expect(convertOldEvent(other)).toBeUndefined();
  });

  it("are converted in a note, also a single one and next to broken ones", async () => {
    const convert = async (event: unknown): Promise<unknown> => {
      const frontmatter: Record<string, unknown> = { tags: ["session"], Event: event };
      const processFrontMatter = vi.fn((_file: unknown, change: (f: object) => void) => Promise.resolve(change(frontmatter)));
      await convertOldEvents({ fileManager: { processFrontMatter } } as never, {} as never, "event");
      return frontmatter;
    };
    expect(await convert({ campaign: "A" })).toEqual({ tags: ["session"], Event: [{ story: "A" }] });
    expect(await convert([{ campaign: "A" }, "broken", { story: "B" }])).toEqual({ tags: ["session"], Event: [{ story: "A" }, "broken", { story: "B" }] });
  });
});
