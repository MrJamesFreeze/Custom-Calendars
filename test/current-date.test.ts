// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CalDate, CalendarDef } from "../src/core/types";
import { newWeather } from "../src/core/landscapes";
import { addCurrentDateCommands } from "../src/current-date";
import { gregorian } from "../src/presets/gregorian";
import { type CalendarEntry, defaultSettings } from "../src/settings/data";
import { greyhawk } from "./greyhawk-campaign";
import { ButtonComponent, type FuzzySuggestModal, created, notices, openedModals } from "./mocks/obsidian";

interface Command {
  id: string;
  name: string;
  hotkeys?: unknown;
  checkCallback?: (checking: boolean) => boolean;
  editorCheckCallback?: (checking: boolean, editor: { replaceSelection: (text: string) => void }) => boolean;
}

const calendar = (id: string, def: CalendarDef, current: CalDate): CalendarEntry => ({ id, calendar: { ...structuredClone(def), current } });
const greyhawkOn = (year: number, month: number, day: number): CalendarEntry => calendar("greyhawk", greyhawk, { year, month, day });
const gregorianOn = (year: number, month: number, day: number): CalendarEntry => calendar("gregorian", gregorian, { year, month, day });

/** The commands with a small replacement of the plugin. The first calendar is the default one. */
function setUp(...calendars: CalendarEntry[]) {
  const commands = new Map<string, Command>();
  const plugin = {
    settings: { ...defaultSettings(), calendars, defaultCalendarId: calendars[0]?.id ?? null },
    state: { getSelected: (entry: CalendarEntry) => entry.calendar.current },
    requestSave: vi.fn(),
    addCommand: (command: Command) => commands.set(command.id, command),
  };
  addCurrentDateCommands(plugin as never);

  let written = "";
  const editor = { replaceSelection: (text: string) => (written = text) };
  /** Runs a command, or only finds out whether Obsidian would offer it. */
  const call = (id: string, checking: boolean): boolean => {
    const command = commands.get(id);
    if (command === undefined) throw new Error(`Missing command ${id}`);
    return command.checkCallback?.(checking) ?? command.editorCheckCallback?.(checking, editor) ?? false;
  };
  return { plugin, commands, run: (id: string) => call(id, false), isOffered: (id: string) => call(id, true), written: () => written };
}

/** The window with calendars that was opened last. */
const picker = () => openedModals.at(-1) as unknown as FuzzySuggestModal<CalendarEntry>;

