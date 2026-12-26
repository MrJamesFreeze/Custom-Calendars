import type { CalDate, CalendarDef, LeapCondition, LeapRule, MonthDef } from "./types";
import { nameOrPosition } from "./names";
import { phaseDaysFit } from "./phase-days";
import { formatYear } from "./years";

/** Mathematical modulo that stays in the range 0..n-1 for negative numbers too. */
export const mod = (a: number, n: number): number => ((a % n) + n) % n;

/*
 * Key concept: the "ordinal" of a day = how many days have passed since day 1 of month 1 of year 1.
 * Earlier days have a negative ordinal (the day before year 1 is -1).
 * Two numbers are much easier to work with than two dates: the difference of dates is a subtraction,
 * moving by N days is an addition and the day of the week is the remainder of a division.
 * The functions toOrdinal and fromOrdinal convert between a date and this number.
 */

function monthDef(cal: CalendarDef, month: number): MonthDef {
  const def = cal.months[month - 1];
  if (def === undefined) {
    throw new RangeError(`Month ${month} does not exist in calendar "${cal.name}"`);
  }
  return def;
}

// ---------- Leap years ----------
// Leap year conditions repeat with a period = the least common multiple of all "every" values
// (the Gregorian calendar has a period of 400 years). For each rule we compute a table once,
// "how many leap years are in the first r years of the period", and can then answer
// "how many leap years have passed before year N" immediately, without looping over all the years.

/** The longest period a rule may have. Protects against rules whose table would be huge. */
const MAX_LEAP_PERIOD = 100_000;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

export function leapPeriod(rule: LeapRule): number {
  return rule.conditions.reduce((acc, c) => (acc / gcd(acc, c.every)) * c.every, 1);
}

export function isLeapYear(rule: LeapRule, year: number): boolean {
  let leap = false;
  for (const c of rule.conditions) {
    if (mod(year + c.offset, c.every) === 0) leap = c.exclude !== true;
  }
  return leap;
}

interface LeapTable {
  period: number;
  perPeriod: number;
  /** prefix[r] = number of leap years between years 1 and r (r = 0 to period - 1). */
  prefix: number[];
}

/** Tables of the rules in use. The settings change a rule in place, so every table remembers what it was made from. */
const leapTables = new WeakMap<LeapRule, { table: LeapTable; conditions: LeapCondition[] }>();

const isSameCondition = (a: LeapCondition, b: LeapCondition | undefined): boolean =>
  a.every === b?.every && a.offset === b.offset && a.exclude === b.exclude;

function leapTable(rule: LeapRule): LeapTable {
  const { conditions } = rule;
  const cached = leapTables.get(rule);
  if (cached?.conditions.length === conditions.length && conditions.every((c, i) => isSameCondition(c, cached.conditions[i]))) {
    return cached.table;
  }

  const period = leapPeriod(rule);
  if (!Number.isInteger(period) || period < 1 || period > MAX_LEAP_PERIOD) {
    throw new RangeError("Leap rule is invalid or too complex");
  }
  const prefix: number[] = new Array<number>(period).fill(0);
  for (let r = 1; r < period; r++) prefix[r] = (prefix[r - 1] ?? 0) + (isLeapYear(rule, r) ? 1 : 0);
  const perPeriod = (prefix[period - 1] ?? 0) + (isLeapYear(rule, period) ? 1 : 0);

  const table = { period, perPeriod, prefix };
  leapTables.set(rule, { table, conditions: conditions.map((c) => ({ ...c })) });
  return table;
}

/**
 * Number of leap years from year 1 up to and including year n. For n < 0 the result is negative
 * (minus the number of leap years between n+1 and 0), which is exactly what years before year 1 need.
 */
function leapYearsUpTo(rule: LeapRule, n: number): number {
  const { period, perPeriod, prefix } = leapTable(rule);
  return Math.floor(n / period) * perPeriod + (prefix[mod(n, period)] ?? 0);
}

export function monthLength(cal: CalendarDef, year: number, month: number): number {
  const def = monthDef(cal, month);
  const extra = def.leap !== undefined && isLeapYear(def.leap, year) ? def.leap.extraDays : 0;
  return def.length + extra;
}

/** A day that its month has only in leap years, such as February 29. */
export const isLeapDay = (cal: CalendarDef, d: CalDate): boolean => d.day > monthDef(cal, d.month).length;

/** Average length of a year (not always a whole number because of leap days). Only used to estimate the year. */
function averageYearLength(cal: CalendarDef): number {
  let total = 0;
  for (const def of cal.months) {
    total += def.length;
    if (def.leap !== undefined) {
      const { period, perPeriod } = leapTable(def.leap);
      total += (def.leap.extraDays * perPeriod) / period;
    }
  }
  return total;
}

