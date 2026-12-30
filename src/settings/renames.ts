import { type ParsedEvent, parseEvents } from "../core/event-parsing";
import { GROUP_KINDS, type GroupKind, groupsOf } from "../core/groups";
import { sameName } from "../core/names";
import type { EventEntry } from "../core/types";
import { type CalendarEntry, type CustomCalendarsSettings, calendarOfEvent } from "./data";

// Events in notes refer to a calendar, a category and a campaign by name. When a name changes in the settings,
// this is where we find out what was renamed to what, and which entries are affected.
//
// All of them are objects in the settings that survive renaming. It is therefore enough to remember
// the name of each object when the settings open and compare it after they close.

export type NameSnapshot = ReadonlyMap<object, string>;

export function takeNames(settings: CustomCalendarsSettings): NameSnapshot {
  const names = new Map<object, string>();
  for (const entry of settings.calendars) {
    names.set(entry, entry.calendar.name);
    for (const kind of GROUP_KINDS) for (const group of groupsOf(entry.calendar, kind)) names.set(group, group.name);
  }
  return names;
}

interface Rename {
  from: string;
  to: string;
}

export interface Renames {
  calendars: Rename[];
  /** Renamed categories and campaigns by the id of the calendar. */
  groups: Record<GroupKind, Map<string, Rename[]>>;
}

export function findRenames(before: NameSnapshot, settings: CustomCalendarsSettings): Renames {
  const renamed = (item: object, to: string): Rename[] => {
    const from = before.get(item);
    return from === undefined || from.trim() === "" || to.trim() === "" || sameName(from, to) ? [] : [{ from, to }];
  };
  const calendars: Rename[] = [];
  const groups: Renames["groups"] = { category: new Map(), campaign: new Map() };
  for (const entry of settings.calendars) {
    calendars.push(...renamed(entry, entry.calendar.name));
    for (const kind of GROUP_KINDS) {
      const own = groupsOf(entry.calendar, kind).flatMap((group) => renamed(group, group.name));
      if (own.length > 0) groups[kind].set(entry.id, own);
    }
  }
  return { calendars, groups };
}

/** Everything that was renamed, one after another. */
export const allRenames = ({ calendars, groups }: Renames): Rename[] => [
  ...calendars,
  ...GROUP_KINDS.flatMap((kind) => [...groups[kind].values()].flat()),
];

/** The entry with the new names, or undefined when the renaming does not affect it. */
function renameInEntry(settings: CustomCalendarsSettings, renames: Renames, entry: EventEntry): EventEntry | undefined {
  const target = (list: Rename[] | undefined, name: string | undefined): string | undefined =>
    name === undefined ? undefined : list?.find((r) => sameName(r.from, name))?.to;

  const calendar = target(renames.calendars, entry.calendar);
  const owner = calendarOfEvent(settings, calendar ?? entry.calendar);
  const changed: Partial<EventEntry> = {};
  if (calendar !== undefined) changed.calendar = calendar;
  for (const kind of GROUP_KINDS) {
    const name = owner === undefined ? undefined : target(renames.groups[kind].get(owner.id), entry[kind]);
    if (name !== undefined) changed[kind] = name;
  }
  return Object.keys(changed).length === 0 ? undefined : { ...entry, ...changed };
}

/** Entries of one note that need to be rewritten. */
export function renamedEntries(settings: CustomCalendarsSettings, renames: Renames, raw: unknown): ParsedEvent[] {
  return parseEvents(raw).entries.flatMap(({ index, entry }) => {
    const changed = renameInEntry(settings, renames, entry);
    return changed === undefined ? [] : [{ index, entry: changed }];
  });
}

// ---------- Removing a category or a campaign ----------

/** Events of one note that name it, already without it. */
export function withoutGroup(
  settings: CustomCalendarsSettings,
  calendar: CalendarEntry,
  kind: GroupKind,
  name: string,
  raw: unknown,
): ParsedEvent[] {
  return parseEvents(raw).entries.flatMap(({ index, entry }) => {
    const named = entry[kind];
    if (named === undefined || !sameName(named, name)) return [];
    // Another calendar may have one of the same name.
    if (calendarOfEvent(settings, entry.calendar)?.id !== calendar.id) return [];
    const { [kind]: _, ...rest } = entry;
    return [{ index, entry: rest }];
  });
}
