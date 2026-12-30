import { compareDates, validateCalendar } from "../core/calendar";
import { seasonWeather } from "../core/climate";
import { usableGroups } from "../core/groups";
import { NO_CHANGE, usableLandscapes, usualLandscapes } from "../core/landscapes";
import { sameName } from "../core/names";
import { PHASE_NAMES, evenPhaseDays, totalDays } from "../core/phase-days";
import type {
  CalDate,
  CalendarDef,
  CampaignDef,
  EraDef,
  GroupDef,
  LeapCondition,
  MonthDef,
  MoonDef,
  PhaseSpan,
  SeasonDef,
  SeasonWeather,
  TemperatureUnit,
  Trip,
  TripLeg,
  WeatherDef,
  WeatherOverride,
  Weekday,
} from "../core/types";
import { SKY_NAMES, WIND_NAMES, isTemperatureUnit } from "../core/weather-format";
import { weatherProblems } from "../core/weather";

// The data that the plugin saves to data.json, and loading it safely.
// The file may be from an older version, edited by hand or damaged, so every field is checked
// when it is loaded and missing values are filled in. Whether the calendar itself makes sense
// (existing dates, lengths of months...) is checked by validateCalendar and shown in the settings as a list of problems.

const SETTINGS_VERSION = 1;

export interface CalendarEntry {
  /** A stable identifier for the selection in the settings. The name of a calendar may change, its id does not. */
  id: string;
  calendar: CalendarDef;
}

/** Where the day view shows the name and the phase of a moon: next to its picture, or in a tooltip. */
export type MoonInfo = "beside" | "tooltip";

/** Which sessions the day view shows. Without a current campaign, it always shows all of them. */
export type ShownSessions = "all" | "current";

export interface DayViewSettings {
  moonInfo: MoonInfo;
  sessions: ShownSessions;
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
  /** The calendar that views show until the user picks another one, and that some commands work with. */
  defaultCalendarId: string | null;
  /** The property of a note that events are read from. */
  eventProperty: string;
  /** Folder for new notes with an event. Empty = where Obsidian puts new notes. */
  eventFolder: string;
  calendarView: CalendarViewSettings;
  dayView: DayViewSettings;
  temperatureUnit: TemperatureUnit;
  /** Events from notes with these tags are not in the calendar view and in the day view. Without "#". */
  hiddenTags: string[];
}

const DEFAULT_EVENT_PROPERTY = "event";

