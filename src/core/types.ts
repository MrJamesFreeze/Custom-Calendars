// Basic data types of the calendar.
// The whole core (the src/core folder) is pure logic that does not depend on Obsidian,
// so it can be tested on its own, without running the app.

/**
 * A date in a particular calendar. Months and days are numbered from 1.
 * The year is a whole number in "astronomical" numbering: year 1 follows year 0, and the year before year 0 is -1.
 * In the Gregorian calendar, year 0 is therefore 1 BC and year -43 is 44 BC.
 * How the year is displayed (AD, BC, CY 996...) is up to the eras, see EraDef.
 */
export interface CalDate {
  year: number;
  month: number;
  day: number;
}

export interface Weekday {
  name: string;
  /** Short name in the calendar grid, e.g. "STA". */
  abbr: string;
}

/**
 * One leap year condition: the year matches when (year + offset) % every === 0.
 * With `exclude`, a matching year is not a leap year.
 */
export interface LeapCondition {
  every: number;
  offset: number;
  exclude?: boolean;
}

/**
 * A leap day rule that belongs to a month: in leap years the month has `extraDays` more days.
 * Conditions are evaluated in order and the last one that matches the year decides.
 * Gregorian calendar: [every 4 years] [except every 100] [but every 400 again].
 */
export interface LeapRule {
  extraDays: number;
  conditions: LeapCondition[];
}

export interface MonthDef {
  name: string;
  length: number;
  leap?: LeapRule;
}

/**
 * An era determines how a year is written and where its count starts.
 * - The first era also covers all years before the start of the second one.
 * - The other eras must have a `startYear` (first year of the era in astronomical numbering), in ascending order.
 * - `reverse`: years of the era count towards the start of the next era (BC: 1, 2, 3... backwards).
 * - `{{year}}` in `format` is replaced by the number of the year in this era. An empty `format` means just the number.
 */
export interface EraDef {
  name: string;
  format: string;
  startYear?: number;
  reverse?: boolean;
}

/** A season. Starts on the given day and lasts until the next one starts (around the end of the year too). */
export interface SeasonDef {
  name: string;
  color: string;
  month: number;
  day: number;
}

/** How many days after the new moon the other main phases happen. They must follow one another and fit into the cycle. */
export interface PhaseDays {
  firstQuarter: number;
  full: number;
  lastQuarter: number;
}

export interface MoonDef {
  name: string;
  /** Length of one whole cycle in days. May be a decimal number (the real Moon has 29.530589 days). */
  cycle: number;
  /** Shift of the phase in days (may be a decimal number). The moon is new when (ordinal of the day - offset) % cycle === 0. */
  offset: number;
  /** Only for a moon that does not wax and wane evenly. Without it, the phases are always a quarter of the cycle apart. */
  phaseDays?: PhaseDays;
  faceColor: string;
  shadowColor: string;
}

export interface CategoryDef {
  name: string;
  color: string;
}

export interface CalendarDef {
  name: string;
  weekdays: Weekday[];
  /** true: every month starts again on the first day of the week. false: weeks run across month boundaries. */
  weekRestartsEachMonth: boolean;
  /** Which weekday is day 1 of month 1 of year 1 (index into `weekdays`, from 0). */
  firstWeekday: number;
  months: MonthDef[];
  eras: EraDef[];
  seasons: SeasonDef[];
  moons: MoonDef[];
  categories: CategoryDef[];
  /** The current date of the world. */
  current: CalDate;
}

export type RepeatUnit = "day" | "week" | "month" | "year";

export interface Repeat {
  every: number;
  unit: RepeatUnit;
  /** The last date on which a repetition may still start. */
  until?: CalDate;
}

/** One entry in the `event` property of a note. */
export interface EventEntry {
  date: CalDate;
  end?: CalDate;
  repeat?: Repeat;
  /** Name of the calendar. When missing, the default calendar is used. */
  calendar?: string;
  /** Displayed name. When missing, the name of the file is used. */
  name?: string;
  category?: string;
}
