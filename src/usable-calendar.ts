import { Notice } from "obsidian";
import { type CalendarEntry, type CustomCalendarsSettings, calendarProblems } from "./settings/data";

/** The same calendar when it can be worked with. Otherwise it tells the user what to do. */
export function usableCalendar(settings: CustomCalendarsSettings, calendar: CalendarEntry | undefined): CalendarEntry | undefined {
  if (calendar !== undefined && calendarProblems(settings, calendar).length === 0) return calendar;
  new Notice("Create a calendar in the plugin settings first, or fix the one that needs attention.");
  return undefined;
}