export function defaultSettings(): CustomCalendarsSettings {
  return {
    version: SETTINGS_VERSION,
    calendars: [],
    defaultCalendarId: null,
    eventProperty: DEFAULT_EVENT_PROPERTY,
    eventFolder: "",
    calendarView: { eventsPerDay: EVENTS_PER_DAY.default },
    dayView: { moonInfo: "beside", sessions: "all" },
    temperatureUnit: "celsius",
    hiddenTags: [],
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

function parseConditions(v: unknown): LeapCondition[] {
  return records(v).map((c) => {
    const condition: LeapCondition = { every: num(c.every, 1), offset: num(c.offset, 0) };
    if (c.exclude === true) condition.exclude = true;
    return condition;
  });
}

function parseMonth(v: Record<string, unknown>): MonthDef {
  const month: MonthDef = { name: str(v.name, ""), length: num(v.length, 30) };
  if (isRecord(v.appears)) month.appears = { conditions: parseConditions(v.appears.conditions) };
  if (isRecord(v.leap)) month.leap = { extraDays: num(v.leap.extraDays, 1), conditions: parseConditions(v.leap.conditions) };
  // Version 0.16.0 had a month of some years as a month with 0 days and leap days.
  if (month.length === 0 && month.leap !== undefined) {
    month.length = month.leap.extraDays;
    month.appears = { conditions: month.leap.conditions };
    delete month.leap;
  }
  if (v.outsideWeek === true) month.outsideWeek = true;
  return month;
}

function parseEra(v: Record<string, unknown>): EraDef {
  const era: EraDef = { name: str(v.name, ""), format: str(v.format, "{{year}}") };
  if (typeof v.startYear === "number" && Number.isFinite(v.startYear)) era.startYear = v.startYear;
  if (v.reverse === true) era.reverse = true;
  if (typeof v.yearZero === "boolean") era.yearZero = v.yearZero;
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
  const phases = records(v.phases).flatMap((phase): PhaseSpan[] => {
    const name = PHASE_NAMES.find((n) => n === phase.name);
    return name === undefined ? [] : [{ name, days: num(phase.days, 1) }];
  });
  // Versions 0.17.1 and 0.17.2 had a switch for a moon that is always full.
  if (v.alwaysFull === true) phases.push({ name: "full", days: Math.max(1, Math.round(moon.cycle)) });
  if (phases.length > 0) {
    moon.phases = phases;
    moon.cycle = totalDays(phases);
    delete moon.phaseDays;
  }
  return moon;
}

function parseSeason(v: Record<string, unknown>): SeasonDef {
  const season: SeasonDef = { name: str(v.name, ""), color: str(v.color, "#888888"), month: num(v.month, 1), day: num(v.day, 1) };
  if (isRecord(v.weather)) {
    const usual = seasonWeather(season);
    const { weather } = v;
    const percent = (key: keyof SeasonWeather): number => Math.min(100, Math.max(0, num(weather[key], usual[key])));
    season.weather = {
      low: num(weather.low, usual.low),
      high: num(weather.high, usual.high),
      precipitation: percent("precipitation"),
      overcast: percent("overcast"),
      strongWind: percent("strongWind"),
    };
  }
  return season;
}

/** Is `key` one of the keys of the object? Used for values that must be from a list. */
const isKeyOf = <T extends object>(object: T, key: unknown): key is keyof T => typeof key === "string" && Object.hasOwn(object, key);

/** For a date without some of its numbers. No calendar has such a day. */
const nowhere: CalDate = { year: 0, month: 0, day: 0 };

function parseWeather(v: unknown): WeatherDef | undefined {
  if (!isRecord(v)) return undefined;
  const overrides = records(v.overrides).flatMap((o): WeatherOverride[] => {
    if (!isRecord(o.date) || !isKeyOf(SKY_NAMES, o.sky) || !isKeyOf(WIND_NAMES, o.wind)) return [];
    const override: WeatherOverride = {
      date: parseDate(o.date, nowhere),
      temperature: num(o.temperature, 10),
      sky: o.sky,
      wind: o.wind,
      reach: Math.max(0, Math.round(num(o.reach, 0))),
    };
    if (isRecord(o.from)) override.from = parseDate(o.from, override.date);
    if (typeof o.landscape === "string" && o.landscape.trim() !== "") override.landscape = o.landscape;
    return [override];
  });
  // Versions before 0.24.0 had no landscapes. An empty list means that the user has deleted them.
  const landscapes = Array.isArray(v.landscapes)
    ? usableLandscapes(
        records(v.landscapes).map((l) => ({
          name: str(l.name, ""),
          warmer: num(l.warmer, NO_CHANGE.warmer),
          rain: Math.max(0, num(l.rain, NO_CHANGE.rain)),
          wind: Math.max(0, num(l.wind, NO_CHANGE.wind)),
        })),
      )
    : usualLandscapes();
  return { enabled: v.enabled === true, seed: Math.round(num(v.seed, 0)), overrides, landscapes, trips: parseTrips(v.trips) };
}

function parseTrips(v: unknown): Trip[] {
  const days = (value: unknown): number => Math.max(0, Math.round(num(value, 0)));
  return records(v)
    .flatMap((t): Trip[] => {
      const legs = records(t.legs).map((l): TripLeg => {
        const leg: TripLeg = { travel: days(l.travel) };
        if (typeof l.landscape === "string" && l.landscape.trim() !== "") leg.landscape = l.landscape;
        if (typeof l.stay === "number") leg.stay = days(l.stay);
        return leg;
      });
      return isRecord(t.start) && legs.length > 0 ? [{ start: parseDate(t.start, nowhere), legs, back: days(t.back) }] : [];
    })
    .sort((a, b) => compareDates(a.start, b.start));
}

function parseGroup(v: Record<string, unknown>): GroupDef {
  const group: GroupDef = { name: str(v.name, ""), color: str(v.color, "#888888") };
  const icon = str(v.icon, "");
  if (icon !== "") group.icon = icon;
  return group;
}

function parseCampaigns(v: unknown): CampaignDef[] {
  const campaigns = usableGroups(
    records(v).map((c): CampaignDef => {
      const trips = parseTrips(c.trips);
      return { ...parseGroup(c), ...(c.current === true ? { current: true } : {}), ...(trips.length > 0 ? { trips } : {}) };
    }),
  );
  const current = campaigns.find((campaign) => campaign.current === true);
  for (const campaign of campaigns) if (campaign !== current) delete campaign.current;
  return campaigns;
}

export function normalizeCalendar(raw: unknown): CalendarDef | undefined {
  if (!isRecord(raw)) return undefined;
  const weekdays: Weekday[] = records(raw.weekdays).map((w) => {
    const name = str(w.name, "");
    return { name, abbr: str(w.abbr, "") };
  });
  const seasons = records(raw.seasons).map(parseSeason);
  const moons = records(raw.moons).map(parseMoon);

  const weather = parseWeather(raw.weather);
  return {
    name: str(raw.name, "Calendar"),
    weekdays,
    weekRestartsEachMonth: raw.weekRestartsEachMonth === true,
    firstWeekday: num(raw.firstWeekday, 0),
    months: records(raw.months).map(parseMonth),
    eras: records(raw.eras).map(parseEra),
    seasons,
    moons,
    categories: usableGroups(records(raw.categories).map(parseGroup)),
    campaigns: parseCampaigns(raw.campaigns),
    current: parseDate(raw.current, { year: 1, month: 1, day: 1 }),
    ...(weather === undefined ? {} : { weather }),
  };
}

export function normalizeSettings(raw: unknown): CustomCalendarsSettings {
  const settings = defaultSettings();
  if (!isRecord(raw)) return settings;

  settings.eventProperty = str(raw.eventProperty, "").trim() || DEFAULT_EVENT_PROPERTY;
  settings.eventFolder = str(raw.eventFolder, "");
  if (isRecord(raw.calendarView)) settings.calendarView.eventsPerDay = toEventsPerDay(raw.calendarView.eventsPerDay);
  if (isRecord(raw.dayView) && raw.dayView.moonInfo === "tooltip") settings.dayView.moonInfo = "tooltip";
  if (isRecord(raw.dayView) && raw.dayView.sessions === "current") settings.dayView.sessions = "current";
  if (isTemperatureUnit(raw.temperatureUnit)) settings.temperatureUnit = raw.temperatureUnit;
  if (Array.isArray(raw.hiddenTags)) settings.hiddenTags = raw.hiddenTags.filter((tag): tag is string => typeof tag === "string" && tag !== "");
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

/**
 * The calendar that an event belongs to, by its name. An event without a name of a calendar does not belong to any,
 * not even to the default one: a change of the default calendar would move it to another world.
 */
export function calendarOfEvent(settings: CustomCalendarsSettings, name: string | undefined): CalendarEntry | undefined {
  if (name === undefined) return undefined;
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
  const problems = [...validateCalendar(entry.calendar), ...weatherProblems(entry.calendar)];
  if (entry.calendar.name.trim() !== "" && isNameTaken(settings, entry.calendar.name, entry.id)) {
    problems.unshift("Another calendar already uses this name. Events refer to calendars by name.");
  }
  return problems;
}