/** Ordinal of the first day of the year (negative for years before year 1). */
function yearStartOrdinal(cal: CalendarDef, year: number): number {
  let total = 0;
  for (const def of cal.months) {
    total += def.length * (year - 1);
    if (def.leap !== undefined) total += def.leap.extraDays * leapYearsUpTo(def.leap, year - 1);
  }
  return total;
}

/**
 * Ordinal of the first day of the month. A month with no days this year has the ordinal of the day that follows it,
 * so this works where toOrdinal does not.
 */
export function monthStartOrdinal(cal: CalendarDef, year: number, month: number): number {
  let days = yearStartOrdinal(cal, year);
  for (let m = 1; m < month; m++) days += monthLength(cal, year, m);
  return days;
}

export function isValidDate(cal: CalendarDef, d: CalDate): boolean {
  if (!Number.isInteger(d.year) || !Number.isInteger(d.month) || !Number.isInteger(d.day)) return false;
  if (d.month < 1 || d.month > cal.months.length) return false;
  return d.day >= 1 && d.day <= monthLength(cal, d.year, d.month);
}

export function toOrdinal(cal: CalendarDef, d: CalDate): number {
  if (!isValidDate(cal, d)) {
    throw new RangeError(`Invalid date ${d.year}-${d.month}-${d.day} in calendar "${cal.name}"`);
  }
  return monthStartOrdinal(cal, d.year, d.month) + d.day - 1;
}

export function fromOrdinal(cal: CalendarDef, ordinal: number): CalDate {
  if (!Number.isInteger(ordinal)) throw new RangeError(`Ordinal must be an integer, got ${ordinal}`);
  // Estimate the year from the average length, then adjust it by a year up or down because of leap days.
  let year = Math.floor(ordinal / averageYearLength(cal)) + 1;
  while (yearStartOrdinal(cal, year) > ordinal) year--;
  while (yearStartOrdinal(cal, year + 1) <= ordinal) year++;

  let rest = ordinal - yearStartOrdinal(cal, year);
  for (let m = 1; m <= cal.months.length; m++) {
    const len = monthLength(cal, year, m);
    if (rest < len) return { year, month: m, day: rest + 1 };
    rest -= len;
  }
  throw new Error("Internal error: day of year out of range");
}

export function addDays(cal: CalendarDef, d: CalDate, days: number): CalDate {
  return fromOrdinal(cal, toOrdinal(cal, d) + days);
}

export function compareDates(a: CalDate, b: CalDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

/** Number of the day in the year, from 1 (the "Day 32" in the day view). */
export function dayOfYear(cal: CalendarDef, d: CalDate): number {
  return toOrdinal(cal, d) - yearStartOrdinal(cal, d.year) + 1;
}

// ---------- Weeks ----------

export const isOutsideWeek = (cal: CalendarDef, d: CalDate): boolean => monthDef(cal, d.month).outsideWeek === true;

export const hasDaysOutsideWeek = (cal: CalendarDef): boolean => cal.months.some((month) => month.outsideWeek === true);

/**
 * The same calendar with nothing in the months outside the week. Its ordinals count only the days that belong to weeks,
 * so in it, the same weekday is always a whole number of weeks away.
 */
function weekCalendar(cal: CalendarDef): CalendarDef {
  if (!hasDaysOutsideWeek(cal)) return cal;
  return { ...cal, months: cal.months.map((month) => (month.outsideWeek === true ? { name: month.name, length: 0 } : month)) };
}

/** Like toOrdinal, but counts only days that belong to weeks. A day outside the week has the number of the next one that does. */
export function weekOrdinal(cal: CalendarDef, d: CalDate): number {
  const weeks = weekCalendar(cal);
  return isOutsideWeek(cal, d) ? monthStartOrdinal(weeks, d.year, d.month) : toOrdinal(weeks, d);
}

/** The opposite conversion. */
export const fromWeekOrdinal = (cal: CalendarDef, ordinal: number): CalDate => fromOrdinal(weekCalendar(cal), ordinal);

/** Index of the weekday (from 0) into `cal.weekdays`. Undefined for a day outside the week. */
export function weekdayIndex(cal: CalendarDef, d: CalDate): number | undefined {
  if (isOutsideWeek(cal, d)) return undefined;
  const n = cal.weekdays.length;
  if (cal.weekRestartsEachMonth) return mod(d.day - 1 + cal.firstWeekday, n);
  return mod(weekOrdinal(cal, d) + cal.firstWeekday, n);
}

/** Month grid: rows = weeks, cells = day number, or null for an empty cell. Empty when the month does not exist this year. */
export function monthGrid(cal: CalendarDef, year: number, month: number): (number | null)[][] {
  const n = cal.weekdays.length;
  const len = monthLength(cal, year, month);
  if (len === 0) return [];
  const lead = weekdayIndex(cal, { year, month, day: 1 }) ?? 0;
  const cells: (number | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: len }, (_, i) => i + 1),
  ];
  while (cells.length % n !== 0) cells.push(null);

  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += n) weeks.push(cells.slice(i, i + n));
  return weeks;
}

