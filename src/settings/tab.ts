import {
  type App,
  ExtraButtonComponent,
  Menu,
  PluginSettingTab,
  type SettingDefinitionItem,
  type SettingDefinitionRender,
} from "obsidian";
import type { CalendarDef } from "../core/types";
import { UNITS, isTemperatureUnit } from "../core/weather-format";
import type CustomCalendarsPlugin from "../main";
import { blankCalendar } from "../presets/blank";
import { presets } from "../presets";
import { calendarPage } from "./calendar-page";
import { offerCategoryRemoval } from "../events/remove-category";
import { type CalendarEditor, controlKey } from "./page-parts";
import { ConfirmModal } from "../ui/confirm-modal";
import {
  type CalendarEntry,
  EVENTS_PER_DAY,
  type MoonInfo,
  calendarProblems,
  isNameTaken,
  newCalendarId,
  toEventsPerDay,
  uniqueCalendarName,
  unknownCategories,
} from "./data";
import { displayName } from "../ui/fields";

// The settings tab of the plugin: the list of calendars. The page of a single calendar is in calendar-page.ts.
//
// Every change is saved immediately, there is no "Save" or "Cancel".
// There are two kinds of changes:
//  - a change of a value (an edited name, another number): it is only saved and checked, the window is not redrawn,
//  - a change of structure (add, delete, move): update() is called as well and Obsidian rebuilds the window.

const DEFAULT_CALENDAR_KEY = "defaultCalendarId";
const EVENT_PROPERTY_KEY = "eventProperty";
const EVENT_FOLDER_KEY = "eventFolder";
const EVENTS_PER_DAY_KEY = "calendarView/eventsPerDay";
const MOON_INFO_KEY = "dayView/moonInfo";
const TEMPERATURE_KEY = "temperatureUnit";

export class CustomCalendarsSettingTab extends PluginSettingTab {
  private readonly listeners = new Set<() => void>();
  /** The item that was just added and should get the cursor after the window is redrawn. */
  private newItem: object | undefined;
  /** The calendar that was just created. Its page opens after the list is redrawn. */
  private newCalendar: CalendarEntry | undefined;

  constructor(
    app: App,
    private readonly customCalendars: CustomCalendarsPlugin,
  ) {
    super(app, customCalendars);
    // Notes may change while the settings are open, for example by the buttons on the page of categories.
    customCalendars.registerEvent(
      customCalendars.eventIndex.onChange(() => {
        if (this.listeners.size > 0) this.refresh(); // otherwise nothing is on the screen
      }),
    );
  }

