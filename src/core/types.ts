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
  /** Short name in the calendar grid, e.g. "STA". Without it, a short name is made from the full one. */
  abbr?: string;
}

/**
 * One condition of a rule about years: the year matches when (year + offset) % every === 0.
 * With `exclude`, the rule does not apply to a matching year.
 */
export interface LeapCondition {
  every: number;
  offset: number;
  exclude?: boolean;
}

/**
 * In which years something happens. Conditions are evaluated in order and the last one that matches the year decides.
 * Leap years of the Gregorian calendar: [every 4 years] [except every 100] [but every 400 again].
 */
export interface YearRule {
  conditions: LeapCondition[];
}

/** In leap years the month has `extraDays` more days. */
export interface LeapRule extends YearRule {
  extraDays: number;
}

export interface MonthDef {
  name: string;
  length: number;
  /** For a month that exists only in some years (Shieldmeet in Faerûn). Without it, the month exists every year. */
  appears?: YearRule;
  /** In a month with `appears`, the rule counts the years in which the month exists: every 2 = every other time. */
  leap?: LeapRule;
  /** Its days have no weekday, and the week goes on after them as if they were not there (Midwinter in Faerûn). */
  outsideWeek?: boolean;
}

/**
 * An era determines how a year is written and where its count starts.
 * - The first era also covers all years before the start of the second one.
 * - The other eras must have a `startYear` (first year of the era in astronomical numbering), in ascending order.
 * - `reverse`: years of the era count towards the start of the next era (BC: 1, 2, 3... backwards).
 * - `yearZero`: whether there is a year 0. In the first era it comes between -1 and 1 and the default is true. The other
 *   eras then start with it instead of 1, and the default is false. Years that count down (`reverse`) never have it.
 * - `{{year}}` in `format` is replaced by the number of the year in this era. An empty `format` means just the number.
 */
export interface EraDef {
  name: string;
  format: string;
  startYear?: number;
  reverse?: boolean;
  yearZero?: boolean;
}

/** A season. Starts on the given day and lasts until the next one starts (around the end of the year too). */
export interface SeasonDef {
  name: string;
  color: string;
  month: number;
  day: number;
  /** Until it is set, the usual weather by the name of the season is used (src/core/climate.ts). */
  weather?: SeasonWeather;
}

/** What the weather is like in a season. Temperatures are in degrees Celsius, the rest is in percent of days. */
export interface SeasonWeather {
  low: number;
  high: number;
  precipitation: number;
  /** How many of the days without precipitation are overcast. */
  overcast: number;
  strongWind: number;
}

export type Sky =
  | "clear"
  | "partlyCloudy"
  | "overcast"
  | "fog"
  | "lightRain"
  | "heavyRain"
  | "thunderstorm"
  | "lightSnow"
  | "heavySnow"
  | "blizzard";
export type Wind = "calm" | "breeze" | "strong" | "gale";
export type TemperatureUnit = "celsius" | "fahrenheit" | "kelvin";

/** The weather of a day set by hand. */
export interface WeatherOverride {
  date: CalDate;
  /** In degrees Celsius. */
  temperature: number;
  sky: Sky;
  wind: Wind;
  /** How many days on each side it changes too. */
  reach: number;
  /** Days before this one do not change, because they have already been played. Without it, days on both sides do. */
  from?: CalDate;
  /** The landscape where the party was. The day has this weather only there. Without it, only in the default weather. */
  landscape?: string;
}

/** How the weather differs from the weather of the seasons. */
export interface WeatherChange {
  /** By how many degrees Celsius. */
  warmer: number;
  /** In percent of the usual precipitation and clouds, so 100 = no change. */
  rain: number;
  /** In percent of the usual days with strong wind. */
  wind: number;
}

/** A kind of country with a different weather, such as a desert. Trips lead through it (src/core/trips.ts). */
export interface LandscapeDef extends WeatherChange {
  name: string;
}

/** A part of a trip: the way to a landscape and the days spent there. */
export interface TripLeg {
  /** Without it, the party has the default weather. */
  landscape?: string;
  /** Days on the way. The weather changes little by little, and on the last of them the party is there. 0 = at once. */
  travel: number;
  /** Days there after the arrival. Only the last leg can be without it: the party stays until its next trip. */
  stay?: number;
}

export interface Trip {
  start: CalDate;
  legs: TripLeg[];
  /** Days on the way back to the default weather, the same as `travel`. */
  back: number;
}

/** Generated weather. Only this is saved, the weather itself is computed (src/core/weather.ts). */
export interface WeatherDef {
  enabled: boolean;
  /** The number that all the weather is computed from. */
  seed: number;
  overrides: WeatherOverride[];
  landscapes: LandscapeDef[];
  /** Trips that do not belong to any story, see StoryDef. */
  trips: Trip[];
}

/** How many days after the new moon the other main phases happen. They must follow one another and fit into the cycle. */
export interface PhaseDays {
  firstQuarter: number;
  full: number;
  lastQuarter: number;
}

export type PhaseName =
  | "new"
  | "waxing crescent"
  | "first quarter"
  | "waxing gibbous"
  | "full"
  | "waning gibbous"
  | "last quarter"
  | "waning crescent";

/** A phase that looks the same for several days. */
export interface PhaseSpan {
  name: PhaseName;
  days: number;
}

export interface MoonDef {
  name: string;
  /** Length of one whole cycle in days. May be a decimal number (the real Moon has 29.530589 days). */
  cycle: number;
  /** Shift of the phase in days (may be a decimal number). The moon is new when (ordinal of the day - offset) % cycle === 0. */
  offset: number;
  /** Only for a moon that does not wax and wane evenly. Without it, the phases are always a quarter of the cycle apart. */
  phaseDays?: PhaseDays;
  /** The phases one after another, for a moon that does not go through the usual ones. `cycle` is then the sum of their days. */
  phases?: PhaseSpan[];
  faceColor: string;
  shadowColor: string;
}

/** A category or a story: something that an event names, and that gives it a color and an icon. */
export interface GroupDef {
  name: string;
  color: string;
  /** Name of an icon that is built into Obsidian. */
  icon?: string;
}

export interface StoryDef extends GroupDef {
  /** At most one story has it: the one whose trips decide about the weather. */
  current?: boolean;
  /** Sorted by the first day. */
  trips?: Trip[];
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
  categories: GroupDef[];
  /** An event that names one is a session of it. */
  stories: StoryDef[];
  /** The current date of the world. */
  current: CalDate;
  /** Missing until the weather is turned on for the first time. */
  weather?: WeatherDef;
}

export type RepeatUnit = "day" | "week" | "month" | "year";

export interface Repeat {
  every: number;
  unit: RepeatUnit;
  /** The last date on which a repetition may still start. */
  until?: CalDate;
  /** A yearly event on a leap day is left out in the other years. With this, it moves to the last day of the month. */
  missing?: "lastDay";
}

/** One entry in the `event` property of a note. */
export interface EventEntry {
  date: CalDate;
  end?: CalDate;
  repeat?: Repeat;
  /** Name of the calendar. An event without one is not shown anywhere. */
  calendar?: string;
  /** Displayed name. When missing, the name of the file is used. */
  name?: string;
  /** A heading in the same note where the note opens. When missing, it opens at the beginning. */
  heading?: string;
  category?: string;
  /** Makes the event a session of a story. It is shown apart from other events. */
  story?: string;
}