/** Name of the month. Until it is filled in, its position is shown instead ("Month 5"). */
export function monthName(cal: CalendarDef, month: number): string {
  return nameOrPosition("Month", cal.months[month - 1]?.name, month - 1);
}

export function formatDate(cal: CalendarDef, d: CalDate): string {
  return `${monthName(cal, d.month)} ${d.day}, ${formatYear(cal, d.year)}`;
}

/**
 * Checks the calendar definition and returns a list of problems (empty = all good).
 * The settings call this after every change and show the problems to the user.
 */
export function validateCalendar(cal: CalendarDef): string[] {
  const problems: string[] = [];
  const positiveInt = (v: number) => Number.isInteger(v) && v >= 1;
  // How to refer to an item in the text: by its name, or by its position while it has none.
  const label = (kind: string, name: string, index: number) => (name.trim() === "" ? `${kind} ${index + 1}` : `${kind} "${name}"`);

  if (cal.name.trim() === "") problems.push("The calendar needs a name.");
  if (cal.weekdays.length === 0) problems.push("The calendar needs at least one weekday.");
  if (cal.months.length === 0) problems.push("The calendar needs at least one month.");
  else if (cal.months.every((m) => m.length === 0)) problems.push("The calendar needs at least one month that exists every year.");
  else if (cal.months.every((m) => m.length === 0 || m.outsideWeek === true)) {
    problems.push("The calendar needs at least one month that exists every year and is not outside the week.");
  }
  if (cal.weekdays.length > 0 && !(Number.isInteger(cal.firstWeekday) && cal.firstWeekday >= 0 && cal.firstWeekday < cal.weekdays.length)) {
    problems.push("The first weekday must be one of the weekdays.");
  }

  cal.months.forEach((m, i) => {
    const month = label("Month", m.name, i);
    const rule = `The leap rule of ${label("month", m.name, i)}`;
    if (m.length === 0 && m.leap === undefined) problems.push(`${month} has 0 days, so it needs leap days. It then exists only in leap years.`);
    else if (m.length !== 0 && !positiveInt(m.length)) problems.push(`The length of ${label("month", m.name, i)} must be a whole number of days.`);
    if (m.leap !== undefined) {
      if (!positiveInt(m.leap.extraDays)) problems.push(`${rule}: extra days must be at least 1.`);
      if (m.leap.conditions.length === 0) problems.push(`${rule} needs at least one condition.`);
      for (const c of m.leap.conditions) {
        if (!positiveInt(c.every)) problems.push(`${rule}: the interval must be at least 1 year.`);
        if (!Number.isInteger(c.offset)) problems.push(`${rule}: the offset must be a whole number.`);
      }
      if (m.leap.conditions.every((c) => positiveInt(c.every)) && leapPeriod(m.leap) > MAX_LEAP_PERIOD) {
        problems.push(`${rule} is too complex: its intervals combine into a pattern longer than ${MAX_LEAP_PERIOD} years.`);
      }
    }
  });

  if (cal.eras.length === 0) problems.push("The calendar needs at least one era.");
  cal.eras.forEach((era, i) => {
    const name = label("Era", era.name, i);
    if (era.format.trim() !== "" && !era.format.includes("{{year}}")) problems.push(`${name}: the format must contain {{year}}.`);
    if (i > 0) {
      const previous = cal.eras[i - 1];
      if (era.startYear === undefined || !Number.isInteger(era.startYear)) {
        problems.push(`${name} needs a start year.`);
      } else if (previous?.startYear !== undefined && era.startYear <= previous.startYear) {
        problems.push(`${name} must start after the previous era.`);
      }
    }
    if (era.reverse === true && i === cal.eras.length - 1) {
      problems.push(`${name} counts backwards, so another era has to follow it.`);
    }
  });

  cal.moons.forEach((moon, i) => {
    const name = label("Moon", moon.name, i);
    if (!(Number.isFinite(moon.cycle) && moon.cycle > 0)) problems.push(`${name} needs a cycle longer than 0 days.`);
    if (!Number.isFinite(moon.offset)) problems.push(`${name} needs a numeric offset.`);
    if (!phaseDaysFit(moon)) problems.push(`${name}: the phases must follow one another and fit into the cycle.`);
  });

  cal.seasons.forEach((s, i) => {
    const name = label("Season", s.name, i);
    const month = cal.months[s.month - 1];
    if (month === undefined) problems.push(`${name} starts in a month that does not exist.`);
    else if (!(Number.isInteger(s.day) && s.day >= 1 && s.day <= month.length)) {
      problems.push(`${name} starts on a day that does not exist in ${monthName(cal, s.month)}.`);
    }
  });

  // The current date is checked only when everything else is fine, otherwise the check would fail on the other errors.
  if (problems.length === 0 && !isValidDate(cal, cal.current)) {
    problems.push("The current date does not exist in this calendar.");
  }
  return problems;
}
