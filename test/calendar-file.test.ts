import { describe, expect, it } from "vitest";
import { presets } from "../src/presets";
import { calendarFileName, calendarFromText, calendarToText } from "../src/settings/calendar-file";
import { usualLandscapes } from "../src/core/landscapes";
import { greyhawk } from "./greyhawk-campaign";

describe("a calendar in a file", () => {
  it("comes back the same, with everything that it has", () => {
    const override = { date: { year: 996, month: 2, day: 22 }, temperature: -14, sky: "blizzard", wind: "gale", reach: 3 } as const;
    const full = { ...structuredClone(greyhawk), weather: { enabled: true, seed: 7, overrides: [{ ...override }], landscapes: usualLandscapes(), trips: [] } };
    for (const calendar of [full, ...presets.map(({ create }) => create())]) expect(calendarFromText(calendarToText(calendar))).toEqual(calendar);
  });

  it("refuses a file that is something else, with a reason", () => {
    const invalid = "This file is not valid.";
    const texts = ["", "{", "5", "null", "[]", "{}", '{"calendar":{}}', '{"format":"other","version":1,"calendar":{}}', '{"format":"custom-calendars","version":1,"calendar":[]}'];
    for (const text of texts) expect(calendarFromText(text)).toBe(invalid);
    expect(calendarFromText('{"format":"custom-calendars","version":99,"calendar":{}}')).toMatch(/newer version/);
  });

  it("repairs a file that was edited by hand", () => {
    const calendar = calendarFromText('{"format":"custom-calendars","version":1,"calendar":{"name":"Mine","months":[{"name":"A","length":"long"}],"extra":1}}');
    expect(calendar).toMatchObject({ name: "Mine", months: [{ name: "A", length: 30 }], weekdays: [] });
    expect(calendar).not.toHaveProperty("extra");
  });

  it("gets a file name that every system allows", () => {
    expect(["Faerûn", "Dale: Reckoning / 5e?", " ..hidden. ", "???", ""].map(calendarFileName)).toEqual([
      "Faerûn.json",
      "Dale Reckoning 5e.json",
      "hidden.json",
      "Calendar.json",
      "Calendar.json",
    ]);
  });
});
