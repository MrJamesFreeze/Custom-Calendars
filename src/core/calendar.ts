import type { CalDate, CalendarDef, LeapCondition, MonthDef, YearRule } from "./types";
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

// ---------- Rules about years ----------
// Leap years, and years in which a month exists. Conditions repeat with a period = the least common multiple of all "every" values
// (the Gregorian calendar has a period of 400 years). For each rule we compute a table once,
// "how many of the first r years of the period match", and can then answer
// "how many matching years have passed before year N" immediately, without looping over all the years.

/** The longest period a rule may have. Protects against rules whose table would be huge. */
const MAX_RULE_PERIOD = 100_000;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

export function rulePeriod(rule: YearRule): number {
  return rule.conditions.reduce((acc, c) => (acc / gcd(acc, c.every)) * c.every, 1);
}

export function ruleApplies(rule: YearRule, year: number): boolean {
  let applies = false;
  for (const c of rule.conditions) {
    if (mod(year + c.offset, c.every) === 0) applies = c.exclude !== true;
  }
  return applies;
}

interface RuleTable {
  period: number;
  perPeriod: number;
  /** prefix[r] = number of matching years between years 1 and r (r = 0 to period - 1). */
  prefix: number[];
}

/** Tables of the rules in use. The settings change a rule in place, so every table remembers what it was made from. */
const ruleTables = new WeakMap<YearRule, { table: RuleTable; conditions: LeapCondition[] }>();

const isSameCondition = (a: LeapCondition, b: LeapCondition | undefined): boolean =>
  a.every === b?.every && a.offset === b.offset && a.exclude === b.exclude;

function ruleTable(rule: YearRule): RuleTable {
  const { conditions } = rule;
  const cached = ruleTables.get(rule);
  if (cached?.conditions.length === conditions.length && conditions.every((c, i) => isSameCondition(c, cached.conditions[i]))) {
    return cached.table;
  }

  const period = rulePeriod(rule);
  if (!Number.isInteger(period) || period < 1 || period > MAX_RULE_PERIOD) {
    throw new RangeError("The rule about years is invalid or too complex");
  }
  const prefix: number[] = new Array<number>(period).fill(0);
  for (let r = 1; r < period; r++) prefix[r] = (prefix[r - 1] ?? 0) + (ruleApplies(rule, r) ? 1 : 0);
  const perPeriod = (prefix[period - 1] ?? 0) + (ruleApplies(rule, period) ? 1 : 0);

  const table = { period, perPeriod, prefix };
  ruleTables.set(rule, { table, conditions: conditions.map((c) => ({ ...c })) });
  return table;
}

/**
 * Number of matching years from year 1 up to and including year n. For n < 0 the result is negative
 * (minus the number of matching years between n+1 and 0), which is exactly what years before year 1 need.
 */
function yearsUpTo(rule: YearRule, n: number): number {
  const { period, perPeriod, prefix } = ruleTable(rule);
  return Math.floor(n / period) * perPeriod + (prefix[mod(n, period)] ?? 0);
}

/** How many times the month has existed from year 1 up to and including the given year. Its leap days are counted by this number. */
const timesUpTo = (def: MonthDef, year: number): number => (def.appears === undefined ? year : yearsUpTo(def.appears, year));

/** Number of days, 0 in a year in which the month does not exist. */
export function monthLength(cal: CalendarDef, year: number, month: number): number {
  const def = monthDef(cal, month);
  if (def.appears !== undefined && !ruleApplies(def.appears, year)) return 0;
  const isLeap = def.leap !== undefined && ruleApplies(def.leap, timesUpTo(def, year));
  return def.length + (isLeap ? (def.leap?.extraDays ?? 0) : 0);
}

/** A day that its month has only in leap years, such as February 29. */
export const isLeapDay = (cal: CalendarDef, d: CalDate): boolean => d.day > monthDef(cal, d.month).length;

/** Average length of a year (not always a whole number because of leap days). Only used to estimate the year. */
function averageYearLength(cal: CalendarDef): number {
  let total = 0;
  /** For a rule that matches one year in four, 0.25. */
  const share = (rule: YearRule | undefined, otherwise: number): number => {
    if (rule === undefined) return otherwise;
    const { period, perPeriod } = ruleTable(rule);
    return perPeriod / period;
  };
  for (const def of cal.months) {
    total += share(def.appears, 1) * (def.length + (def.leap?.extraDays ?? 0) * share(def.leap, 0));
  }
  return total;
}

