// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { greyhawk } from "./greyhawk-campaign";
import { newWeather } from "../src/core/landscapes";
import type { Trip } from "../src/core/types";
import { gregorian } from "../src/presets/gregorian";
import { type CustomCalendarsSettings, defaultSettings } from "../src/settings/data";
import { calendarToText } from "../src/settings/calendar-file";
import { CustomCalendarsSettingTab } from "../src/settings/tab";
import { TripModal } from "../src/views/trip-modal";
import {
  App,
  ButtonComponent,
  type Definition,
  ExtraButtonComponent,
  Setting,
  ToggleComponent,
  created,
  notices,
  openedModals,
} from "./mocks/obsidian";

// Checks that the description of the settings is complete and that edits really change the data. Runs on a mock of Obsidian
// (test/mocks/obsidian.ts), so it verifies the logic, not the look.

function twoCalendars(): CustomCalendarsSettings {
  return {
    version: 1,
    calendars: [
      { id: "a", calendar: structuredClone(greyhawk) },
      { id: "b", calendar: structuredClone(gregorian) },
    ],
    defaultCalendarId: "b",
    eventProperty: "event",
    eventFolder: "",
    calendarView: { eventsPerDay: 3 },
    dayView: { moonInfo: "beside", sessions: "all" },
    temperatureUnit: "celsius",
    hiddenTags: [],
  };
}

function must<T>(value: T | undefined | null, what = "value"): T {
  if (value === undefined || value === null) throw new Error(`Missing ${what}`);
  return value;
}

function open(settings: CustomCalendarsSettings = twoCalendars()) {
  const events: { entry: { category?: string } }[] = [];
  const plugin = { settings, eventIndex: { getAll: () => events, onChange: vi.fn() }, registerEvent: vi.fn(), requestSave: vi.fn(), saveNow: vi.fn(() => Promise.resolve()), settingsClosed: vi.fn() };
  const tab = new CustomCalendarsSettingTab(new App() as never, plugin as never);
  tab.update();

  const root = (): Definition[] => (tab as unknown as { settingItems: Definition[] }).settingItems;
  const calendars = (): Definition => must(root().find((d) => d.heading === "Calendars"));
  const moreOptions = (): Definition[] => must(root().find((d) => d.name === "More options")?.items);
  /** The page of a calendar, or one of its subpages. */
  const pages = (): Definition[] => (calendars().items ?? []).filter((d) => d.type === "page");
  const page = (index: number, name?: string): Definition => {
    const calendar = must(pages()[index], "calendar page");
    // Some items are directly on the page, the subpages are in a group with a heading.
    const items = calendar.items?.flatMap((d) => (d.type === "group" ? (d.items ?? []) : [d]));
    return name === undefined ? calendar : must(items?.find((d) => d.name === name), name);
  };
  const list = (index: number, name: string): Definition => must(page(index, name).items?.find((d) => d.type === "list"), "list");
  /** Draws one row of a list and returns its fields by label. */
  const row = (index: number, name: string, item: number) => render(must(list(index, name).items?.[item], "row"));
  const cal = (index: number) => must(settings.calendars[index]).calendar;
  return { tab, plugin, events, settings, root, moreOptions, calendars, pages, page, list, row, cal };
}

function render(definition: Definition) {
  const setting = new Setting(document.createElement("div"));
  must(definition.render, "render")(setting, { listEl: document.createElement("div") });
  const field = (label: string) => must(fieldsIn(setting.controlEl, label)[0], label);
  return { setting, field };
}

/** Draws the rows of calendars the way Obsidian does and lets the plugin add the buttons. Records which pages were opened. */
async function drawCalendars(t: ReturnType<typeof open>): Promise<{ listEl: HTMLElement; openedPages: (string | undefined)[] }> {
  const listEl = document.createElement("div");
  const openedPages: (string | undefined)[] = [];
  for (const page of t.pages()) {
    const row = listEl.appendChild(document.createElement("div"));
    row.addEventListener("click", (event) => {
      if (event.target === row) openedPages.push(page.name);
    });
    row.className = "mod-navigable";
    row.appendChild(document.createElement("div")).className = "setting-item-control";
  }
  const buttons = must(t.calendars().items?.at(-1));
  must(buttons.render)(new Setting(document.createElement("div")), { listEl });
  await Promise.resolve();
  return { listEl, openedPages };
}

/** Draws the rows of calendars and clicks one of their buttons. */
async function clickCalendarButton(t: ReturnType<typeof open>, index: number, tooltip: string): Promise<void> {
  const { listEl } = await drawCalendars(t);
  must(listEl.children[index]?.querySelector<HTMLElement>(`[aria-label="${tooltip}"]`), tooltip).click();
}

