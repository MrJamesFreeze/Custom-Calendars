import {
  type App,
  ExtraButtonComponent,
  Notice,
  PluginSettingTab,
  type SettingDefinitionItem,
  type SettingDefinitionRender,
} from "obsidian";
import { GROUP_KINDS, groupsOf, unknownGroups, withGroups } from "../core/groups";
import type { CalendarDef } from "../core/types";
import { isTemperatureUnit } from "../core/weather-format";
import type CustomCalendarsPlugin from "../main";
import { blankCalendar } from "../presets/blank";
import { calendarFileName, calendarFromText, calendarToText } from "./calendar-file";
import { calendarPage } from "./calendar-page";
import { offerGroupRemoval } from "../events/remove-group";
import { EVENTS_PER_DAY_KEY, MOON_INFO_KEY, SESSIONS_KEY, TEMPERATURE_KEY, moreOptionsPage } from "./more-options-page";
import { type CalendarEditor, controlKey } from "./page-parts";
import { PresetModal } from "./preset-modal";
import { ConfirmModal } from "../ui/confirm-modal";
import {
  type CalendarEntry,
  calendarProblems,
  isNameTaken,
  newCalendarId,
  toEventsPerDay,
  uniqueCalendarName,
} from "./data";
import { displayName } from "../ui/fields";
import { chooseFile, saveFile } from "../ui/files";

// The settings tab of the plugin: the list of calendars. The page of a single calendar is in calendar-page.ts,
// what is not needed as often is in more-options-page.ts.
//
// Every change is saved immediately, there is no "Save" or "Cancel".
// There are two kinds of changes:
//  - a change of a value (an edited name, another number): it is only saved and checked, the window is not redrawn,
//  - a change of structure (add, delete, move): update() is called as well and Obsidian rebuilds the window.

const DEFAULT_CALENDAR_KEY = "defaultCalendarId";
const EVENT_PROPERTY_KEY = "eventProperty";
const EVENT_FOLDER_KEY = "eventFolder";

export class CustomCalendarsSettingTab extends PluginSettingTab {
  private readonly listeners = new Set<() => void>();
  /** The item that was just added and should get the cursor after the window is redrawn. */
  private newItem: object | undefined;
  /** The blank calendar or the copy that was just created. Its page opens after the list is redrawn. */
  private newCalendar: CalendarEntry | undefined;

  constructor(
    app: App,
    private readonly customCalendars: CustomCalendarsPlugin,
  ) {
    super(app, customCalendars);
    // Notes may change while the settings are open, for example by the buttons on the page of campaigns.
    customCalendars.registerEvent(
      customCalendars.eventIndex.onChange(() => {
        if (this.listeners.size > 0) this.refresh(); // otherwise nothing is on the screen
      }),
    );
  }

  /** Description of the whole tab. Obsidian calls it when the plugin registers and after every update(). */
  override getSettingDefinitions(): SettingDefinitionItem[] {
    const { calendars } = this.customCalendars.settings;
    const hasCalendars = calendars.length > 0;
    const names = Object.fromEntries(calendars.map((c) => [c.id, displayName(c.calendar.name)]));

    return [
      {
        name: "Default calendar",
        desc: "Views show this calendar unless you pick another one. Some commands work with it too.",
        // Without calendars there is nothing to choose, but the row stays, so that the user knows about it.
        control: {
          type: "dropdown",
          key: DEFAULT_CALENDAR_KEY,
          options: hasCalendars ? names : { "": "No calendar yet" },
          defaultValue: "",
          disabled: !hasCalendars,
        },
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
      moreOptionsPage(this.app, {
        get: () => this.customCalendars.settings.hiddenTags,
        set: (tags) => {
          this.customCalendars.settings.hiddenTags = tags;
          this.changed();
        },
      }), // above the list, a long one would hide it
      {
        type: "list",
        heading: "Calendars",
        emptyState: "No calendars yet. Use the plus button to start from scratch, or the buttons next to it for one from a file or a ready-made one.",
        extraButtons: [
          (button) =>
            button
              .setIcon("layout-template")
              .setTooltip("Add from preset")
              .onClick(() => new PresetModal(this.app, (calendar) => this.addCalendar(calendar)).open()),
          (button) =>
            button
              .setIcon("download") // into the vault
              .setTooltip("Import from file")
              .onClick(() => chooseFile(button.extraSettingsEl, (text) => this.importCalendar(text))),
        ],
        addItem: { name: "Add blank calendar", action: () => this.addAndRename(blankCalendar("New calendar")) },
        cls: "custom-calendars-list",
        items: [
          ...calendars.map((entry) => calendarPage(this.editorFor(entry), (name) => this.validateName(entry, name))),
          ...(hasCalendars ? [this.calendarButtons()] : []),
        ],
      },
    ];
  }

  override hide(): void {
    super.hide();
    this.removeUnnamedGroups();
    void this.customCalendars.saveNow();
    this.customCalendars.settingsClosed();
  }

  /** A category or a campaign that was added but never got a name. Events could not refer to it, so it would only be in the way. */
  private removeUnnamedGroups(): void {
    const { calendars } = this.customCalendars.settings;
    const isUnnamed = ({ name }: { name: string }): boolean => name.trim() === "";
    if (!calendars.some(({ calendar }) => GROUP_KINDS.some((kind) => groupsOf(calendar, kind).some(isUnnamed)))) return;
    for (const { calendar } of calendars) {
      for (const kind of GROUP_KINDS) {
        Object.assign(calendar, withGroups(calendar, kind, groupsOf(calendar, kind).filter((group) => !isUnnamed(group))));
      }
    }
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
    if (key === SESSIONS_KEY) return settings.dayView.sessions;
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
    if (key === SESSIONS_KEY && (value === "all" || value === "current")) {
      settings.dayView.sessions = value;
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
      unknownGroups: (kind) => {
        const { settings, eventIndex } = this.customCalendars;
        if (calendarProblems(settings, entry).length > 0) return []; // events cannot be read with a broken calendar
        return unknownGroups(entry.calendar, kind, eventIndex.getAll(entry).map((event) => event.entry));
      },
      removeFromNotes: (kind, name) => offerGroupRemoval(this.app, this.customCalendars.settings, entry, kind, name),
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

  /**
   * For calendars whose name is only a placeholder: their page opens with the cursor in the name.
   * A calendar that is ready-made or from a file needs nothing filled in, so it is only added to the list.
   */
  private addAndRename(calendar: CalendarDef): void {
    this.newCalendar = this.addCalendar(calendar);
    this.newItem = this.newCalendar.calendar;
  }

  private importCalendar(text: string): void {
    const calendar = calendarFromText(text);
    if (typeof calendar === "string") new Notice(calendar);
    else this.addCalendar(calendar);
  }

  private addCalendar(calendar: CalendarDef): CalendarEntry {
    const { settings } = this.customCalendars;
    const name = uniqueCalendarName(settings, calendar.name);
    const entry: CalendarEntry = { id: newCalendarId(), calendar: { ...calendar, name } };
    settings.calendars.push(entry);
    settings.defaultCalendarId ??= entry.id;
    this.customCalendars.requestSave();
    this.update();
    return entry;
  }

  /**
   * The edit, copy, export and delete buttons of every calendar.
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
      .setIcon("upload") // out of the vault
      .setTooltip("Export")
      .onClick(() => void saveFile(this.app, row, calendarFileName(entry.calendar.name), calendarToText(entry.calendar)));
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
