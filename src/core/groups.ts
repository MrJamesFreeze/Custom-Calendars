import { sameName } from "./names";
import type { CalendarDef, EventEntry, GroupDef } from "./types";

// Categories and campaigns. An event names them and the calendar says what they look like. Both work the same way in the
// settings and in notes, only the views show sessions of campaigns differently.

const LISTS = { category: "categories", campaign: "campaigns" } as const;
export type GroupKind = keyof typeof LISTS;
export const GROUP_KINDS: readonly GroupKind[] = ["category", "campaign"];

export const groupsOf = (cal: CalendarDef, kind: GroupKind): GroupDef[] => cal[LISTS[kind]];

/** The same calendar with other categories, or with other campaigns. */
export const withGroups = (cal: CalendarDef, kind: GroupKind, groups: GroupDef[]): CalendarDef => ({ ...cal, [LISTS[kind]]: groups });

/** The category or the campaign that an event names, if the calendar has it. */
export function findGroup(cal: CalendarDef, kind: GroupKind, name: string | undefined): GroupDef | undefined {
  return name === undefined || name.trim() === "" ? undefined : groupsOf(cal, kind).find((group) => sameName(group.name, name));
}

/** Does the event name something that the calendar does not have? It may have been deleted, or written by hand. */
export function isUnknownGroup(cal: CalendarDef, kind: GroupKind, name: string | undefined): name is string {
  return name !== undefined && name.trim() !== "" && findGroup(cal, kind, name) === undefined;
}

/** Shown wherever an event names something that its calendar does not have. */
export const UNKNOWN_GROUP = (kind: GroupKind, name: string): string => `The ${kind} "${name}" does not exist in this calendar`;

/** What a calendar without a current campaign shows in place of its name. */
export const NO_CAMPAIGN = "No campaign";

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

export const isSession = (entry: EventEntry): boolean => entry.campaign !== undefined;

/** What gives an event its color and icon. For a session it is always the campaign, whatever its category is. */
export function lookOf(cal: CalendarDef, entry: EventEntry): GroupDef | undefined {
  return isSession(entry) ? findGroup(cal, "campaign", entry.campaign) : findGroup(cal, "category", entry.category);
}

/** Sessions of one campaign. */
export interface CampaignSessions<T> {
  name: string;
  sessions: T[];
}

/**
 * Divides sessions by campaigns. The current campaign is first, so that its icon is visible even in a day with no room for all
 * of them. The others are in the order that they have in the settings, and the unknown ones are at the end.
 */
export function byCampaign<T extends { entry: EventEntry }>(cal: CalendarDef, sessions: readonly T[]): CampaignSessions<T>[] {
  const campaigns: CampaignSessions<T>[] = [];
  for (const session of sessions) {
    const { campaign = "" } = session.entry;
    const known = campaigns.find(({ name }) => sameName(name, campaign));
    if (known === undefined) campaigns.push({ name: findGroup(cal, "campaign", campaign)?.name ?? campaign, sessions: [session] });
    else known.sessions.push(session);
  }
  const position = ({ name }: CampaignSessions<T>): number => {
    const index = cal.campaigns.findIndex((campaign) => sameName(campaign.name, name));
    if (index === -1) return cal.campaigns.length;
    return cal.campaigns[index]?.current === true ? -1 : index;
  };
  return campaigns.sort((a, b) => position(a) - position(b));
}
