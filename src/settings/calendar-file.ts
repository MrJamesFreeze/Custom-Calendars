import type { CalendarDef } from "../core/types";
import { normalizeCalendar } from "./data";

// A calendar in a file of its own, for a backup, another vault or a friend.
// It has everything from the settings of the calendar. Events are not in it, they stay in the notes.

/** Tells our files from other JSON files. */
const FORMAT = "custom-calendars";
/** To be raised when older versions of the plugin could no longer read the file correctly. */
const VERSION = 1;

export function calendarToText(calendar: CalendarDef): string {
  return `${JSON.stringify({ format: FORMAT, version: VERSION, calendar }, null, 2)}\n`;
}

/** The calendar from the text of a file, or a sentence for the user why it cannot be read. */
export function calendarFromText(text: string): CalendarDef | string {
  const notOurs = "This file is not a calendar exported from this plugin.";
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return notOurs;
  }
  if (typeof data !== "object" || data === null) return notOurs;
  const { format, version, calendar } = data as Record<string, unknown>;
  if (format !== FORMAT || typeof version !== "number") return notOurs;
  if (version > VERSION) return "This file is from a newer version of the plugin. Update the plugin first.";
  // The file may have been edited by hand, so it gets the same checks as the saved settings.
  return normalizeCalendar(calendar) ?? notOurs;
}

/** Name of the file without characters that some system does not allow. */
export function calendarFileName(name: string): string {
  const safe = name.replace(/[\\/:*?"<>|#^[\]\p{Cc}]/gu, " ").replace(/\s+/g, " ").replace(/^[. ]+|[. ]+$/g, "");
  return `${safe === "" ? "Calendar" : safe}.json`;
}