/** Fields with the given label. */
function fieldsIn(el: HTMLElement, label: string): (HTMLInputElement | HTMLSelectElement)[] {
  return [...el.querySelectorAll<HTMLLabelElement>("label")]
    .filter((l) => l.querySelector("span")?.textContent === label)
    .flatMap((l) => [...l.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")]);
}

/** Imitates the user: types a value into a field. Components in the mock remember their element. */
const typeInto = (el: HTMLInputElement | HTMLSelectElement, value: string): void => {
  el.value = value;
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input"));
};

/** Descriptions of all rows in a window. */
const descriptions = (el: HTMLElement): string[] => created.filter((s) => el.contains(s.settingEl)).map((s) => s.descText);

const toggles = (el: HTMLElement): ToggleComponent[] =>
  created
    .filter((s) => el.contains(s.settingEl))
    .flatMap((s) => s.components)
    .filter((c): c is ToggleComponent => c instanceof ToggleComponent);

/** The rows of the window with ready-made calendars. */
const presetRows = (): Setting[] => {
  const modal = must(openedModals.at(-1));
  return created.filter((s) => modal.contentEl.contains(s.settingEl));
};
const clickPreset = (title: string): void =>
  must(presetRows().find((s) => s.nameText === title)?.components.find((c): c is ButtonComponent => c instanceof ButtonComponent), title).click();
const modalButtons = (): ButtonComponent[] => {
  const modal = must(openedModals.at(-1));
  return created
    .filter((s) => modal.contentEl.contains(s.settingEl))
    .flatMap((s) => s.components)
    .filter((c): c is ButtonComponent => c instanceof ButtonComponent);
};

beforeEach(() => {
  openedModals.length = 0;
});

describe("list of calendars", () => {
  it("shows the default calendar even when there is nothing to choose from yet", () => {
    const t = open(defaultSettings());
    const row = (): Definition => must(t.root().find((d) => d.name === "Default calendar"));
    expect(row().visible).toBeUndefined();
    expect(row().control).toMatchObject({ options: { "": "No calendar yet" }, disabled: true });
    must(t.calendars().addItem).action(document.createElement("div"));
    expect(row().control?.disabled).toBe(false);
    expect(Object.values(row().control?.options ?? {})).toEqual(["New calendar"]);
  });

  it("adds a blank calendar straight away with the plus button", () => {
    const t = open(defaultSettings());
    must(t.calendars().addItem).action(document.createElement("div"));
    expect(openedModals).toHaveLength(0);
    expect(t.cal(0)).toMatchObject({ name: "New calendar", weekdays: [{ name: "Day" }], months: [{ name: "Month" }] });
  });

  it("starts empty and adds a preset as the default calendar", () => {
    const t = open(defaultSettings());
    expect(t.calendars().items).toEqual([]);
    const button = new ExtraButtonComponent(document.createElement("div"));
    must(t.calendars().extraButtons?.[0])(button);
    button.click();
    expect(presetRows().map((s) => s.nameText)).toEqual(["Gregorian", "Greyhawk", "Faerûn", "Eberron", "Krynn", "Exandria", "Tamriel"]);
    const facts = presetRows().map((s) => s.descEl.querySelector(".custom-calendars-preset-facts")?.textContent?.replaceAll("\u00a0", " ").replaceAll("\u2011", "-"));
    expect(facts[1]).toBe("364 days a year · 7-day week · 2 moons · CY 576");
    expect(facts[2]).toBe("365 or 366 days a year · 10-day week · 1 moon · 1492 DR");
    clickPreset("Gregorian");
    expect(openedModals.at(-1)?.closed).toBe(true);
    expect(t.cal(0).name).toBe("Gregorian");
    const now = new Date();
    expect(t.cal(0).current).toEqual({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
    expect(t.settings.defaultCalendarId).toBe(t.settings.calendars[0]?.id);
    expect(t.pages()).toHaveLength(1);
    expect(t.plugin.requestSave).toHaveBeenCalled();
  });

  it("opens the page of a blank calendar, but only once", async () => {
    const t = open();
    expect((await drawCalendars(t)).openedPages).toEqual([]);
    must(t.calendars().addItem).action(document.createElement("div"));
    expect((await drawCalendars(t)).openedPages).toEqual(["New calendar"]);
    expect((await drawCalendars(t)).openedPages).toEqual([]);
  });

  it("only adds a ready-made calendar, without opening its page", async () => {
    const t = open();
    const button = new ExtraButtonComponent(document.createElement("div"));
    must(t.calendars().extraButtons?.[0])(button);
    button.click();
    clickPreset("Tamriel");
    expect(t.pages().map((d) => d.name)).toEqual(["Greyhawk", "Gregorian", "Tamriel"]);
    expect((await drawCalendars(t)).openedPages).toEqual([]);
  });

  it("selects the name of a blank calendar and of a copy, but not of a preset", async () => {
    /** Draws the row with the current date below a name field, as on the real page, and returns the text selected in that field. */
    const selectedName = async (t: ReturnType<typeof open>, index = 0): Promise<string> => {
      const pageEl = document.body.appendChild(document.createElement("div"));
      const name = pageEl.appendChild(document.createElement("div")).appendChild(document.createElement("input"));
      name.value = t.cal(index).name;
      name.setSelectionRange(0, 0);
      must(t.page(index, "Current date").render)(new Setting(pageEl), { listEl: pageEl });
      // One timer of the plugin starts another one. A single wait could end between them on a busy computer.
      for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve, 5));
      return document.activeElement === name ? name.value.slice(name.selectionStart ?? 0, name.selectionEnd ?? 0) : "";
    };
    const blank = open(defaultSettings());
    must(blank.calendars().addItem).action(document.createElement("div"));
    expect(await selectedName(blank)).toBe("New calendar");
    expect(await selectedName(blank)).toBe(""); // only the first time

    const copy = open();
    await clickCalendarButton(copy, 0, "Duplicate");
    expect(await selectedName(copy, 2)).toBe("Greyhawk copy");

    const preset = open(defaultSettings());
    const button = new ExtraButtonComponent(document.createElement("div"));
    must(preset.calendars().extraButtons?.[0])(button);
    button.click();
    clickPreset("Greyhawk");
    expect(await selectedName(preset)).toBe("");
  });

  it("imports a calendar from a file, or says why it cannot", async () => {
    const t = open();
    const parent = document.body.appendChild(document.createElement("div"));
    const button = new ExtraButtonComponent(parent);
    must(t.calendars().extraButtons?.[1])(button);
    expect(button.tooltip).toBe("Import from file");
    const choose = async (text: string): Promise<void> => {
      button.click();
      const input = must(document.querySelector<HTMLInputElement>("body > .custom-calendars-hidden"));
      Object.defineProperty(input, "files", { value: [{ text: () => Promise.resolve(text) }] });
      input.dispatchEvent(new Event("change"));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(document.contains(input)).toBe(false);
    };
    await choose("not a calendar");
    expect(notices().at(-1)).toBe("This file is not valid.");
    expect(t.settings.calendars).toHaveLength(2);

    await choose(calendarToText(t.cal(0)));
    expect(t.pages().map((d) => d.name)).toEqual(["Greyhawk", "Gregorian", "Greyhawk 2"]);
    expect(t.cal(2)).toEqual({ ...t.cal(0), name: "Greyhawk 2" });
    expect((await drawCalendars(t)).openedPages).toEqual([]);
  });

  it("copies a calendar under a unique name, independent of the original", async () => {
    const t = open();
    await clickCalendarButton(t, 0, "Duplicate");
    expect(t.settings.calendars.map((c) => c.calendar.name)).toEqual(["Greyhawk", "Gregorian", "Greyhawk copy"]);
    must(t.cal(2).months[0]).name = "Changed";
    expect(t.cal(0).months[0]?.name).toBe("Needfest");
  });

  it("asks before deleting and picks a new default", async () => {
    const t = open();
    await clickCalendarButton(t, 1, "Delete");
    expect(t.settings.calendars).toHaveLength(2); // nothing has been deleted yet
    expect(modalButtons().map((b) => b.text)).toEqual(["Cancel", "Delete"]);
    must(modalButtons()[1]).click();
    expect(t.settings.calendars.map((c) => c.id)).toEqual(["a"]);
    expect(t.settings.defaultCalendarId).toBe("a");
  });

  it("cancel leaves the calendar alone", async () => {
    const t = open();
    await clickCalendarButton(t, 1, "Delete");
    must(modalButtons()[0]).click();
    expect(t.settings.calendars).toHaveLength(2);
    expect(openedModals.at(-1)?.closed).toBe(true);
  });
});

describe("weather page", () => {
  const names = (t: ReturnType<typeof open>): (string | undefined)[] => (t.page(0, "Weather").items ?? []).map((d) => d.heading ?? d.name);
  const flip = (t: ReturnType<typeof open>, on: boolean): void => {
    const definition = must(t.page(0, "Weather").items?.find((d) => d.name === "Generate weather"));
    must(render(definition).setting.components.find((c): c is ToggleComponent => c instanceof ToggleComponent)).flip(on);
  };

  it("shows its settings only after the weather is turned on, and keeps them when it is turned off", () => {
    const t = open();
    expect(names(t)).toEqual(["This calendar needs attention", "Generate weather"]);
    expect(t.page(0, "Weather").displayValue?.()).toBe("Off");
    flip(t, true);
    expect(names(t)).toEqual(expect.arrayContaining(["Seed", "Weather by season", "Days set by hand"]));
    expect(t.page(0, "Weather").displayValue?.()).toBe("On");
    const seed = must(t.cal(0).weather).seed;
    flip(t, false);
    flip(t, true);
    expect(t.cal(0).weather?.seed).toBe(seed);
  });

  it("edits the weather of a season in the chosen unit and reports nonsense", () => {
    const t = open();
    flip(t, true);
    const season = (index: number) => {
      const list = must(t.page(0, "Weather").items?.find((d) => d.heading === "Weather by season"));
      return render(must(list.items?.[index])).field;
    };
    expect(season(4)("Lowest °C").value).toBe("-7");
    typeInto(season(4)("Lowest °C"), "-20");
    expect(t.cal(0).seasons[4]?.weather).toMatchObject({ low: -20, high: 2, precipitation: 40 });
    typeInto(season(4)("Rain %"), "120");
    expect(t.cal(0).seasons[4]?.weather?.precipitation).toBe(40);

    t.tab.setControlValue("temperatureUnit", "fahrenheit");
    expect(season(4)("Lowest °F").value).toBe("-4");
    typeInto(season(4)("Lowest °F"), "50");
    expect(t.cal(0).seasons[4]?.weather?.low).toBeCloseTo(10);
    expect(t.page(0).status?.()).toBe("warning");

    // Changing the unit only shows the nearest whole number, it does not wear the saved one down.
    for (const unit of ["kelvin", "celsius", "kelvin", "fahrenheit"]) t.tab.setControlValue("temperatureUnit", unit);
    expect(season(4)("Lowest °F").value).toBe("50");
    t.tab.setControlValue("temperatureUnit", "kelvin");
    expect(season(4)("Lowest K").value).toBe("283");
  });

  it("asks for seasons first and lists days set by hand", () => {
    const t = open();
    flip(t, true);
    must(t.cal(0).weather).overrides = [
      { date: { year: 996, month: 2, day: 22 }, temperature: -14, sky: "blizzard", wind: "gale", reach: 3 },
    ];
    t.tab.update();
    const list = must(t.page(0, "Weather").items?.find((d) => d.heading === "Days set by hand"));
    expect(list.items?.[0]).toMatchObject({ name: "Fireseek 22, CY 996", desc: "−14\u00a0°C, blizzard, gale · reach 3 days" });
    list.onDelete?.(0);
    expect(t.cal(0).weather?.overrides).toEqual([]);

    t.cal(0).seasons.length = 0;
    t.tab.update();
    expect(names(t)).toContain("Add seasons first");
  });

  it("edits landscapes in the chosen unit, and trips follow their names", () => {
    const t = open();
    flip(t, true);
    const landscapes = () => must(t.page(0, "Weather").items?.find((d) => d.heading === "Landscapes"));
    const field = (index: number, label: string) => render(must(landscapes().items?.[index])).field(label);
    const weather = () => must(t.cal(0).weather);
    weather().trips = [{ start: { year: 996, month: 2, day: 1 }, legs: [{ landscape: "Desert", travel: 0, stay: 2 }], back: 0 }];

    expect([field(0, "Name").value, field(0, "Warmer °C").value]).toEqual(["Desert", "14"]);
    typeInto(field(0, "Name"), "Bright Desert");
    expect(weather().trips[0]?.legs[0]?.landscape).toBe("Bright Desert");
    typeInto(field(0, "Name"), "coast"); // taken by another one
    expect(weather().landscapes[0]?.name).toBe("Bright Desert");
    t.tab.setControlValue("temperatureUnit", "fahrenheit");
    typeInto(field(0, "Warmer °F"), "-18");
    typeInto(field(0, "Rain %"), "50");
    expect(weather().landscapes[0]).toEqual({ name: "Bright Desert", warmer: -10, rain: 50, wind: 130 });

    landscapes().onDelete?.(1); // nothing refers to it
    expect(weather().landscapes.map(({ name }) => name)).not.toContain("Mountains");
    landscapes().onDelete?.(0);
    expect(weather().landscapes[0]?.name).toBe("Bright Desert");
    must(modalButtons().find((b) => b.text === "Delete")).click();
    expect([weather().landscapes[0]?.name, weather().trips[0]?.legs]).toEqual(["Coast", [{ travel: 0, stay: 2 }]]);
  });
});

it("chooses the current campaign, or none, and follows their names", () => {
  const t = open();
  t.cal(0).campaigns = [{ name: "Shadows", color: "#111111" }, { name: "Harbor", color: "#222222" }];
  t.tab.update();
  const definition = must(t.page(0, "Campaigns").items?.find((d) => d.name === "Current campaign"));
  const select = must(render(definition).setting.controlEl.querySelector("select"));
  const shown = () => [[...select.options].map(({ text }) => text), select.selectedOptions[0]?.text];
  expect(shown()).toEqual([["No campaign", "Shadows", "Harbor"], "No campaign"]);
  typeInto(select, "1");
  expect(t.cal(0).campaigns.map(({ current }) => current)).toEqual([undefined, true]);
  typeInto(t.row(0, "Campaigns", 1).field("Name"), "Harbor Nights");
  expect(shown()).toEqual([["No campaign", "Shadows", "Harbor Nights"], "Harbor Nights"]);
  typeInto(select, "-1");
  expect(t.cal(0).campaigns.map(({ current }) => current)).toEqual([undefined, undefined]);
  expect(t.page(0, "Categories").items?.map((d) => d.name)).not.toContain("Current campaign");
});

describe("window of a trip", () => {
  const start = { year: 996, month: 4, day: 20 };
  const openTrip = (trip?: Trip) => {
    const saved: (Trip | undefined)[] = [];
    const calendar = { ...structuredClone(greyhawk), weather: newWeather(1) };
    const modal = new TripModal(new App() as never, { calendar, date: start, ...(trip === undefined ? {} : { trip }), onSubmit: (t) => saved.push(t) });
    modal.open();
    const { contentEl } = must(openedModals.at(-1));
    const field = (label: string, index = 0) => must(fieldsIn(contentEl, label)[index], label);
    const dates = (): (string | null)[] => [...contentEl.querySelectorAll(".custom-calendars-trip-days")].map((el) => el.textContent);
    const press = (text: string): void => must(modalButtons().find((b) => b.text === text), text).click();
    const icon = (label: string, index = 0): void => must(contentEl.querySelectorAll<HTMLElement>(`[aria-label="${label}"]`)[index], label).click();
    return { saved, contentEl, field, dates, press, icon };
  };

  it("computes dates from numbers of days and saves the trip", () => {
    const t = openTrip();
    expect(t.dates()).toEqual(["There Coldeven 20 – 22"]);
    typeInto(t.field("Landscape"), "2");
    typeInto(t.field("Days on the way"), "3");
    typeInto(t.field("Days there"), "2");
    t.icon("Add landscape");
    typeInto(t.field("Days there", 1), "6");
    typeInto(t.field("Days on the way back"), "1");
    expect(t.dates()).toEqual(["On the way Coldeven 20 – 22 · There Coldeven 23 – 24", "There Coldeven 25 – Growfest 2"]);
    expect(descriptions(t.contentEl)).toContain("Default weather again from Growfest 4, CY 996.");
    t.press("Save");
    expect(t.saved).toEqual([
      { start, legs: [{ landscape: "Mountains", travel: 3, stay: 2 }, { landscape: "Coast", travel: 0, stay: 6 }], back: 1 },
    ]);
  });

  it("lets only the last landscape have no end, and does not change the trip until it is saved", () => {
    const trip: Trip = { start, legs: [{ landscape: "Desert", travel: 0, stay: 4 }, { landscape: "Coast", travel: 0, stay: 1 }], back: 0 };
    const t = openTrip(trip);
    typeInto(t.field("Days there"), "");
    expect(t.contentEl.textContent).toContain("Only the last one can have no end");
    t.press("Save");
    expect(t.saved).toEqual([]);
    t.icon("Delete landscape", 1);
    expect(t.dates()).toEqual(["There from Coldeven 20"]);
    t.press("Save");
    expect(t.saved).toEqual([{ start, legs: [{ landscape: "Desert", travel: 0 }], back: 0 }]);
    expect(trip.legs).toHaveLength(2);
  });

  it("deletes a trip", () => {
    const t = openTrip({ start, legs: [{ travel: 0, stay: 1 }], back: 0 });
    t.press("Delete trip");
    expect(t.saved).toEqual([undefined]);
  });
});

it("keeps the page with more options above the calendars, where a long list cannot hide it", () => {
  const names = open().root().map((d) => d.name ?? d.heading);
  expect(names).toEqual(["Default calendar", "Event property", "Folder for new events", "More options", "Calendars"]);
});

it("sets how many events fit in a day of the calendar view", () => {
  const t = open();
  const control = must(t.moreOptions().find((d) => d.heading === "Calendar view")?.items?.[0]?.control);
  expect(t.tab.getControlValue(control.key)).toBe(3);
  t.tab.setControlValue(control.key, 6);
  expect(t.settings.calendarView.eventsPerDay).toBe(6);
});

it("lets the day view show moon phases in tooltips", () => {
  const t = open();
  const control = must(t.moreOptions().find((d) => d.heading === "Day view")?.items?.find((d) => d.name === "Moon phases")?.control);
  expect(t.tab.getControlValue(control.key)).toBe("beside");
  expect(Object.keys(control.options ?? {})).toEqual(["beside", "tooltip"]);
  t.tab.setControlValue(control.key, "tooltip");
  expect(t.settings.dayView.moonInfo).toBe("tooltip");
  expect(t.plugin.requestSave).toHaveBeenCalled();
});

describe("hidden tags", () => {
  const draw = (hiddenTags: string[]) => {
    const t = open({ ...twoCalendars(), hiddenTags });
    const { setting } = render(must(t.moreOptions().find((d) => d.heading === "Events")?.items?.[0]));
    const input = must(setting.controlEl.querySelector<HTMLElement>(".multi-select-input"));
    const press = (key: string): boolean => input.dispatchEvent(new KeyboardEvent("keydown", { key }));
    const type = (text: string): void => {
      input.textContent = text;
      input.dispatchEvent(new Event("input"));
    };
    const pills = (): string[] => [...setting.controlEl.querySelectorAll(".multi-select-pill")].map((el) => el.textContent);
    return { t, setting, input, press, type, pills };
  };

  it("finishes a tag with Enter, a comma, a space or by leaving the field", () => {
    const { t, input, press, type, pills } = draw([]);
    type("#session");
    expect(t.settings.hiddenTags).toEqual([]); // still being typed
    press("Enter");
    type("tabbed");
    press("Tab");
    type("secret,");
    type("npc ");
    type("lore/old");
    input.dispatchEvent(new Event("blur"));
    expect(t.settings.hiddenTags).toEqual(["session", "tabbed", "secret", "npc", "lore/old"]);
    expect(pills()).toEqual(t.settings.hiddenTags);
    expect(input.textContent).toBe("");
    expect(t.plugin.requestSave).toHaveBeenCalledTimes(5);
  });

  it("takes several pasted tags and no tag twice", () => {
    const { t, type } = draw(["session"]);
    type("#Session, #secret #SECRET");
    expect(t.settings.hiddenTags).toEqual(["session", "secret"]);
  });

  it("removes a tag with its cross, and the last one with Backspace", () => {
    const { t, setting, press, type, pills } = draw(["session", "secret", "npc"]);
    must(setting.controlEl.querySelector<HTMLElement>(".multi-select-pill-remove-button")).click();
    expect(t.settings.hiddenTags).toEqual(["secret", "npc"]);
    press("Backspace");
    expect(pills()).toEqual(["secret"]);
    type("n");
    press("Backspace"); // deletes the letter, not a tag
    expect(t.settings.hiddenTags).toEqual(["secret"]);
  });
});
describe("calendar page", () => {
  it("shows the current date, era names and counts without opening the pages", () => {
    const t = open();
    expect(t.page(0).desc).toBe("Fireseek 19, CY 996");
    expect(t.page(1, "Eras").displayValue?.()).toBe("Before Christ, Anno Domini");
    expect(t.page(0, "Months").displayValue?.()).toBe("16");
  });

  it("keeps the name and the date apart from the subpages, which have a heading", () => {
    const [group, ...others] = (open().page(0).items ?? []).filter((d) => d.type === "group");
    expect(others).toEqual([]);
    expect(group?.heading).toBe("Structure");
    expect(group?.items?.map((d) => d.name)).toEqual(["Weekdays", "Months", "Eras", "Seasons", "Moons", "Weather", "Categories", "Campaigns"]);
  });

  it("renames a calendar everywhere and rejects empty or duplicate names", () => {
    const t = open();
    const control = must(t.page(1).items?.find((d) => d.name === "Name")?.control);
    expect(control.validate?.(" ")).toMatch(/needs a name/);
    expect(control.validate?.("GREYHAWK ")).toMatch(/already uses/);
    expect(control.validate?.("Earth")).toBeUndefined();

    expect(t.tab.getControlValue(control.key)).toBe("Gregorian");
    t.tab.setControlValue(control.key, "Earth");
    expect(t.cal(1).name).toBe("Earth");
    expect(t.page(1).name).toBe("Earth");
    const dropdown = must(t.root().find((d) => d.name === "Default calendar")?.control);
    expect(dropdown.options).toEqual({ a: "Greyhawk", b: "Earth" });
  });

  it("warns about problems on the page and in the list, and clears the warning again", () => {
    const t = open();
    const problems = (): Definition => must(t.page(0).items?.[0]);
    const visible = (): boolean => (problems().visible as () => boolean)();
    expect(visible()).toBe(false);

    const { setting } = render(problems());
    const day = render(must(t.page(0).items?.find((d) => d.name === "Current date"))).field("Day");
    typeInto(day, "40");
    expect(visible()).toBe(true);
    expect(t.page(0).status?.()).toBe("warning");
    expect(setting.descEl.textContent).toMatch(/current date does not exist/i);

    typeInto(day, "19");
    expect(visible()).toBe(false);
    expect(t.page(0).status?.()).toBeNull();
  });
});

describe("lists", () => {
  it("edits a month and ignores invalid lengths", () => {
    const t = open();
    const { field } = t.row(1, "Months", 0);
    typeInto(field("Name"), "Januarius");
    typeInto(field("Days"), "-1");
    expect(field("Days").classList.contains("custom-calendars-invalid")).toBe(true);
    expect(t.cal(1).months[0]).toMatchObject({ name: "Januarius", length: 31 });
    typeInto(field("Days"), "30");
    expect(field("Days").classList.contains("custom-calendars-invalid")).toBe(false);
    expect(t.cal(1).months[0]?.length).toBe(30);
  });

  it("adds empty rows with a hint of what they will be called", () => {
    const t = open();
    const hints = { Weekdays: "Weekday 8", Months: "Month 17", Eras: "Era 2", Seasons: "Season 6", Moons: "Moon 3", Categories: "Category name" };
    for (const [name, hint] of Object.entries(hints)) {
      must(t.list(0, name).addItem).action(document.createElement("div"));
      const field = t.row(0, name, must(t.list(0, name).items).length - 1).field("Name") as HTMLInputElement;
      expect(field.value).toBe("");
      expect(field.placeholder).toBe(hint);
    }
  });

  it("leaves the short name empty and only hints at what will be used instead", () => {
    const t = open();
    must(t.list(0, "Weekdays").addItem).action(document.createElement("div"));
    const { field } = t.row(0, "Weekdays", 7);
    const short = field("Short name") as HTMLInputElement;
    expect(short.placeholder).toBe("W8");
    field("Name").dispatchEvent(new Event("focus"));
    typeInto(field("Name"), "Restday");
    field("Name").dispatchEvent(new Event("blur"));
    expect(short.value).toBe("");
    expect(short.placeholder).toBe("Res");
    expect(t.cal(0).weekdays[7]).toEqual({ name: "Restday", abbr: "" });
  });

  it("returns the saved number when a field is left with nonsense", () => {
    const t = open();
    const { field } = t.row(1, "Months", 0);
    for (const nonsense of ["", "-1", "1.5"]) {
      typeInto(field("Days"), nonsense);
      field("Days").dispatchEvent(new Event("blur"));
      expect(field("Days").value).toBe("31");
      expect(field("Days").classList.contains("custom-calendars-invalid")).toBe(false);
    }
    typeInto(field("Days"), "30");
    typeInto(field("Days"), "");
    field("Days").dispatchEvent(new Event("blur"));
    expect(field("Days").value).toBe("30");
    expect(t.cal(1).months[0]?.length).toBe(30);
  });

  it("never saves two categories with the same name", () => {
    const t = open();
    const before = t.cal(0).categories.map((c) => c.name);
    const { field, setting } = t.row(0, "Categories", 0);
    const error = (): string | undefined => setting.settingEl.querySelector(".custom-calendars-bubble")?.textContent;
    field("Name").dispatchEvent(new Event("focus"));
    for (const text of ["Secular Holiday", " secular holidays "]) typeInto(field("Name"), text);
    expect(error()).toMatch(/already uses this name/);
    expect(t.cal(0).categories.map((c) => c.name)).toEqual(before); // not even the unfinished "Secular Holiday"
    typeInto(field("Name"), "Secular Holidays 2");
    expect(error()).toBeUndefined();
    expect(t.cal(0).categories[0]?.name).toBe("Secular Holidays 2");

    typeInto(field("Name"), "");
    field("Name").dispatchEvent(new Event("blur"));
    expect(field("Name").value).toBe(before[0]);
    expect(t.cal(0).categories.map((c) => c.name)).toEqual(before);
  });

  it("gives a category an icon and takes it away", () => {
    const t = open();
    const { setting } = t.row(0, "Categories", 0);
    const button = must(setting.controlEl.querySelector<HTMLElement>('[aria-label="Choose icon"]'));
    const choose = (icon: string): void => {
      button.click();
      (must(openedModals.at(-1)) as unknown as { onChooseItem: (icon: string) => void }).onChooseItem(icon);
    };
    choose("swords");
    expect(t.cal(0).categories[0]?.icon).toBe("swords");
    expect(button.getAttribute("aria-label")).toBe("Change icon");
    choose("");
    expect(t.cal(0).categories[0]).not.toHaveProperty("icon");
  });

  it("adds a campaign that has an icon from the beginning", () => {
    const t = open();
    must(t.list(0, "Campaigns").addItem).action(document.createElement("div"));
    const { field } = t.row(0, "Campaigns", 0);
    expect(field("Name").getAttribute("placeholder")).toBe("Campaign name");
    typeInto(field("Name"), "Shadows");
    expect(t.cal(0).campaigns).toEqual([{ name: "Shadows", color: expect.stringMatching(/^#/) as string, icon: "dices" }]);
    must(t.list(0, "Campaigns").addItem).action(document.createElement("div"));
    t.tab.hide();
    expect(t.cal(0).campaigns.map((c) => c.name)).toEqual(["Shadows"]); // the one without a name is not kept
  });

  it("offers categories that only notes have", () => {
    const t = open();
    const list = (): Definition => must(t.page(0, "Categories").items?.find((d) => d.heading === "Used in notes, but not defined"));
    const isVisible = (): boolean => (list().visible as () => boolean)();
    expect(isVisible()).toBe(false);
    t.events.push(...["Ghosts", " ghosts ", "religious holidays", "Battles", undefined].map((category) => ({ entry: category === undefined ? {} : { category } })));
    expect(isVisible()).toBe(true);
    expect(list().items?.map((d) => `${d.name}: ${d.desc}`)).toEqual(["Battles: 1 event", "Ghosts: 2 events"]);

    const count = t.cal(0).categories.length;
    must(render(must(list().items?.[1])).setting.controlEl.querySelector<HTMLElement>('[aria-label="Add category"]')).click();
    expect(t.cal(0).categories[count]?.name).toBe("Ghosts");
    expect(list().items?.map((d) => d.name)).toEqual(["Battles"]);
  });

  it("says what is wrong with a number", () => {
    const t = open();
    const { field, setting } = t.row(1, "Months", 0);
    const bubble = (): string | undefined => setting.controlEl.querySelector(".custom-calendars-bubble")?.textContent;
    typeInto(field("Days"), "");
    expect(bubble()).toBe("A number is required");
    typeInto(field("Days"), "-1");
    expect(bubble()).toBe("Enter a whole number, at least 1");
    typeInto(field("Days"), "5");
    expect(bubble()).toBeUndefined();
  });

  it("drops a category that never got a name when the settings close", () => {
    const t = open();
    const count = t.cal(0).categories.length;
    must(t.list(0, "Categories").addItem).action(document.createElement("div"));
    expect(t.row(0, "Categories", count).setting.settingEl.textContent).toMatch(/A name is required/);
    t.tab.hide();
    expect(t.cal(0).categories).toHaveLength(count);
    expect(t.list(0, "Categories").items).toHaveLength(count);
  });

  it("keeps tooltips off the fields", () => {
    const t = open();
    for (const name of ["Weekdays", "Months", "Eras", "Seasons", "Moons", "Categories"]) {
      const { setting } = t.row(0, name, 0);
      expect(setting.controlEl.querySelectorAll("input[aria-label], select[aria-label]")).toHaveLength(0);
      for (const label of setting.controlEl.querySelectorAll("label")) expect(label.textContent).not.toBe("");
    }
  });

  it("adds, reorders and deletes months; seasons and the current date follow", () => {
    const t = open();
    must(t.list(0, "Months").addItem).action(document.createElement("div"));
    expect(t.cal(0).months).toHaveLength(17);
    expect(t.list(0, "Months").items).toHaveLength(17);

    t.list(0, "Months").onReorder?.(1, 0); // Fireseek before Needfest
    expect(t.cal(0).months.slice(0, 2).map((m) => m.name)).toEqual(["Fireseek", "Needfest"]);
    expect(t.cal(0).current.month).toBe(1);

    t.list(0, "Months").onDelete?.(1); // Needfest is gone
    expect(t.cal(0).months[1]?.name).toBe("Readying");
    expect(t.cal(0).seasons.find((s) => s.name === "Spring")?.month).toBe(2);
  });

  it("does not offer deleting the last month, weekday or era", () => {
    const settings = twoCalendars();
    const cal = must(settings.calendars[0]).calendar;
    Object.assign(cal, { months: cal.months.slice(0, 1), weekdays: cal.weekdays.slice(0, 1), seasons: [] });
    const t = open(settings);
    for (const name of ["Months", "Weekdays", "Eras"]) expect(t.list(0, name).onDelete).toBeUndefined();
    expect(t.list(1, "Months").onDelete).toBeDefined();
  });

  it("edits leap days in their own window, saving every change at once", () => {
    const t = open();
    const { setting } = t.row(1, "Months", 1);
    must(setting.components.find((c): c is ExtraButtonComponent => c instanceof ExtraButtonComponent)).click();
    const modal = must(openedModals.at(-1));
    expect(modal.title).toBe("Years and leap days of February");
    expect(descriptions(modal.contentEl)).toContain("2028 AD, 2032 AD, 2036 AD, 2040 AD\u2026");
    expect(fieldsIn(modal.contentEl, "Interval in years")).toHaveLength(3);

    typeInto(must(fieldsIn(modal.contentEl, "Interval in years")[0]), "5");
    expect(t.cal(1).months[1]?.leap?.conditions[0]?.every).toBe(5);

    must(toggles(modal.contentEl)[1]).flip(false);
    expect(t.cal(1).months[1]?.leap).toBeUndefined();
    expect(fieldsIn(modal.contentEl, "Interval in years")).toHaveLength(0);
  });

  it("edits the years of a month, and counts its leap days by them", () => {
    const t = open();
    const { setting } = t.row(1, "Months", 2);
    must(setting.components.find((c): c is ExtraButtonComponent => c instanceof ExtraButtonComponent)).click();
    const modal = must(openedModals.at(-1));
    must(toggles(modal.contentEl)[0]).flip(true);
    expect(t.cal(1).months[2]?.appears).toEqual({ conditions: [{ every: 4, offset: 0 }] });
    must(toggles(modal.contentEl)[1]).flip(true);
    expect(fieldsIn(modal.contentEl, "Interval in times")).toHaveLength(1);
    // March exists in 2028, 2032 and so on, and every other time it has a leap day.
    expect(descriptions(modal.contentEl)).toContain("2028 AD, 2032 AD, 2036 AD, 2040 AD\u2026");
    expect(descriptions(modal.contentEl)).toContain("2032 AD, 2040 AD, 2048 AD, 2056 AD\u2026");
    must(toggles(modal.contentEl)[0]).flip(false);
    expect(t.cal(1).months[2]).not.toHaveProperty("appears");
  });

  it("edits uneven phases in their own window", () => {
    const t = open();
    const { setting } = t.row(1, "Moons", 0); // the real Moon has even phases
    must(setting.components.find((c): c is ExtraButtonComponent => c instanceof ExtraButtonComponent)).click();
    const modal = must(openedModals.at(-1));
    expect(modal.title).toBe("Phases of Moon");
    expect(fieldsIn(modal.contentEl, "Full moon")).toHaveLength(0);
    const toggle = (): ToggleComponent => must(toggles(modal.contentEl)[1]);
    toggle().flip(true);
    expect(t.cal(1).moons[0]?.phaseDays).toEqual({ firstQuarter: 7, full: 15, lastQuarter: 22 });

    typeInto(must(fieldsIn(modal.contentEl, "Full moon")[0]), "25");
    expect(modal.contentEl.querySelector(".custom-calendars-error")?.textContent).toMatch(/must follow one another/);
    expect(t.page(1).status?.()).toBe("warning");
    typeInto(must(fieldsIn(modal.contentEl, "Full moon")[0]), "16");
    expect(modal.contentEl.querySelector(".custom-calendars-error")?.textContent).toBe("");
    expect(t.cal(1).moons[0]?.phaseDays?.full).toBe(16);

    toggle().flip(false);
    expect(t.cal(1).moons[0]).not.toHaveProperty("phaseDays");

  });

  it("edits a list of phases, whose days make the cycle", () => {
    const t = open();
    const { setting, field } = t.row(1, "Moons", 0);
    must(setting.components.find((c): c is ExtraButtonComponent => c instanceof ExtraButtonComponent)).click();
    const { contentEl } = must(openedModals.at(-1));
    const moon = () => must(t.cal(1).moons[0]);
    const button = (tooltip: string, index = 0): HTMLElement => must(contentEl.querySelectorAll<HTMLElement>(`[aria-label="${tooltip}"]`)[index], tooltip);
    must(toggles(contentEl)[0]).flip(true);
    expect(toggles(contentEl)).toHaveLength(1); // uneven phases make no sense then
    expect(moon().phases).toHaveLength(8);
    expect(moon().cycle).toBe(30); // whole days instead of 29.53
    expect([(field("Cycle") as HTMLInputElement).disabled, field("Cycle").value]).toEqual([true, "30"]);

    while (must(moon().phases).length > 1) button("Delete phase").click();
    expect(contentEl.querySelector('[aria-label="Delete phase"]')).toBeNull(); // the last one stays
    typeInto(must(fieldsIn(contentEl, "Phase")[0]), "4");
    typeInto(must(fieldsIn(contentEl, "Days")[0]), "10");
    expect(moon()).toMatchObject({ cycle: 10, phases: [{ name: "full", days: 10 }] });
    button("Add phase").click();
    expect(moon()).toMatchObject({ cycle: 20, phases: [{ name: "full" }, { name: "waning gibbous", days: 10 }] });
    expect(contentEl.querySelectorAll(".custom-calendars-phases-icons > *")).toHaveLength(20);

    button("Drag to rearrange", 1).dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
    expect(moon().phases?.map(({ name }) => name)).toEqual(["waning gibbous", "full"]);
    must(toggles(contentEl)[0]).flip(false);
    expect(moon()).not.toHaveProperty("phases");
    expect((field("Cycle") as HTMLInputElement).disabled).toBe(false);
  });

  it("adds an era that keeps the calendar valid, and lets the first year stay empty", () => {
    const t = open();
    must(t.list(0, "Eras").addItem).action(document.createElement("div"));
    expect(t.cal(0).eras).toHaveLength(2);
    expect(t.page(0).status?.()).toBeNull();
    typeInto(t.row(1, "Eras", 1).field("First year"), "");
    expect(t.cal(1).eras[1]).not.toHaveProperty("startYear");
    expect(t.page(1).status?.()).toBe("warning");
  });

  it("adds seasons, moons and categories", () => {
    const t = open();
    for (const [name, count] of [["Seasons", 6], ["Moons", 3], ["Categories", 6]] as const) {
      must(t.list(0, name).addItem).action(document.createElement("div"));
      expect(t.list(0, name).items).toHaveLength(count);
    }
    const colors = t.cal(0).categories.map((c) => c.color);
    expect(new Set(colors).size).toBe(colors.length);
    typeInto(t.row(0, "Moons", 2).field("Cycle"), "29.5");
    expect(t.cal(0).moons[2]?.cycle).toBe(29.5);
  });
});

it("follows Obsidian's wording rules for headings", () => {
  const headings: string[] = [];
  const walk = (items: Definition[] = []): void =>
    items.forEach((d) => {
      if (d.heading !== undefined) headings.push(d.heading);
      walk(d.items);
    });
  walk(open().root());
  expect(headings.length).toBeGreaterThan(6);
  for (const heading of headings) expect(heading).not.toMatch(/settings|general|custom calendars/i);
});
