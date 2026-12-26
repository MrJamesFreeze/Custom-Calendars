// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { collectEvents } from "../src/events/collect-events";
import { gregorian } from "../src/presets/gregorian";
import { defaultSettings } from "../src/settings/data";
import { greyhawk } from "./greyhawk-campaign";

describe("events from notes", () => {
  const settings = {
    ...defaultSettings(),
    calendars: [
      { id: "a", calendar: structuredClone(greyhawk) },
      { id: "b", calendar: structuredClone(gregorian) },
    ],
    defaultCalendarId: "a",
  };
  const date = { year: 996, month: 2, day: 19 };
  const event = [
    { date, name: "Named", calendar: "greyhawk" },
    { date, name: "Homeless" },
    { date, name: "Lost", calendar: "Mystara" },
  ];
  const file = { basename: "Note", path: "Note.md" };
  const app = { metadataCache: { getFileCache: () => ({ frontmatter: { event } }) } };
  const collect = (index: number) => collectEvents(app as never, settings, settings.calendars[index]!, [file as never]);

  it("shows an event only in the calendar that it names, not in the default one", () => {
    expect(collect(0).events.map(({ name }) => name)).toEqual(["Named"]);
    expect(collect(1).events).toEqual([]);
  });

  it("explains why an event is not shown", () => {
    expect(collect(0).issues.map(({ problem }) => problem)).toEqual(["The event has no calendar.", 'There is no calendar named "Mystara".']);
  });
});
