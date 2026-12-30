import { describe, expect, it } from "vitest";
import { eventToYaml } from "../src/core/event-format";
import { parseEntry } from "../src/core/event-parsing";
import { byCampaign, isSession, lookOf } from "../src/core/groups";
import { buildMonth, buildWeek } from "../src/core/month";
import type { EventEntry } from "../src/core/types";
import { normalizeCalendar } from "../src/settings/data";
import { greyhawk } from "./greyhawk-campaign";

describe("sessions of campaigns", () => {
  const cal = {
    ...greyhawk,
    campaigns: [
      { name: "Shadows", color: "#111111", icon: "swords" },
      { name: "Harbor", color: "#222222" },
    ],
  };
  const event = (id: string, first: number, last: number, campaign?: string): { id: string; entry: EventEntry } => ({
    id,
    entry: { date: { year: 996, month: 2, day: first }, end: { year: 996, month: 2, day: last }, ...(campaign === undefined ? {} : { campaign }) },
  });
  const events = [event("feast", 3, 3), event("s2", 3, 5, "harbor"), event("s1", 1, 3, " SHADOWS "), event("s0", 3, 3, "Shadows")];

  it("is an event with a campaign, which survives writing to the note and back", () => {
    const entry = parseEntry({ date: { year: 1, month: 1, day: 1 }, campaign: " Shadows " }) as EventEntry;
    expect(entry.campaign).toBe("Shadows");
    expect(isSession(entry)).toBe(true);
    expect(parseEntry(eventToYaml(entry))).toEqual(entry);
    expect(isSession({ date: entry.date, category: "Battles" })).toBe(false);
  });

  it("is kept apart from other events of the day, in a month and in a week", () => {
    const month = buildMonth(cal, events, 996, 2).flat();
    const week = buildWeek(cal, events, { year: 996, month: 2, day: 3 });
    for (const cell of [month[2], week[2]]) {
      expect(cell?.events.map(({ id }) => id)).toEqual(["feast"]);
      expect(cell?.sessions.map(({ id }) => id)).toEqual(["s2", "s1", "s0"]);
    }
    expect(month[4]?.sessions.map(({ id }) => id)).toEqual(["s2"]);
  });

  it("is grouped by campaigns in the order of the settings, an unknown one is last", () => {
    const groups = byCampaign(cal, [event("ghost", 1, 1, "Ghosts"), ...events.filter(({ entry }) => isSession(entry))]);
    expect(groups.map(({ name, sessions }) => [name, sessions.map(({ id }) => id).join()])).toEqual([
      ["Shadows", "s1,s0"],
      ["Harbor", "s2"],
      ["Ghosts", "ghost"],
    ]);
  });

  it("has the current campaign first, wherever it is in the settings", () => {
    const [shadows, harbor] = cal.campaigns;
    const current = { ...cal, campaigns: [shadows!, { ...harbor!, current: true }] };
    const names = (sessions: typeof events): string[] => byCampaign(current, sessions).map(({ name }) => name);
    expect(names([event("ghost", 1, 1, "Ghosts"), ...events.filter(({ entry }) => isSession(entry))])).toEqual(["Harbor", "Shadows", "Ghosts"]);
  });

  it("looks like its campaign, not like its category", () => {
    const date = { year: 996, month: 2, day: 1 };
    expect(lookOf(cal, { date, category: "Religious Holidays", campaign: "shadows" })).toBe(cal.campaigns[0]);
    expect(lookOf(cal, { date, category: "Religious Holidays", campaign: "Ghosts" })).toBeUndefined();
    expect(lookOf(cal, { date, category: "Religious Holidays" })?.name).toBe("Religious Holidays");
  });

  it("loads campaigns, and none from an older file", () => {
    expect(normalizeCalendar(JSON.parse(JSON.stringify(cal)))?.campaigns).toEqual(cal.campaigns);
    expect(normalizeCalendar({ ...cal, campaigns: undefined })?.campaigns).toEqual([]);
    expect(normalizeCalendar({ ...cal, campaigns: [{ name: "" }, { name: "A" }, { name: "a" }, 5] })?.campaigns.map(({ name }) => name)).toEqual(["A"]);
  });
});