  /** Description of the whole tab. Obsidian calls it when the plugin registers and after every update(). */
  override getSettingDefinitions(): SettingDefinitionItem[] {
    const { calendars } = this.customCalendars.settings;
    const options = Object.fromEntries(calendars.map((c) => [c.id, displayName(c.calendar.name)]));

    return [
      {
        name: "Default calendar",
        desc: "Views show this calendar unless you pick another one. Events that do not name a calendar belong here too.",
        visible: calendars.length > 0,
        control: { type: "dropdown", key: DEFAULT_CALENDAR_KEY, options },
      },
      {
        name: "Event property",
        desc: "The property that turns a note into an event. If you change it, the notes you already have keep the old one.",
        control: {
          type: "text",
          key: EVENT_PROPERTY_KEY,
          validate: (name) => (name.trim() === "" ? "The property needs a name." : undefined),
        },
      },
      {
        name: "Folder for new events",
        desc: "Where the event form creates new notes. Leave empty for the same place as other new notes. Events added from a base ignore this and go where the filters of the base expect them.",
        control: { type: "folder", key: EVENT_FOLDER_KEY },
      },
      {
        type: "list",
        heading: "Calendars",
        emptyState: "No calendars yet. Use the plus button to start from scratch, or the button next to it for a ready-made one.",
        extraButtons: [
          (button) =>
            button
              .setIcon("layout-template")
              .setTooltip("Add from preset")
              .onClick(() => this.openPresetMenu(button.extraSettingsEl)),
        ],
        addItem: { name: "Add blank calendar", action: () => this.addAndRename(blankCalendar("New calendar")) },
        cls: "custom-calendars-list",
        items: [
          ...calendars.map((entry) => calendarPage(this.editorFor(entry), (name) => this.validateName(entry, name))),
          ...(calendars.length > 0 ? [this.calendarButtons()] : []),
        ],
      },
      {
        type: "group",
        heading: "Calendar view",
        items: [
          {
            name: "Events per day",
            desc: "How many events fit in a day when a week or a month is wide enough for their names. If there are more, the day shows how many are left. A calendar in a base has its own option for this.",
            control: { type: "slider", key: EVENTS_PER_DAY_KEY, min: EVENTS_PER_DAY.min, max: EVENTS_PER_DAY.max, step: 1 },
          },
        ],
      },
      {
        type: "group",
        heading: "Day view",
        items: [
          {
            name: "Moon phases",
            desc: "Where to show the names and phases of moons. With tooltips, the moons take less space; hover over one to see its phase.",
            control: {
              type: "dropdown",
              key: MOON_INFO_KEY,
              options: { beside: "Next to the moon", tooltip: "In a tooltip" } satisfies Record<MoonInfo, string>,
            },
          },
        ],
      },
      {
        type: "group",
        heading: "Weather",
        items: [
          {
            name: "Temperature unit",
            desc: "How temperatures are shown and entered. You turn the weather on in every calendar separately.",
            control: {
              type: "dropdown",
              key: TEMPERATURE_KEY,
              options: Object.fromEntries(Object.entries(UNITS).map(([unit, { name, symbol }]) => [unit, `${name} (${symbol})`])),
            },
          },
        ],
      },
    ];
  }

  override hide(): void {
    super.hide();
    this.removeUnnamedCategories();
    void this.customCalendars.saveNow();
    this.customCalendars.settingsClosed();
  }

  /** A category that was added but never got a name. Events could not refer to it, so it would only be in the way. */
  private removeUnnamedCategories(): void {
    const calendars = this.customCalendars.settings.calendars.map((entry) => entry.calendar);
    const isUnnamed = ({ name }: { name: string }): boolean => name.trim() === "";
    if (!calendars.some((calendar) => calendar.categories.some(isUnnamed))) return;
    for (const calendar of calendars) calendar.categories = calendar.categories.filter((category) => !isUnnamed(category));
    this.customCalendars.requestSave();
    this.update(); // Obsidian would show the old rows the next time
  }

  // ---------- Values that Obsidian reads and writes itself ----------

  override getControlValue(key: string): unknown {
    const { settings } = this.customCalendars;
    if (key === DEFAULT_CALENDAR_KEY) return settings.defaultCalendarId;
    if (key === EVENT_PROPERTY_KEY) return settings.eventProperty;
    if (key === EVENT_FOLDER_KEY) return settings.eventFolder;
    if (key === EVENTS_PER_DAY_KEY) return settings.calendarView.eventsPerDay;
    if (key === MOON_INFO_KEY) return settings.dayView.moonInfo;
    if (key === TEMPERATURE_KEY) return settings.temperatureUnit;
    for (const entry of settings.calendars) {
      if (key === controlKey(entry, "name")) return entry.calendar.name;
      if (key === controlKey(entry, "weekRestartsEachMonth")) return entry.calendar.weekRestartsEachMonth;
    }
    return undefined;
  }

