import { validateCalendar } from "../core/calendar";
import { evenPhaseDays } from "../core/phase-days";
import type {
  CalDate,
  CalendarDef,
  CategoryDef,
  EraDef,
  LeapCondition,
  LeapRule,
  MonthDef,
  MoonDef,
  SeasonDef,
  Weekday,
} from "../core/types";

// The data that the plugin saves to data.json, and loading it safely.
// The file may be from an older version, edited by hand or damaged, so every field is checked
// when it is loaded and missing values are filled in. Whether the calendar itself makes sense
// (existing dates, lengths of months...) is checked by validateCalendar and shown in the settings as a list of problems.

export const SETTINGS_VERSION = 1;

export interface CalendarEntry {
  /** A stable identifier for the selection in the settings. The name of a calendar may change, its id does not. */
  id: string;
  calendar: CalendarDef;
}

/** Where the day view shows the name and the phase of a moon: next to its picture, or in a tooltip. */
export type MoonInfo = "beside" | "tooltip";

export interface DayViewSettings {
  moonInfo: MoonInfo;
}

/** How many events a day of a wide week or month shows by their names. It decides how tall the days are. */
export const EVENTS_PER_DAY = { min: 1, max: 10, default: 3 };

export interface CalendarViewSettings {
  eventsPerDay: number;
}

/** A number of events from a file, which may have been edited by hand. */
export function toEventsPerDay(value: unknown): number {
  const { min, max, default: fallback } = EVENTS_PER_DAY;
  return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
}

export interface CustomCalendarsSettings {
  version: number;
  calendars: CalendarEntry[];
  /** The calendar used for events that do not name one. */
  defaultCalendarId: string | null;
  /** The property of a note that events are read from. */
  eventProperty: string;
  /** Folder for new notes with an event. Empty = where Obsidian puts new notes. */
  eventFolder: string;
  calendarView: CalendarViewSettings;
  dayView: DayViewSettings;
}

export const DEFAULT_EVENT_PROPERTY = "event";

export function defaultSettings(): CustomCalendarsSettings {
  return {
    version: SETTINGS_VERSION,
    calendars: [],
    defaultCalendarId: null,
    eventProperty: DEFAULT_EVENT_PROPERTY,
    eventFolder: "",
    calendarView: { eventsPerDay: EVENTS_PER_DAY.default },
    dayView: { moonInfo: "beside" },
  };
}

export function newCalendarId(): string {
  return crypto.randomUUID();
}

// ---------- Loading ----------

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback: string): string => (typeof v === "string" ? v : fallback);
const num = (v: unknown, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const records = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isRecord) : []);

function parseDate(v: unknown, fallback: CalDate): CalDate {
  if (!isRecord(v)) return { ...fallback };
  return { year: num(v.year, fallback.year), month: num(v.month, fallback.month), day: num(v.day, fallback.day) };
}

function parseLeap(v: unknown): LeapRule | undefined {
  if (!isRecord(v)) return undefined;
  const conditions: LeapCondition[] = records(v.conditions).map((c) => {
    const condition: LeapCondition = { every: num(c.every, 1), offset: num(c.offset, 0) };
    if (c.exclude === true) condition.exclude = true;
    return condition;
  });
  return { extraDays: num(v.extraDays, 1), conditions };
}

function parseMonth(v: Record<string, unknown>): MonthDef {
  const month: MonthDef = { name: str(v.name, ""), length: num(v.length, 30) };
  const leap = parseLeap(v.leap);
  if (leap !== undefined) month.leap = leap;
  return month;
}

function parseEra(v: Record<string, unknown>): EraDef {
  const era: EraDef = { name: str(v.name, ""), format: str(v.format, "{{year}}") };
  if (typeof v.startYear === "number" && Number.isFinite(v.startYear)) era.startYear = v.startYear;
  if (v.reverse === true) era.reverse = true;
  return era;
}

function parseMoon(v: Record<string, unknown>): MoonDef {
  const moon: MoonDef = {
    name: str(v.name, ""),
    cycle: num(v.cycle, 28),
    offset: num(v.offset, 0),
    faceColor: str(v.faceColor, "#ffffff"),
    shadowColor: str(v.shadowColor, "#000000"),
  };
  if (isRecord(v.phaseDays)) {
    const even = evenPhaseDays(moon.cycle);
    moon.phaseDays = {
      firstQuarter: num(v.phaseDays.firstQuarter, even.firstQuarter),
      full: num(v.phaseDays.full, even.full),
      lastQuarter: num(v.phaseDays.lastQuarter, even.lastQuarter),
    };
  }
  return moon;
}

