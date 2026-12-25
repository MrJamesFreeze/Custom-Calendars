import { type ParsedEvent, parseEvents } from "../core/event-parsing";
import type { EventEntry } from "../core/types";
import { type CalendarEntry, type CustomCalendarsSettings, calendarOfEvent, sameName } from "./data";

// Events in notes refer to a calendar and a category by name. When a name changes in the settings,
// this is where we find out what was renamed to what, and which entries are affected.
//
// Both calendars and categories are objects in the settings that survive renaming. It is therefore enough to remember
// the name of each object when the settings open and compare it after they close.

export type NameSnapshot = ReadonlyMap<object, string>;

export function takeNames(settings: CustomCalendarsSettings): NameSnapshot {
  const names = new Map<object, string>();
  for (const entry of settings.calendars) {
    names.set(entry, entry.calendar.name);
    for (const category of entry.calendar.categories) names.set(category, category.name);
  }
  return names;
}

interface Rename {
  from: string;
  to: string;
}

export interface Renames {
  calendars: Rename[];
  /** Renamed categories by the id of the calendar. */
  categories: Map<string, Rename[]>;
}

export function findRenames(before: NameSnapshot, settings: CustomCalendarsSettings): Renames {
  const renamed = (item: object, to: string): Rename[] => {
    const from = before.get(item);
    return from === undefined || from.trim() === "" || to.trim() === "" || sameName(from, to) ? [] : [{ from, to }];
  };
  const calendars: Rename[] = [];
  const categories = new Map<string, Rename[]>();
  for (const entry of settings.calendars) {
    calendars.push(...renamed(entry, entry.calendar.name));
    const own = entry.calendar.categories.flatMap((c) => renamed(c, c.name));
    if (own.length > 0) categories.set(entry.id, own);
  }
  return { calendars, categories };
}

export function hasRenames(renames: Renames): boolean {
  return renames.calendars.length > 0 || renames.categories.size > 0;
}

/** The entry with the new names, or undefined when the renaming does not affect it. */
export function renameInEntry(settings: CustomCalendarsSettings, renames: Renames, entry: EventEntry): EventEntry | undefined {
  const target = (list: Rename[] | undefined, name: string | undefined): string | undefined =>
    name === undefined ? undefined : list?.find((r) => sameName(r.from, name))?.to;

  const calendar = target(renames.calendars, entry.calendar);
  const owner = calendarOfEvent(settings, calendar ?? entry.calendar);
  const category = owner === undefined ? undefined : target(renames.categories.get(owner.id), entry.category);
  if (calendar === undefined && category === undefined) return undefined;
  return { ...entry, ...(calendar === undefined ? {} : { calendar }), ...(category === undefined ? {} : { category }) };
}

/** Entries of one note that need to be rewritten. */
export function renamedEntries(settings: CustomCalendarsSettings, renames: Renames, raw: unknown): ParsedEvent[] {
  return parseEvents(raw).entries.flatMap(({ index, entry }) => {
    const changed = renameInEntry(settings, renames, entry);
    return changed === undefined ? [] : [{ index, entry: changed }];
  });
}

// ---------- Removing a category ----------

/** Events of one note that name the category, already without it. */
export function withoutCategory(
  settings: CustomCalendarsSettings,
  calendar: CalendarEntry,
  category: string,
  raw: unknown,
): ParsedEvent[] {
  return parseEvents(raw).entries.flatMap(({ index, entry }) => {
    if (entry.category === undefined || !sameName(entry.category, category)) return [];
    // Another calendar may have a category of the same name.
    if (calendarOfEvent(settings, entry.calendar)?.id !== calendar.id) return [];
    const { category: _, ...rest } = entry;
    return [{ index, entry: rest }];
  });
}
