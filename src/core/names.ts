import type { CalendarDef, SeasonDef } from "./types";

// Names of the parts of a calendar. Only categories and campaigns need one, because events refer to them by name. Anything else can stay
// without a name and is called by its position ("Season 2"), so that such items can be told apart.

export function nameOrPosition(kind: string, name: string | undefined, index: number): string {
  return name === undefined || name.trim() === "" ? `${kind} ${index + 1}` : name;
}

/** Index from 0. */
export const weekdayName = (cal: CalendarDef, index: number): string => nameOrPosition("Weekday", cal.weekdays[index]?.name, index);

/** Index from 0. */
export const moonName = (cal: CalendarDef, index: number): string => nameOrPosition("Moon", cal.moons[index]?.name, index);

/** Index from 0. */
export const eraName = (cal: CalendarDef, index: number): string => nameOrPosition("Era", cal.eras[index]?.name, index);

export const seasonName = (cal: CalendarDef, season: SeasonDef): string =>
  nameOrPosition("Season", season.name, cal.seasons.indexOf(season));

/** Names that events refer to are compared regardless of letter case and of spaces around them. */
export const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

export const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
