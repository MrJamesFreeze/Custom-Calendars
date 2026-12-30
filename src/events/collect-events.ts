import { type App, type TFile, parseFrontMatterEntry } from "obsidian";
import { parseEvents } from "../core/event-parsing";
import { eventProblems } from "../core/events";
import { lookOf } from "../core/groups";
import type { EventEntry } from "../core/types";
import { type CalendarEntry, type CustomCalendarsSettings, calendarOfEvent } from "../settings/data";

/** An event ready to be displayed. */
export interface CalendarEvent {
  entry: EventEntry;
  name: string;
  /** Color of the category, or of the campaign for a session. */
  color: string | undefined;
  /** Icon of the same, if it has one. */
  icon: string | undefined;
  file: TFile;
  /** Position of the entry in the note (from 0). */
  index: number;
}

/** A note whose event cannot be displayed, and why. */
export interface EventIssue {
  file: TFile;
  problem: string;
}

/**
 * Collects the events of the given calendar from the notes.
 * Reads the frontmatter directly, because Bases do not pass on nested values (an object in a list) in a usable form.
 */
export function collectEvents(
  app: App,
  settings: CustomCalendarsSettings,
  calendar: CalendarEntry,
  files: readonly TFile[],
): { events: CalendarEvent[]; issues: EventIssue[] } {
  const events: CalendarEvent[] = [];
  const issues: EventIssue[] = [];

  for (const file of files) {
    const frontmatter: unknown = app.metadataCache.getFileCache(file)?.frontmatter;
    if (frontmatter === undefined) continue;
    const { entries, problems } = parseEvents(parseFrontMatterEntry(frontmatter, settings.eventProperty));
    for (const problem of problems) issues.push({ file, problem });

    for (const { index, entry } of entries) {
      const owner = calendarOfEvent(settings, entry.calendar);
      if (owner === undefined) {
        issues.push({ file, problem: entry.calendar === undefined ? "The event has no calendar." : `There is no calendar named "${entry.calendar}".` });
        continue;
      }
      if (owner.id !== calendar.id) continue; // belongs to another calendar, which is not an error

      const invalid = eventProblems(calendar.calendar, entry);
      if (invalid.length > 0) {
        for (const problem of invalid) issues.push({ file, problem });
        continue;
      }
      const look = lookOf(calendar.calendar, entry);
      events.push({ entry, name: entry.name ?? file.basename, color: look?.color, icon: look?.icon, file, index });
    }
  }
  return { events, issues };
}
