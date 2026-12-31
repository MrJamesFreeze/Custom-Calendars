import { compareDates } from "./calendar";
import { sameName } from "./names";
import type { CalDate, CalendarDef, EventEntry, GroupDef } from "./types";

// Categories and stories. An event names them and the calendar says what they look like. Both work the same way in the
// settings and in notes, only the views show sessions of stories differently.

const LISTS = { category: "categories", story: "stories" } as const;
export type GroupKind = keyof typeof LISTS;
export const GROUP_KINDS: readonly GroupKind[] = ["category", "story"];

export const groupsOf = (cal: CalendarDef, kind: GroupKind): GroupDef[] => cal[LISTS[kind]];

/** The same calendar with other categories, or with other stories. */
export const withGroups = (cal: CalendarDef, kind: GroupKind, groups: GroupDef[]): CalendarDef => ({ ...cal, [LISTS[kind]]: groups });

/** The category or the story that an event names, if the calendar has it. */
export function findGroup(cal: CalendarDef, kind: GroupKind, name: string | undefined): GroupDef | undefined {
  return name === undefined || name.trim() === "" ? undefined : groupsOf(cal, kind).find((group) => sameName(group.name, name));
}

/** Does the event name something that the calendar does not have? It may have been deleted, or written by hand. */
export function isUnknownGroup(cal: CalendarDef, kind: GroupKind, name: string | undefined): name is string {
  return name !== undefined && name.trim() !== "" && findGroup(cal, kind, name) === undefined;
}

/** Shown wherever an event names something that its calendar does not have. */
export const UNKNOWN_GROUP = (kind: GroupKind, name: string): string => `The ${kind} "${name}" does not exist in this calendar`;

/** What a calendar without a current story shows in place of its name. */
export const NO_STORY = "No story";

export interface UnknownGroup {
  name: string;
  /** How many events name it. */
  count: number;
}

/** Everything that the events name and the calendar does not have, sorted by name. */
export function unknownGroups(cal: CalendarDef, kind: GroupKind, entries: readonly EventEntry[]): UnknownGroup[] {
  const unknown: UnknownGroup[] = [];
  for (const { [kind]: named } of entries) {
    if (!isUnknownGroup(cal, kind, named)) continue;
    const known = unknown.find(({ name }) => sameName(name, named));
    if (known === undefined) unknown.push({ name: named.trim(), count: 1 });
    else known.count++;
  }
  return unknown.sort((a, b) => a.name.localeCompare(b.name));
}

/** The ones that events can refer to: with a name, and only the first one of each name. */
export function usableGroups<T extends GroupDef>(groups: readonly T[]): T[] {
  return groups.filter((g, i) => g.name.trim() !== "" && groups.findIndex((other) => sameName(other.name, g.name)) === i);
}

// ---------- Sessions ----------

export const isSession = (entry: EventEntry): boolean => entry.story !== undefined;

/** What gives an event its color and icon. For a session it is always the story, whatever its category is. */
export function lookOf(cal: CalendarDef, entry: EventEntry): GroupDef | undefined {
  return isSession(entry) ? findGroup(cal, "story", entry.story) : findGroup(cal, "category", entry.category);
}

/** Is it a session of the story? Without a story, any session will do. */
export const isSessionOf = (entry: EventEntry, story: GroupDef | undefined): boolean =>
  entry.story !== undefined && (story === undefined || sameName(entry.story, story.name));

/**
 * The session that goes on at the date, or the last one before it. Only the date in the world counts, because the plugin does
 * not know when it was played. From more sessions that start on the same day, it is the last one in the list.
 */
export function lastSession<T extends { entry: EventEntry }>(sessions: readonly T[], date: CalDate): T | undefined {
  let last: T | undefined;
  for (const session of sessions) {
    const { date: start } = session.entry;
    if (compareDates(start, date) > 0) continue;
    if (last === undefined || compareDates(start, last.entry.date) >= 0) last = session;
  }
  return last;
}

/** Sessions of one story. */
export interface StorySessions<T> {
  name: string;
  sessions: T[];
}

/**
 * Divides sessions by stories. The current story is first, so that its icon is visible even in a day with no room for all
 * of them. The others are in the order that they have in the settings, and the unknown ones are at the end.
 */
export function byStory<T extends { entry: EventEntry }>(cal: CalendarDef, sessions: readonly T[]): StorySessions<T>[] {
  const stories: StorySessions<T>[] = [];
  for (const session of sessions) {
    const { story = "" } = session.entry;
    const known = stories.find(({ name }) => sameName(name, story));
    if (known === undefined) stories.push({ name: findGroup(cal, "story", story)?.name ?? story, sessions: [session] });
    else known.sessions.push(session);
  }
  const position = ({ name }: StorySessions<T>): number => {
    const index = cal.stories.findIndex((story) => sameName(story.name, name));
    if (index === -1) return cal.stories.length;
    return cal.stories[index]?.current === true ? -1 : index;
  };
  return stories.sort((a, b) => position(a) - position(b));
}