export function normalizeCalendar(raw: unknown): CalendarDef | undefined {
  if (!isRecord(raw)) return undefined;
  const weekdays: Weekday[] = records(raw.weekdays).map((w) => {
    const name = str(w.name, "");
    return { name, abbr: str(w.abbr, "") };
  });
  const seasons: SeasonDef[] = records(raw.seasons).map((s) => ({
    name: str(s.name, ""),
    color: str(s.color, "#888888"),
    month: num(s.month, 1),
    day: num(s.day, 1),
  }));
  const moons = records(raw.moons).map(parseMoon);
  const categories: CategoryDef[] = records(raw.categories).map((c) => ({
    name: str(c.name, ""),
    color: str(c.color, "#888888"),
  }));

  return {
    name: str(raw.name, "Calendar"),
    weekdays,
    weekRestartsEachMonth: raw.weekRestartsEachMonth === true,
    firstWeekday: num(raw.firstWeekday, 0),
    months: records(raw.months).map(parseMonth),
    eras: records(raw.eras).map(parseEra),
    seasons,
    moons,
    categories,
    current: parseDate(raw.current, { year: 1, month: 1, day: 1 }),
  };
}

export function normalizeSettings(raw: unknown): CustomCalendarsSettings {
  const settings = defaultSettings();
  if (!isRecord(raw)) return settings;

  settings.eventProperty = str(raw.eventProperty, "").trim() || DEFAULT_EVENT_PROPERTY;
  settings.eventFolder = str(raw.eventFolder, "");
  if (isRecord(raw.calendarView)) settings.calendarView.eventsPerDay = toEventsPerDay(raw.calendarView.eventsPerDay);
  if (isRecord(raw.dayView) && raw.dayView.moonInfo === "tooltip") settings.dayView.moonInfo = "tooltip";
  const usedIds = new Set<string>();
  for (const item of records(raw.calendars)) {
    const calendar = normalizeCalendar(item.calendar);
    if (calendar === undefined) continue;
    let id = str(item.id, "");
    if (id === "" || usedIds.has(id)) id = newCalendarId();
    usedIds.add(id);
    settings.calendars.push({ id, calendar });
  }

  const wanted = str(raw.defaultCalendarId, "");
  const first = settings.calendars[0];
  settings.defaultCalendarId = settings.calendars.some((c) => c.id === wanted) ? wanted : (first?.id ?? null);
  return settings;
}

// ---------- Working with calendars ----------

export function findEntry(settings: CustomCalendarsSettings, id: string | null): CalendarEntry | undefined {
  return settings.calendars.find((c) => c.id === id);
}

export function getDefaultCalendar(settings: CustomCalendarsSettings): CalendarDef | undefined {
  return findEntry(settings, settings.defaultCalendarId)?.calendar;
}

/** Names of calendars and categories are compared regardless of letter case and of spaces around them. */
export const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The calendar that an event belongs to: by its name, or the default one when the event has none. */
export function calendarOfEvent(settings: CustomCalendarsSettings, name: string | undefined): CalendarEntry | undefined {
  if (name === undefined) return findEntry(settings, settings.defaultCalendarId);
  return settings.calendars.find((c) => sameName(c.calendar.name, name));
}

/** A name that no calendar uses yet ("New calendar", "New calendar 2"...). */
export function uniqueCalendarName(settings: CustomCalendarsSettings, base: string): string {
  const taken = new Set(settings.calendars.map((c) => c.calendar.name.trim().toLowerCase()));
  if (!taken.has(base.trim().toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base} ${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Does another calendar already use the name? */
export function isNameTaken(settings: CustomCalendarsSettings, name: string, exceptId: string): boolean {
  return settings.calendars.some((c) => c.id !== exceptId && sameName(c.calendar.name, name));
}

/** Problems of a calendar, including that its name must be unique among calendars (events refer to it by name). */
export function calendarProblems(settings: CustomCalendarsSettings, entry: CalendarEntry): string[] {
  const problems = validateCalendar(entry.calendar);
  if (entry.calendar.name.trim() !== "" && isNameTaken(settings, entry.calendar.name, entry.id)) {
    problems.unshift("Another calendar already uses this name. Events refer to calendars by name.");
  }
  return problems;
}
