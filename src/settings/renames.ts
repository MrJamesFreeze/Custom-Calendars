import { type ParsedEvent, parseEvents } from "../core/event-parsing";
import type { EventEntry } from "../core/types";
import { type CustomCalendarsSettings, calendarOfEvent, sameName } from "./data";

// Události v poznámkách odkazují na kalendář a kategorii jejich názvem. Když se název v nastavení změní,
// tady se pozná, co se jak přejmenovalo, a kterých záznamů se to týká.
//
// Kalendáře i kategorie jsou v nastavení objekty, které přejmenování přežijí. Stačí si proto při otevření
// zapamatovat, jak se který objekt jmenoval, a po zavření to porovnat.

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
  /** Přejmenované kategorie podle id kalendáře. */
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

/** Záznam s novými názvy, nebo undefined, když se ho přejmenování netýká. */
export function renameInEntry(settings: CustomCalendarsSettings, renames: Renames, entry: EventEntry): EventEntry | undefined {
  const target = (list: Rename[] | undefined, name: string | undefined): string | undefined =>
    name === undefined ? undefined : list?.find((r) => sameName(r.from, name))?.to;

  const calendar = target(renames.calendars, entry.calendar);
  const owner = calendarOfEvent(settings, calendar ?? entry.calendar);
  const category = owner === undefined ? undefined : target(renames.categories.get(owner.id), entry.category);
  if (calendar === undefined && category === undefined) return undefined;
  return { ...entry, ...(calendar === undefined ? {} : { calendar }), ...(category === undefined ? {} : { category }) };
}

/** Záznamy z jedné poznámky, které je potřeba přepsat. */
export function renamedEntries(settings: CustomCalendarsSettings, renames: Renames, raw: unknown): ParsedEvent[] {
  return parseEvents(raw).entries.flatMap(({ index, entry }) => {
    const changed = renameInEntry(settings, renames, entry);
    return changed === undefined ? [] : [{ index, entry: changed }];
  });
}