  override setControlValue(key: string, value: unknown): void {
    const { settings } = this.customCalendars;
    if (key === DEFAULT_CALENDAR_KEY && typeof value === "string") {
      settings.defaultCalendarId = value;
      this.changed();
      return;
    }
    if (key === EVENT_PROPERTY_KEY && typeof value === "string") {
      settings.eventProperty = value.trim();
      this.changed();
      return;
    }
    if (key === EVENT_FOLDER_KEY && typeof value === "string") {
      settings.eventFolder = value;
      this.changed();
      return;
    }
    if (key === EVENTS_PER_DAY_KEY) {
      settings.calendarView.eventsPerDay = toEventsPerDay(value);
      this.changed();
      return;
    }
    if (key === TEMPERATURE_KEY && isTemperatureUnit(value)) {
      settings.temperatureUnit = value;
      this.changed();
      this.update(); // the pages of calendars show temperatures too
      return;
    }
    if (key === MOON_INFO_KEY && (value === "beside" || value === "tooltip")) {
      settings.dayView.moonInfo = value;
      this.changed();
      return;
    }
    for (const entry of settings.calendars) {
      if (key === controlKey(entry, "name") && typeof value === "string") {
        entry.calendar.name = value;
        this.changed();
        this.update(); // the name is also in the list of calendars and in the dropdown for the default one
      } else if (key === controlKey(entry, "weekRestartsEachMonth") && typeof value === "boolean") {
        entry.calendar.weekRestartsEachMonth = value;
        this.changed();
      }
    }
  }

  /** Returns the text of an error; Obsidian shows it below the field and does not save the invalid name. */
  private validateName(entry: CalendarEntry, name: string): string | undefined {
    if (name.trim() === "") return "A calendar needs a name.";
    if (isNameTaken(this.customCalendars.settings, name, entry.id)) return "Another calendar already uses this name.";
    return undefined;
  }

  // ---------- Connection to the calendar page ----------

  private changed(): void {
    this.customCalendars.requestSave();
    this.refresh();
  }

  /** Updates texts that depend on the data. Fields stay as they are, so this is safe while typing. */
  private refresh(): void {
    for (const listener of this.listeners) listener();
    this.refreshDomState(); // shows or hides rows, such as the one with problems
  }

  private editorFor(entry: CalendarEntry): CalendarEditor {
    return {
      app: this.app,
      entry,
      temperatureUnit: () => this.customCalendars.settings.temperatureUnit,
      problems: () => calendarProblems(this.customCalendars.settings, entry),
      unknownCategories: () => {
        const { settings, eventIndex } = this.customCalendars;
        if (calendarProblems(settings, entry).length > 0) return []; // events cannot be read with a broken calendar
        return unknownCategories(entry.calendar, eventIndex.get(entry).map((event) => event.entry));
      },
      removeFromNotes: (category) => offerCategoryRemoval(this.app, this.customCalendars.settings, entry, category),
      changed: () => this.changed(),
      replace: (calendar, focus) => {
        entry.calendar = calendar;
        this.newItem = focus;
        this.customCalendars.requestSave();
        this.update();
      },
      focusIfNew: (item, input) => {
        if (item !== this.newItem) return;
        this.newItem = undefined;
        // The row is not in the window yet at this point, it can get the cursor only after the drawing is finished.
        window.setTimeout(() => {
          input.focus();
          input.select();
          input.scrollIntoView({ block: "nearest" });
        }, 0);
      },
      onChanged: (callback) => {
        this.listeners.add(callback);
        return () => this.listeners.delete(callback);
      },
    };
  }

  // ---------- Adding, copying and deleting a calendar ----------

  private openPresetMenu(anchor: HTMLElement): void {
    const menu = new Menu().setNoIcon(); // otherwise there is an empty space for icons before the names
    for (const { title, create } of presets) {
      menu.addItem((item) => item.setTitle(title).onClick(() => this.addCalendar(create())));
    }
    showBelow(menu, anchor);
  }

  /** For calendars whose name is only a placeholder: the cursor goes to the name once the page opens. */
  private addAndRename(calendar: CalendarDef): void {
    this.newItem = this.addCalendar(calendar).calendar;
  }

