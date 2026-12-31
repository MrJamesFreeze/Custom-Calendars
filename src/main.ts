import { Plugin, debounce } from "obsidian";
import { addCurrentDateCommands } from "./current-date";
import { offerRenames } from "./events/apply-renames";
import { openAddEvent } from "./events/event-actions";
import { EventIndex } from "./events/event-index";
import { headingAtCursor } from "./events/event-link";
import { addOldNotesCommand, offerAfterUpdate } from "./events/old-notes";
import { EVENT_PROPERTY_TYPE, registerEventWidget } from "./events/property-widget";
import { type CustomCalendarsSettings, defaultSettings, normalizeSettings } from "./settings/data";
import { isOldFormat, migrateSettings } from "./settings/migrate";
import { type NameSnapshot, takeNames } from "./settings/renames";
import { CustomCalendarsSettingTab } from "./settings/tab";
import { CalendarState, type Selection } from "./state";
import { BASES_VIEW_TYPE, CalendarBasesView, basesViewOptions } from "./views/bases-view";
import { CalendarView } from "./views/calendar-view";
import { DayView } from "./views/day-view";
import { HOVER_SOURCE } from "./views/shared";
import { reopenStaleViews } from "./views/stale-views";
import { CALENDAR_VIEW_TYPE, DAY_VIEW_TYPE, openCalendarView, openDayView } from "./views/view-types";

/**
 * Entry point of the plugin. Obsidian creates one instance when the plugin is turned on and calls onload.
 * Only the life cycle is here: loading and saving the settings, and registering the settings tab, the views and the commands.
 */
export default class CustomCalendarsPlugin extends Plugin {
  override settings: CustomCalendarsSettings = defaultSettings();

  /** The selected day and change notifications for all open views. */
  readonly state = new CalendarState();

  /** Events from all notes, for the calendar view and the day view. */
  readonly eventIndex = new EventIndex(this.app, () => this.settings);

  /** Names of calendars, categories and stories that the notes refer to right now (see src/settings/renames.ts). */
  private names: NameSnapshot = new Map();

  /** Can Obsidian show the event property as labels? */
  private hasWidget = false;
  private typedProperty: string | undefined;

  private settingTab: CustomCalendarsSettingTab | undefined;

  /** Are there changes in the settings that are not on the disk yet? */
  private unsaved = false;

  // Writing to the disk waits half a second after the last change, so that typing does not write after every letter.
  private readonly debouncedSave = debounce(() => void this.saveNow(), 500, true);

  override async onload(): Promise<void> {
    await this.loadSettings();
    this.hasWidget = registerEventWidget(this);
    this.assignPropertyType();
    this.settingTab = new CustomCalendarsSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);
    this.registerBasesView(BASES_VIEW_TYPE, {
      name: "Custom calendar",
      icon: "calendar-days",
      factory: (controller, containerEl) => new CalendarBasesView(controller, containerEl, this),
      options: (config) => basesViewOptions(this, config),
    });

    this.addChild(this.eventIndex);
    this.registerView(CALENDAR_VIEW_TYPE, (leaf) => new CalendarView(leaf, this));
    this.registerView(DAY_VIEW_TYPE, (leaf) => new DayView(leaf, this));
    this.registerHoverLinkSource(HOVER_SOURCE, { display: "Custom Calendars", defaultMod: true });
    this.app.workspace.onLayoutReady(() => {
      void reopenStaleViews(this.app);
      offerAfterUpdate(this);
    });
    this.addRibbonIcon("calendar-days", "Open calendar view", () => void openCalendarView(this.app));
    this.addRibbonIcon("calendar-1", "Open day view", () => void openDayView(this.app));
    this.addCommand({
      id: "open-calendar-view",
      name: "Open calendar view",
      callback: () => void openCalendarView(this.app),
    });
    this.addCommand({
      id: "open-day-view",
      name: "Open day view",
      callback: () => void openDayView(this.app),
    });
    this.addCommand({ id: "add-event", name: "Add event", callback: () => openAddEvent(this) });
    this.addCommand({
      id: "add-event-to-note",
      name: "Add event to the current note",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (file?.extension !== "md") return false;
        if (!checking) openAddEvent(this, { file, heading: headingAtCursor(this.app, file) });
        return true;
      },
    });
    addCurrentDateCommands(this);
    addOldNotesCommand(this);
  }

  private async loadSettings(): Promise<void> {
    const raw: unknown = await this.loadData();
    this.settings = normalizeSettings(migrateSettings(raw));
    this.names = takeNames(this.settings);
    if (!isOldFormat(raw)) return;
    this.unsaved = true; // so that they are converted only once
    await this.saveNow();
  }

  /** The settings file was changed by someone else, typically by sync from another device. */
  override async onExternalSettingsChange(): Promise<void> {
    await this.loadSettings();
    this.assignPropertyType();
    this.settingTab?.update();
    this.eventIndex.reset();
    this.state.calendarsChanged();
  }

  /** The settings tab was closed. Only now is it clear how a renaming turned out; while typing, every letter would count as one. */
  settingsClosed(): void {
    this.assignPropertyType();
    const before = this.names;
    this.names = takeNames(this.settings);
    // The settings window is just closing, so the question opens a moment later in the main window.
    window.setTimeout(() => offerRenames(this.app, this.settings, before), 100);
  }

  /** Tells Obsidian that the property with events has its own type, so that it does not have to be set by hand. */
  private assignPropertyType(): void {
    const { eventProperty } = this.settings;
    if (!this.hasWidget || this.typedProperty === eventProperty) return;
    this.typedProperty = eventProperty;
    this.registerPropertyType(eventProperty, EVENT_PROPERTY_TYPE);
  }

  override onunload(): void {
    // Changes still waiting to be written are saved right away.
    void this.saveNow();
    this.state.shutDown();
  }

  /**
   * Saves the settings in a moment (once typing stops) and redraws the views. Called after every change of calendars.
   * The views can turn to a selected day at the same time.
   */
  requestSave(selection?: Selection): void {
    this.unsaved = true;
    this.debouncedSave();
    this.eventIndex.reset();
    this.state.calendarsChanged(selection);
  }

  /** Saves the settings immediately. Does not write when nothing changed, so that it does not overwrite a file that sync, for example, has changed in the meantime. */
  async saveNow(): Promise<void> {
    this.debouncedSave.cancel();
    if (!this.unsaved) return;
    this.unsaved = false;
    await this.saveData(this.settings);
  }
}