describe("commands for the current date", () => {
  beforeEach(() => {
    document.body.replaceChildren();
    openedModals.length = 0;
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("moves the default calendar right away, shows the new day and saves it", () => {
    const entry = greyhawkOn(996, 2, 19);
    const other = gregorianOn(2026, 1, 1);
    const { plugin, run } = setUp(entry, other);
    run("next-day-default-calendar");
    expect(openedModals).toHaveLength(0);
    expect(entry.calendar.current).toEqual({ year: 996, month: 2, day: 20 });
    expect(other.calendar.current).toEqual({ year: 2026, month: 1, day: 1 });
    expect(plugin.requestSave).toHaveBeenCalledExactlyOnceWith({ entry, date: entry.calendar.current });
    run("previous-day-default-calendar");
    expect(entry.calendar.current).toEqual({ year: 996, month: 2, day: 19 });
  });

  it("moves another calendar only after it is chosen", () => {
    const entry = greyhawkOn(996, 2, 19);
    const other = gregorianOn(2026, 1, 1);
    const { plugin, run } = setUp(entry, other);
    run("previous-day-chosen-calendar");
    expect(picker().getItems().map((item) => picker().getItemText(item))).toEqual(["Greyhawk", "Gregorian"]);
    expect(plugin.requestSave).not.toHaveBeenCalled();
    picker().onChooseItem(other);
    expect(other.calendar.current).toEqual({ year: 2025, month: 12, day: 31 });
    expect(entry.calendar.current).toEqual({ year: 996, month: 2, day: 19 });
  });

  it("crosses the end of a year in both directions", () => {
    const entry = greyhawkOn(996, 1, 1);
    const { run } = setUp(entry);
    run("previous-day-default-calendar");
    expect(entry.calendar.current.year).toBe(995);
    run("next-day-default-calendar");
    expect(entry.calendar.current).toEqual({ year: 996, month: 1, day: 1 });
  });

  it("goes through a leap day only in a leap year", () => {
    const entry = gregorianOn(2028, 2, 28);
    const { run } = setUp(entry);
    run("next-day-default-calendar");
    expect(entry.calendar.current).toEqual({ year: 2028, month: 2, day: 29 });
    entry.calendar.current = { year: 2027, month: 2, day: 28 };
    run("next-day-default-calendar");
    expect(entry.calendar.current).toEqual({ year: 2027, month: 3, day: 1 });
  });

  it("sets the date from a window", () => {
    const entry = greyhawkOn(996, 2, 19);
    const { plugin, run } = setUp(entry);
    run("set-current-date-default-calendar");
    const modal = openedModals.at(-1);
    expect(modal?.title).toBe("Set current date of Greyhawk");
    const day = modal?.contentEl.querySelector("input");
    if (day == null) throw new Error("Missing the field with the day");
    day.value = "25";
    day.dispatchEvent(new Event("input"));
    expect(plugin.requestSave).not.toHaveBeenCalled();
    created.at(-1)?.components.find((component) => component instanceof ButtonComponent)?.click();
    expect(entry.calendar.current).toEqual({ year: 996, month: 2, day: 25 });
    expect(plugin.requestSave).toHaveBeenCalledOnce();
  });

  it("inserts the date as text", () => {
    const other = gregorianOn(2026, 1, 1);
    const { run, written } = setUp(greyhawkOn(996, 2, 19), other);
    run("insert-current-date-default-calendar");
    expect(written()).toBe("Fireseek 19, CY 996");
    run("insert-current-date-chosen-calendar");
    picker().onChooseItem(other);
    expect(written()).toContain("January 1, ");
  });

  it("changes the default calendar, so the other commands follow", () => {
    const entry = greyhawkOn(996, 2, 19);
    const other = gregorianOn(2026, 1, 1);
    const { plugin, run } = setUp(entry, other);
    run("change-default-calendar");
    picker().onChooseItem(other);
    expect(plugin.settings.defaultCalendarId).toBe("gregorian");
    expect(plugin.requestSave).toHaveBeenCalledExactlyOnceWith({ entry: other, date: other.calendar.current });
    expect(notices()).toEqual(["Default calendar: Gregorian"]);
    run("next-day-default-calendar");
    expect(other.calendar.current.day).toBe(2);
    expect(entry.calendar.current.day).toBe(19);
  });

  it("changes the current campaign, or says that there is none", () => {
    const entry = greyhawkOn(996, 2, 19);
    const { plugin, run } = setUp(entry);
    run("change-current-campaign-default-calendar");
    expect(openedModals).toHaveLength(0);
    expect(notices()).toEqual(["Greyhawk has no campaigns yet"]);

    entry.calendar.campaigns = [{ name: "Shadows", color: "#111111" }, { name: "Harbor", color: "#222222" }];
    const window = () => openedModals.at(-1) as unknown as FuzzySuggestModal<object>;
    const choose = (index: number): void => {
      run("change-current-campaign-default-calendar");
      window().onChooseItem(window().getItems()[index]!);
    };
    choose(1);
    expect(window().getItems().map((item) => window().getItemText(item))).toEqual(["Shadows", "Harbor", "No campaign"]);
    expect(entry.calendar.campaigns.map(({ current }) => current)).toEqual([undefined, true]);
    expect(notices()).toEqual(["Greyhawk: Harbor"]);
    choose(2);
    expect(entry.calendar.campaigns.map(({ current }) => current)).toEqual([undefined, undefined]);
    expect(plugin.requestSave).toHaveBeenCalledTimes(2);
  });

  it("moves the party on the current date, once the weather is on", () => {
    const entry = greyhawkOn(996, 2, 19);
    const { plugin, run } = setUp(entry);
    for (const id of ["change-landscape-default-calendar", "plan-trip-default-calendar"]) run(id);
    expect(openedModals).toHaveLength(0);
    expect(notices()).toEqual(["Turn on the weather of Greyhawk in the settings first"]);

    const weather = newWeather(1);
    entry.calendar.weather = weather;
    run("change-landscape-default-calendar");
    const window = openedModals.at(-1) as unknown as FuzzySuggestModal<object>;
    const items = window.getItems();
    expect(items.slice(0, 2).map((item) => window.getItemText(item))).toEqual(["Default weather", "Desert"]);
    window.onChooseItem(items[1]!);
    expect(weather.trips).toEqual([{ start: entry.calendar.current, legs: [{ landscape: "Desert", travel: 0 }], back: 0 }]);
    expect(plugin.requestSave).toHaveBeenCalledExactlyOnceWith({ entry, date: entry.calendar.current });
    expect(notices()).toEqual(["Greyhawk: Desert from Fireseek 19, CY 996"]);

    run("plan-trip-default-calendar"); // the party is already on a trip, so this is the window for changing it
    expect(created.flatMap((s) => s.components).some((c) => c instanceof ButtonComponent && c.text === "Delete trip")).toBe(true);
  });

  it("shows or hides sessions of other campaigns in the day view", () => {
    const entry = greyhawkOn(996, 2, 19);
    const { plugin, run, isOffered } = setUp(entry);
    expect(isOffered("toggle-other-campaigns")).toBe(false);
    entry.calendar.campaigns = [{ name: "Shadows", color: "#111111" }];
    run("toggle-other-campaigns");
    expect(plugin.settings.dayView.sessions).toBe("current");
    run("toggle-other-campaigns");
    expect(plugin.settings.dayView.sessions).toBe("all");
    expect(notices()).toEqual(["Day view: sessions of all campaigns"]);
  });

  it("offers a choice of a calendar only when there is more than one", () => {
    const one = setUp(greyhawkOn(996, 2, 19));
    const offered = [...one.commands.keys()].filter(one.isOffered);
    expect(offered).toEqual([
      "next-day-default-calendar",
      "previous-day-default-calendar",
      "set-current-date-default-calendar",
      "change-landscape-default-calendar",
      "plan-trip-default-calendar",
      "change-current-campaign-default-calendar",
      "insert-current-date-default-calendar",
    ]);
    const campaigns = [{ name: "Shadows", color: "#111111" }];
    const two = setUp(calendar("greyhawk", { ...greyhawk, campaigns }, { year: 996, month: 2, day: 19 }), gregorianOn(2026, 1, 1));
    expect([...two.commands.keys()].every(two.isOffered)).toBe(true);
    expect(two.commands.size).toBe(16);
    expect(two.plugin.requestSave).not.toHaveBeenCalled();
  });

  it("announces the date in one message that disappears after the last move", () => {
    const { run } = setUp(greyhawkOn(996, 2, 19));
    run("next-day-default-calendar");
    vi.advanceTimersByTime(3000);
    run("next-day-default-calendar");
    vi.advanceTimersByTime(3000);
    expect(notices()).toEqual(["Greyhawk: Fireseek 21, CY 996"]);
    vi.advanceTimersByTime(3000);
    expect(notices()).toEqual([]);
    run("next-day-default-calendar");
    expect(notices()).toEqual(["Greyhawk: Fireseek 22, CY 996"]);
  });

  it("explains what to do when there is no calendar, or the calendar has a problem", () => {
    for (const calendars of [[], [greyhawkOn(996, 2, 99)]]) {
      document.body.replaceChildren();
      const { plugin, run, written } = setUp(...calendars);
      run("next-day-default-calendar");
      run("insert-current-date-default-calendar");
      expect(written()).toBe("");
      expect(plugin.requestSave).not.toHaveBeenCalled();
      expect(notices()).toHaveLength(2);
    }
  });

  it("leaves the hotkeys to the user", () => {
    const { commands } = setUp();
    expect([...commands.values()].every(({ hotkeys }) => hotkeys === undefined)).toBe(true);
  });
});
