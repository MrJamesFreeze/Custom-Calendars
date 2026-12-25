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

// Data, která plugin ukládá do data.json, a jejich bezpečné načtení.
// Soubor může být starší verze, ručně upravený nebo poškozený, proto se při načtení
// každé pole zkontroluje a chybějící hodnoty se doplní. Samotná kontrola smysluplnosti kalendáře
// (existující data, délky měsíců...) je v validateCalendar a v nastavení se ukazuje jako seznam problémů.

export const SETTINGS_VERSION = 1;

export interface CalendarEntry {
  /** Stabilní identifikátor pro výběr v nastavení. Název kalendáře se může měnit, id ne. */
  id: string;
  calendar: CalendarDef;
}

export interface CustomCalendarsSettings {
  version: number;
  calendars: CalendarEntry[];
  /** Kalendář, který se použije u událostí bez uvedeného kalendáře. */
  defaultCalendarId: string | null;
  /** Property v poznámce, ze které se čtou události. */
  eventProperty: string;
  /** Složka pro nové poznámky s událostí. Prázdná = tam, kam Obsidian ukládá nové poznámky. */
  eventFolder: string;
}

export const DEFAULT_EVENT_PROPERTY = "event";

export function defaultSettings(): CustomCalendarsSettings {
  return { version: SETTINGS_VERSION, calendars: [], defaultCalendarId: null, eventProperty: DEFAULT_EVENT_PROPERTY, eventFolder: "" };
}

export function newCalendarId(): string {
  return crypto.randomUUID();
}

// ---------- Načtení ----------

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

// ---------- Práce s kalendáři ----------

export function findEntry(settings: CustomCalendarsSettings, id: string | null): CalendarEntry | undefined {
  return settings.calendars.find((c) => c.id === id);
}

export function getDefaultCalendar(settings: CustomCalendarsSettings): CalendarDef | undefined {
  return findEntry(settings, settings.defaultCalendarId)?.calendar;
}

/** Názvy kalendářů a kategorií se porovnávají bez ohledu na velikost písmen a mezery na krajích. */
export const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Kalendář, do kterého patří událost: podle názvu, a když v ní název není, tak výchozí. */
export function calendarOfEvent(settings: CustomCalendarsSettings, name: string | undefined): CalendarEntry | undefined {
  if (name === undefined) return findEntry(settings, settings.defaultCalendarId);
  return settings.calendars.find((c) => sameName(c.calendar.name, name));
}

/** Název, který ještě žádný kalendář nepoužívá ("New calendar", "New calendar 2"...). */
export function uniqueCalendarName(settings: CustomCalendarsSettings, base: string): string {
  const taken = new Set(settings.calendars.map((c) => c.calendar.name.trim().toLowerCase()));
  if (!taken.has(base.trim().toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base} ${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Používá název už jiný kalendář? */
export function isNameTaken(settings: CustomCalendarsSettings, name: string, exceptId: string): boolean {
  return settings.calendars.some((c) => c.id !== exceptId && sameName(c.calendar.name, name));
}

/** Problémy kalendáře včetně toho, že jeho název musí být mezi kalendáři jedinečný (události na něj odkazují jménem). */
export function calendarProblems(settings: CustomCalendarsSettings, entry: CalendarEntry): string[] {
  const problems = validateCalendar(entry.calendar);
  if (entry.calendar.name.trim() !== "" && isNameTaken(settings, entry.calendar.name, entry.id)) {
    problems.unshift("Another calendar already uses this name. Events refer to calendars by name.");
  }
  return problems;
}
