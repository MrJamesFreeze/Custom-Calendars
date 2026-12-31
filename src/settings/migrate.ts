import { usualLandscapes } from "../core/landscapes";
import { type Raw, isRecord, num, records } from "./raw";

// Converts data of older versions of the plugin to the current format, once, right after they are read. This is the only
// place that knows older formats of settings and calendar files (those in notes are in src/core/old-events.ts).
//
// For a new format, raise FORMAT and add a step from the version before it.

/**
 * Version of the format of the settings and of calendars in files.
 * - 1: plugin 0.23.0 and older
 * - 2: campaigns are called stories
 */
export const FORMAT = 2;

const versionOf = (raw: Raw): number => num(raw.version, 1);

/** Are the saved settings from an older version? A new installation has none. */
export const isOldFormat = (raw: unknown): raw is Raw => isRecord(raw) && versionOf(raw) < FORMAT;

/** Settings in the current format. Whatever is not from an older version is returned as it is. */
export function migrateSettings(raw: unknown): unknown {
  if (!isOldFormat(raw)) return raw;
  const calendars = records(raw.calendars).map((entry) => ({ ...entry, calendar: migrateCalendar(entry.calendar, versionOf(raw)) }));
  // Notes are changed only after the user agrees, see src/events/old-notes.ts.
  return { ...raw, version: FORMAT, calendars, oldNotes: true };
}

export function migrateCalendar(raw: unknown, version: number): unknown {
  return isRecord(raw) && version < 2 ? calendarFrom1(raw) : raw;
}

function calendarFrom1({ campaigns, ...calendar }: Raw): Raw {
  return {
    ...calendar,
    stories: campaigns,
    months: records(calendar.months).map(monthFrom1),
    moons: records(calendar.moons).map(moonFrom1),
    ...(isRecord(calendar.weather) ? { weather: { landscapes: usualLandscapes(), ...calendar.weather } } : {}),
  };
}

/** Version 0.16.0 had a month of some years as a month with 0 days and leap days. */
function monthFrom1({ leap, ...month }: Raw): Raw {
  if (month.length === 0 && isRecord(leap)) return { ...month, length: num(leap.extraDays, 1), appears: { conditions: leap.conditions } };
  return leap === undefined ? month : { ...month, leap };
}

/** Versions 0.17.1 and 0.17.2 had a switch for a moon that is always full. */
function moonFrom1({ alwaysFull, ...moon }: Raw): Raw {
  if (alwaysFull !== true) return moon;
  return { ...moon, phases: [...records(moon.phases), { name: "full", days: Math.max(1, Math.round(num(moon.cycle, 28))) }] };
}