  private addCalendar(calendar: CalendarDef): CalendarEntry {
    const { settings } = this.customCalendars;
    const name = uniqueCalendarName(settings, calendar.name);
    const entry: CalendarEntry = { id: newCalendarId(), calendar: { ...calendar, name } };
    settings.calendars.push(entry);
    settings.defaultCalendarId ??= entry.id;
    this.newCalendar = entry;
    this.customCalendars.requestSave();
    this.update();
    return entry;
  }

  /**
   * The edit, copy and delete buttons of every calendar.
   *
   * A row that opens a page is drawn by Obsidian itself and cannot be given buttons of its own. That is why there is one more,
   * hidden row at the end of the list, which adds them to the rows above it once it is drawn. If this stopped working in a future
   * version of Obsidian, only the buttons would disappear and a calendar would open by clicking its row.
   */
  private calendarButtons(): SettingDefinitionRender {
    return {
      name: "Calendar buttons",
      searchable: false,
      render: (setting, group) => {
        setting.settingEl.addClass("custom-calendars-hidden"); // Obsidian would undo hide() after drawing
        // Wait until the whole list is finished: at this point it may still contain rows of deleted calendars.
        queueMicrotask(() => {
          const rows = group.listEl.querySelectorAll<HTMLElement>(".mod-navigable > .setting-item-control");
          this.customCalendars.settings.calendars.forEach((entry, i) => {
            const row = rows[i];
            if (row === undefined) return;
            this.addButtons(row, entry);
            if (entry !== this.newCalendar) return;
            this.newCalendar = undefined;
            openPage(row);
          });
        });
      },
    };
  }

  private addButtons(row: HTMLElement, entry: CalendarEntry): void {
    row.querySelector(".custom-calendars-buttons")?.remove();
    const el = row.createDiv({ cls: "custom-calendars-buttons" });
    // Obsidian opens the page after a click anywhere in the row. Here only the pencil should do it.
    row.parentElement?.addEventListener("click", ignoreMouse, { capture: true });

    new ExtraButtonComponent(el)
      .setIcon("pencil")
      .setTooltip("Edit")
      .onClick(() => openPage(row));
    new ExtraButtonComponent(el)
      .setIcon("copy")
      .setTooltip("Duplicate")
      .onClick(() => {
        const { calendar } = entry;
        this.addAndRename({ ...structuredClone(calendar), name: `${calendar.name} copy` });
      });
    new ExtraButtonComponent(el)
      .setIcon("trash-2")
      .setTooltip("Delete")
      .onClick(() =>
        new ConfirmModal(
          this.app,
          "Delete calendar",
          `Delete "${displayName(entry.calendar.name)}"? Notes with events stay, but their events will no longer appear in any calendar.`,
          "Delete",
          () => this.deleteCalendar(entry),
        ).open(),
      );
  }

  private deleteCalendar(entry: CalendarEntry): void {
    const { settings } = this.customCalendars;
    settings.calendars = settings.calendars.filter((c) => c.id !== entry.id);
    if (settings.defaultCalendarId === entry.id) settings.defaultCalendarId = settings.calendars[0]?.id ?? null;
    this.customCalendars.requestSave();
    this.update();
  }
}

/**
 * Cancels a click made by a person (`isTrusted`) and lets one made by code through. Obsidian ignores a canceled click on a row.
 * It is a named function on purpose: the browser does not add the same function to a row twice, even when the row is drawn again.
 */
function ignoreMouse(event: MouseEvent): void {
  if (event.isTrusted) event.preventDefault();
}

/** Opens the page of a calendar. Obsidian has no function for it, so this clicks the row; ignoreMouse lets such a click through. */
function openPage(row: HTMLElement): void {
  row.parentElement?.click();
}

/** Opens a menu below the button. The settings may be in a separate window, so its document is passed along. */
function showBelow(menu: Menu, anchor: HTMLElement): void {
  const rect = anchor.getBoundingClientRect();
  menu.showAtPosition({ x: rect.left, y: rect.bottom }, anchor.ownerDocument);
}
