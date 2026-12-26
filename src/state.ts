import { type EventRef, Events } from "obsidian";
import { isValidDate } from "./core/calendar";
import type { CalDate } from "./core/types";
import { type CalendarEntry, type CustomCalendarsSettings, findEntry } from "./settings/data";

/** A day in one of the calendars. */
export interface Selection {
  entry: CalendarEntry;
  date: CalDate;
}

/**
 * Shared state of the calendar view and the day view: which day is selected in which calendar.
 * A calendar in Bases has a selected day of its own (src/views/bases-view.ts).
 *
 * It is kept outside the views on purpose. Views only subscribe and unsubscribe, so when one is closed and opened again,
 * it reads the selected day from here and no view is ever left "disconnected".
 */
export class CalendarState extends Events {
  private readonly selected = new Map<string, CalDate>();

  /** The calendar in which a day was selected last. The day view follows it. */
  private activeId: string | null = null;

  getActiveCalendar(settings: CustomCalendarsSettings): CalendarEntry | undefined {
    return findEntry(settings, this.activeId) ?? findEntry(settings, settings.defaultCalendarId);
  }

  /** The selected day, or the current date when nobody has selected anything yet. */
  getSelected(entry: CalendarEntry): CalDate {
    const date = this.selected.get(entry.id);
    // After the calendar is edited in the settings, the selected day may no longer exist.
    return date !== undefined && isValidDate(entry.calendar, date) ? date : entry.calendar.current;
  }

  select(entry: CalendarEntry, date: CalDate): void {
    this.remember({ entry, date });
    this.trigger("select", entry.id);
  }

  private remember({ entry, date }: Selection): void {
    this.selected.set(entry.id, date);
    this.activeId = entry.id;
  }

  /** Called after a day is selected; receives the id of the calendar in which it was selected. */
  onSelect(callback: (calendarId: string) => void): EventRef {
    return this.on("select", (id) => callback(String(id)));
  }

  /** The plugin is being turned off. Views in Bases stay open after it, see src/views/stale-views.ts. */
  shutDown(): void {
    this.trigger("shutdown");
  }

  onShutDown(callback: () => void): EventRef {
    return this.on("shutdown", callback);
  }

  /**
   * Announces that calendars changed (including the current date). When a day should be selected at the same time,
   * it comes with it, so that the views are redrawn once and not twice.
   */
  calendarsChanged(selection?: Selection): void {
    if (selection !== undefined) this.remember(selection);
    this.trigger("calendars", selection !== undefined);
  }

  onCalendarsChanged(callback: (isNewSelection: boolean) => void): EventRef {
    return this.on("calendars", (isNewSelection) => callback(isNewSelection === true));
  }
}