/** Ordinal of the first day of the year (negative for years before year 1). */
function yearStartOrdinal(cal: CalendarDef, year: number): number {
  let total = 0;
  for (const def of cal.months) {
    const times = timesUpTo(def, year - 1);
    total += def.length * times;
    if (def.leap !== undefined) total += def.leap.extraDays * yearsUpTo(def.leap, times);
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

/** Why a date does not exist, and which part of it is wrong. */
export interface DateProblem {
  field: "day" | "month";
  message: string;
}

export function dateProblem(cal: CalendarDef, d: CalDate): DateProblem | undefined {
  if (isValidDate(cal, d)) return undefined;
  const def = cal.months[d.month - 1];
  if (def === undefined) return { field: "month", message: `There is no month ${d.month} in this calendar.` };

  const month = monthName(cal, d.month);
  const length = monthLength(cal, d.year, d.month);
  if (length === 0) {
    const years = nextYears(d.year, 3, (year) => monthLength(cal, year, d.month) > 0).map((year) => formatYear(cal, year));
    const next = years.length === 0 ? "" : ` The next years with it are ${years.join(", ")}.`;
    return { field: "month", message: `${month} does not exist in ${formatYear(cal, d.year)}.${next}` };
  }
  if (d.day < 1) return { field: "day", message: "Days are numbered from 1." };
  const changes = def.leap !== undefined || def.appears !== undefined;
  const days = length === 1 ? "1 day" : `${length} days`;
  return { field: "day", message: `${month} has only ${days}${changes ? ` in ${formatYear(cal, d.year)}` : ""}.` };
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

/** Problems of a rule about years. `name` is the beginning of the sentence, such as "The leap rule of month February". */
export function ruleProblems({ conditions }: YearRule, name: string): string[] {
  const problems: string[] = [];
  if (conditions.length === 0) problems.push(`${name} needs at least one condition.`);
  const isInterval = ({ every }: LeapCondition): boolean => Number.isInteger(every) && every >= 1;
  if (!conditions.every(isInterval)) problems.push(`${name}: the interval must be at least 1 year.`);
  else if (rulePeriod({ conditions }) > MAX_RULE_PERIOD) {
    problems.push(`${name} is too complex: its intervals combine into a pattern longer than ${MAX_RULE_PERIOD} years.`);
  }
  if (!conditions.every(({ offset }) => Number.isInteger(offset))) problems.push(`${name}: the offset must be a whole number.`);
  return problems;
}

/** The first `count` years, starting with `from`, that pass the test. Fewer when they are too far away. */
export function nextYears(from: number, count: number, test: (year: number) => boolean): number[] {
  const years: number[] = [];
  for (let y = from; y < from + 10_000 && years.length < count; y++) if (test(y)) years.push(y);
  return years;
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
  else if (cal.months.every((m) => m.appears !== undefined)) problems.push("The calendar needs at least one month that exists every year.");
  else if (cal.months.every((m) => m.appears !== undefined || m.outsideWeek === true)) {
    problems.push("The calendar needs at least one month that exists every year and is not outside the week.");
  }
  if (cal.weekdays.length > 0 && !(Number.isInteger(cal.firstWeekday) && cal.firstWeekday >= 0 && cal.firstWeekday < cal.weekdays.length)) {
    problems.push("The first weekday must be one of the weekdays.");
  }

  cal.months.forEach((m, i) => {
    const month = label("Month", m.name, i);
    const leapRule = `The leap rule of ${label("month", m.name, i)}`;
    if (!positiveInt(m.length)) problems.push(`${month} needs a length of at least 1 day.`);
    if (m.appears !== undefined) problems.push(...ruleProblems(m.appears, `The rule for years with ${label("month", m.name, i)}`));
    if (m.leap !== undefined) {
      if (!positiveInt(m.leap.extraDays)) problems.push(`${leapRule}: extra days must be at least 1.`);
      problems.push(...ruleProblems(m.leap, leapRule));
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
    if (moon.phases?.every(({ days }) => positiveInt(days)) === false) problems.push(`${name}: every phase needs at least 1 day.`);
    if (!phaseDaysFit(moon)) problems.push(`${name}: the phases must follow one another and fit into the cycle.`);
  });

  cal.seasons.forEach((s, i) => {
    const name = label("Season", s.name, i);
    const month = cal.months[s.month - 1];
    if (month === undefined) problems.push(`${name} starts in a month that does not exist.`);
    else if (month.appears !== undefined) problems.push(`${name} starts in ${monthName(cal, s.month)}, which does not exist every year.`);
    else if (!(Number.isInteger(s.day) && s.day >= 1 && s.day <= month.length)) {
      problems.push(`${name} starts on a day that does not exist in ${monthName(cal, s.month)}.`);
    }
  });

  // The current date is checked only when everything else is fine, otherwise the check would fail on the other errors.
  const current = problems.length === 0 ? dateProblem(cal, cal.current) : undefined;
  if (current !== undefined) problems.push(`The current date does not exist. ${current.message}`);
  return problems;
}
