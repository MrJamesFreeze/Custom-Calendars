import { type EventRef, Events } from "obsidian";
import { isValidDate } from "./core/calendar";
import type { CalDate } from "./core/types";
import { type CalendarEntry, type CustomCalendarsSettings, findEntry } from "./settings/data";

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
    this.selected.set(entry.id, date);
    this.activeId = entry.id;
    this.trigger("select", entry.id);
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

  /** Announces that calendars changed in the settings (including the current date). */
  calendarsChanged(): void {
    this.trigger("calendars");
  }

  onCalendarsChanged(callback: () => void): EventRef {
    return this.on("calendars", callback);
  }
}
