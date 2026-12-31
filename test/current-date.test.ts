// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CalDate, CalendarDef, EventEntry } from "../src/core/types";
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
  callback?: () => void;
  checkCallback?: (checking: boolean) => boolean;
  editorCallback?: (editor: { replaceSelection: (text: string) => void }) => void;
}

const calendar = (id: string, def: CalendarDef, current: CalDate): CalendarEntry => ({ id, calendar: { ...structuredClone(def), current } });
const greyhawkOn = (year: number, month: number, day: number): CalendarEntry => calendar("greyhawk", greyhawk, { year, month, day });
const gregorianOn = (year: number, month: number, day: number): CalendarEntry => calendar("gregorian", gregorian, { year, month, day });

/** The commands with a small replacement of the plugin. The first calendar is the default one. */
function setUp(...calendars: CalendarEntry[]) {
  const commands = new Map<string, Command>();
  const events: { entry: EventEntry; file: { basename: string; path: string }; index: number }[] = [];
  const openLinkText = vi.fn();
  let calendarsChanged = (): void => undefined;
  const plugin = {
    app: { workspace: { openLinkText }, metadataCache: { getFileCache: () => ({ headings: [{ heading: "Tavern" }] }) } },
    eventIndex: { getAll: () => events },
    settings: { ...defaultSettings(), calendars, defaultCalendarId: calendars[0]?.id ?? null },
    state: { getSelected: (entry: CalendarEntry) => entry.calendar.current, select: vi.fn(), onCalendarsChanged: (callback: () => void) => (calendarsChanged = callback) },
    registerEvent: vi.fn(),
    requestSave: vi.fn(),
    addCommand: (command: Command) => commands.set(command.id, command),
    removeCommand: (id: string) => commands.delete(id),
  };
  addCurrentDateCommands(plugin as never);

  let written = "";
  const editor = { replaceSelection: (text: string) => (written = text) };
  /** Runs a command, or only finds out whether Obsidian would offer it. */
  const call = (id: string, checking: boolean): boolean => {
    const command = commands.get(id);
    if (command === undefined) throw new Error(`Missing command ${id}`);
    if (command.checkCallback !== undefined) return command.checkCallback(checking);
    if (!checking) {
      command.callback?.();
      command.editorCallback?.(editor);
    }
    return true;
  };
  const changeCalendars = (changed: CalendarEntry[]): void => {
    plugin.settings.calendars = changed;
    calendarsChanged();
  };
  return { plugin, changeCalendars, events, openLinkText, commands, run: (id: string) => call(id, false), isOffered: (id: string) => call(id, true), written: () => written };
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

  it("changes the current story, or says that there is none", () => {
    const entry = greyhawkOn(996, 2, 19);
    const { plugin, run } = setUp(entry);
    run("change-current-story-default-calendar");
    expect(openedModals).toHaveLength(0);
    expect(notices()).toEqual(["Greyhawk has no stories yet"]);

    entry.calendar.stories = [{ name: "Shadows", color: "#111111" }, { name: "Harbor", color: "#222222" }];
    const window = () => openedModals.at(-1) as unknown as FuzzySuggestModal<object>;
    const choose = (index: number): void => {
      run("change-current-story-default-calendar");
      window().onChooseItem(window().getItems()[index]!);
    };
    choose(1);
    expect(window().getItems().map((item) => window().getItemText(item))).toEqual(["Shadows", "Harbor", "No story"]);
    expect(entry.calendar.stories.map(({ current }) => current)).toEqual([undefined, true]);
    expect(notices()).toEqual(["Greyhawk: Harbor"]);
    choose(2);
    expect(entry.calendar.stories.map(({ current }) => current)).toEqual([undefined, undefined]);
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

  it("moves the current date by several days, also back", () => {
    const entry = greyhawkOn(996, 2, 19);
    const { run } = setUp(entry);
    const field = (value: string): void => {
      run("move-current-date-default-calendar");
      const input = openedModals.at(-1)!.contentEl.querySelector("input")!;
      input.value = value;
      input.dispatchEvent(new Event("input"));
    };
    const press = (): void => created.flatMap((s) => s.components).filter((c): c is ButtonComponent => c instanceof ButtonComponent && c.text === "Move").at(-1)!.click();
    field("12");
    expect(created.at(-2)?.descText).toBe("To Readying 3, CY 996. A negative number goes back.");
    press();
    expect(entry.calendar.current).toEqual({ year: 996, month: 3, day: 3 });
    field("-3");
    press();
    expect(entry.calendar.current).toEqual({ year: 996, month: 2, day: 28 });
    field("1.5");
    press();
    expect(entry.calendar.current.day).toBe(28);
  });

  it("opens the last session of the current story by the date in the story", () => {
    const entry = greyhawkOn(996, 2, 19);
    entry.calendar.stories = [{ name: "Shadows", color: "#111111", current: true }, { name: "Harbor", color: "#222222" }];
    const { events, openLinkText, run } = setUp(entry);
    const add = (basename: string, day: number, story: string | undefined, heading?: string): void => {
      const event: EventEntry = { date: { year: 996, month: 2, day }, ...(story === undefined ? {} : { story }), ...(heading === undefined ? {} : { heading }) };
      events.push({ entry: event, file: { basename, path: `${basename}.md` }, index: 0 });
    };
    const opened = (): unknown => {
      run("open-last-session-default-calendar");
      return openLinkText.mock.calls.at(-1)?.[0];
    };
    add("Not yet", 20, "Shadows");
    add("Feast", 18, undefined);
    add("Ghosts", 19, "Harbor");
    expect(opened()).toBeUndefined();
    expect(notices()).toEqual(["Shadows has no session until Fireseek 19, CY 996"]);

    // Daily notes: two evenings that continue on the same day of the story, and a prequel played after them.
    add("2026-12-20", 15, "shadows", "Tavern");
    add("2026-12-13", 15, "Shadows");
    add("2026-12-28", 3, "Shadows");
    expect(opened()).toBe("2026-12-20.md#Tavern");
    delete entry.calendar.stories[0]!.current;
    expect(opened()).toBe("Ghosts.md");
  });

  it("goes to the current date without changing anything", () => {
    const entry = greyhawkOn(996, 2, 19);
    const { plugin, run } = setUp(entry);
    run("go-to-current-date-default-calendar");
    expect(plugin.state.select).toHaveBeenCalledExactlyOnceWith(entry, entry.calendar.current);
    expect(plugin.requestSave).not.toHaveBeenCalled();
  });

  it("writes the weather with the place, and sets it by hand", () => {
    const entry = greyhawkOn(996, 2, 19);
    const { plugin, run, written } = setUp(entry);
    const legs = [{ landscape: "Desert", travel: 0, stay: 1 }];
    const weather = newWeather(1);
    entry.calendar.weather = { ...weather, trips: [{ start: entry.calendar.current, legs, back: 2 }] };
    const day = { date: entry.calendar.current, temperature: 14, sky: "partlyCloudy", wind: "calm", reach: 0, landscape: "Desert" } as const;
    entry.calendar.weather.overrides = [day, { ...day, date: { year: 996, month: 2, day: 22 } }].map(({ landscape, ...rest }, i) => (i === 0 ? { ...rest, landscape } : rest));
    const write = (): string => {
      run("insert-weather-default-calendar");
      return written().replaceAll("\u00a0", " ");
    };
    expect(write()).toBe("Fireseek 19, 14 °C, partly cloudy, Desert");
    entry.calendar.current = { year: 996, month: 2, day: 20 };
    expect(write()).toMatch(/^Fireseek 20, .+, To default weather, day 1 of 2$/);
    entry.calendar.current = { year: 996, month: 2, day: 22 };
    expect(write()).toBe("Fireseek 22, 14 °C, partly cloudy");

    run("set-weather-default-calendar");
    created.flatMap((s) => s.components).filter((c): c is ButtonComponent => c instanceof ButtonComponent && c.text === "Save").at(-1)!.click();
    expect(entry.calendar.weather.overrides).toHaveLength(2);
    expect(plugin.requestSave).toHaveBeenCalledTimes(1);

    entry.calendar.seasons = [];
    run("set-weather-default-calendar");
    expect(notices()).toEqual(["Greyhawk has no weather, because it has no seasons yet"]);
  });

  it("shows or hides sessions of other stories in the day view", () => {
    const entry = greyhawkOn(996, 2, 19);
    const { plugin, run, isOffered } = setUp(entry);
    expect(isOffered("toggle-other-stories")).toBe(false);
    entry.calendar.stories = [{ name: "Shadows", color: "#111111" }];
    run("toggle-other-stories");
    expect(plugin.settings.dayView.sessions).toBe("current");
    run("toggle-other-stories");
    expect(plugin.settings.dayView.sessions).toBe("all");
    expect(notices()).toEqual(["Day view: sessions of all stories"]);
  });

  it("has every command once with a single calendar, and twice with more of them", () => {
    const stories = [{ name: "Shadows", color: "#111111" }];
    const first = calendar("greyhawk", { ...greyhawk, stories }, { year: 996, month: 2, day: 19 });
    const { plugin, commands, isOffered, changeCalendars } = setUp(first);
    const ids = [...commands.keys()].filter((id) => id.endsWith("-calendar") && id !== "change-default-calendar");
    const names = (): string[] => [...commands.values()].map(({ name }) => name).filter((name) => name.startsWith("Set current date"));
    expect(ids).toHaveLength(12);
    expect(ids.every((id) => id.endsWith("-default-calendar"))).toBe(true);
    expect(names()).toEqual(["Set current date"]);
    expect(isOffered("change-default-calendar")).toBe(false);

    const second = gregorianOn(2026, 1, 1);
    changeCalendars([first, second]);
    expect(names()).toEqual(["Set current date (default calendar)", "Set current date (choose calendar)"]);
    expect(commands.size).toBe(26);
    expect([...commands.keys()].every(isOffered)).toBe(true);

    // The same ids as before, because Obsidian remembers hotkeys by them.
    changeCalendars([second]);
    expect(names()).toEqual(["Set current date"]);
    expect([...commands.keys()].filter((id) => ids.includes(id))).toEqual(ids);
    expect(commands.size).toBe(14);

    const before = [...commands.values()];
    changeCalendars([second]); // any other change of calendars
    expect([...commands.values()].every((command, i) => command === before[i])).toBe(true);
    expect(plugin.requestSave).not.toHaveBeenCalled();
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
