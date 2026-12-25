import type { CalDate, CalendarDef, LeapRule, MonthDef } from "./types";
import { phaseDaysFit } from "./phase-days";
import { formatYear } from "./years";

/** Matematické modulo, které je i pro záporná čísla v rozsahu 0..n-1. */
export const mod = (a: number, n: number): number => ((a % n) + n) % n;

/*
 * Klíčový pojem: "pořadové číslo dne" (ordinal) = kolik dní uplynulo od 1. dne 1. měsíce roku 1.
 * Dny před tím mají číslo záporné (den před rokem 1 je -1).
 * Se dvěma čísly se počítá mnohem snáz než s datem: rozdíl dat je odčítání,
 * posun o N dní je sčítání a den v týdnu je zbytek po dělení.
 * Funkce toOrdinal a fromOrdinal převádějí mezi datem a tímto číslem.
 */

function monthDef(cal: CalendarDef, month: number): MonthDef {
  const def = cal.months[month - 1];
  if (def === undefined) {
    throw new RangeError(`Month ${month} does not exist in calendar "${cal.name}"`);
  }
  return def;
}

// ---------- Přestupné roky ----------
// Podmínky přestupného roku se opakují s periodou = nejmenší společný násobek všech "every"
// (gregoriánský kalendář má periodu 400 let). Pro každé pravidlo si jednou spočítáme tabulku
// "kolik přestupných let je v prvních r letech periody" a pak umíme odpovědět na
// "kolik přestupných let uplynulo do roku N" okamžitě, bez cyklu přes všechny roky.

/** Nejdelší povolená perioda pravidla. Chrání před pravidly, jejichž tabulka by byla obrovská. */
export const MAX_LEAP_PERIOD = 100_000;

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
  /** prefix[r] = počet přestupných let mezi roky 1 a r (r = 0 až period - 1). */
  prefix: number[];
}

const leapTables = new Map<string, LeapTable>();

function leapTable(rule: LeapRule): LeapTable {
  // Klíč je obsah pravidla, ne objekt, aby se tabulka obnovila, když nastavení pravidlo upraví.
  const key = JSON.stringify(rule.conditions);
  const cached = leapTables.get(key);
  if (cached !== undefined) return cached;

  const period = leapPeriod(rule);
  if (!Number.isInteger(period) || period < 1 || period > MAX_LEAP_PERIOD) {
    throw new RangeError("Leap rule is invalid or too complex");
  }
  const prefix: number[] = new Array<number>(period).fill(0);
  for (let r = 1; r < period; r++) prefix[r] = (prefix[r - 1] ?? 0) + (isLeapYear(rule, r) ? 1 : 0);
  const perPeriod = (prefix[period - 1] ?? 0) + (isLeapYear(rule, period) ? 1 : 0);

  if (leapTables.size > 100) leapTables.clear();
  const table = { period, perPeriod, prefix };
  leapTables.set(key, table);
  return table;
}

/**
 * Počet přestupných let od roku 1 po rok n včetně. Pro n < 0 vychází záporné číslo
 * (mínus počet přestupných let mezi n+1 a 0), což přesně potřebujeme pro roky před rokem 1.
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

export function yearLength(cal: CalendarDef, year: number): number {
  let total = 0;
  for (let m = 1; m <= cal.months.length; m++) total += monthLength(cal, year, m);
  return total;
}

/** Průměrná délka roku (kvůli přestupným dnům není vždy celé číslo). Slouží jen k odhadu roku. */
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

/** Ordinal prvního dne roku (pro roky před rokem 1 je záporný). */
function yearStartOrdinal(cal: CalendarDef, year: number): number {
  let total = 0;
  for (const def of cal.months) {
    total += def.length * (year - 1);
    if (def.leap !== undefined) total += def.leap.extraDays * leapYearsUpTo(def.leap, year - 1);
  }
  return total;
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
  let days = yearStartOrdinal(cal, d.year);
  for (let m = 1; m < d.month; m++) days += monthLength(cal, d.year, m);
  return days + d.day - 1;
}

export function fromOrdinal(cal: CalendarDef, ordinal: number): CalDate {
  if (!Number.isInteger(ordinal)) throw new RangeError(`Ordinal must be an integer, got ${ordinal}`);
  // Odhad roku podle průměrné délky, pak doladění o rok nahoru/dolů kvůli přestupným dnům.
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

/** Pořadí dne v roce od 1 (to je "Day 32" v denním pohledu). */
export function dayOfYear(cal: CalendarDef, d: CalDate): number {
  return toOrdinal(cal, d) - yearStartOrdinal(cal, d.year) + 1;
}

/** Index dne v týdnu (od 0) do `cal.weekdays`. */
export function weekdayIndex(cal: CalendarDef, d: CalDate): number {
  const n = cal.weekdays.length;
  if (cal.weekRestartsEachMonth) return mod(d.day - 1 + cal.firstWeekday, n);
  return mod(toOrdinal(cal, d) + cal.firstWeekday, n);
}

/** Mřížka měsíce: řádky = týdny, buňky = číslo dne nebo null pro prázdné políčko. */
export function monthGrid(cal: CalendarDef, year: number, month: number): (number | null)[][] {
  const n = cal.weekdays.length;
  const len = monthLength(cal, year, month);
  const lead = weekdayIndex(cal, { year, month, day: 1 });
  const cells: (number | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: len }, (_, i) => i + 1),
  ];
  while (cells.length % n !== 0) cells.push(null);

  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += n) weeks.push(cells.slice(i, i + n));
  return weeks;
}

/** Název měsíce. Dokud není vyplněný, ukazuje se jeho pořadí ("Month 5"). */
export function monthName(cal: CalendarDef, month: number): string {
  const name = cal.months[month - 1]?.name ?? "";
  return name.trim() === "" ? `Month ${month}` : name;
}

export function formatDate(cal: CalendarDef, d: CalDate): string {
  return `${monthName(cal, d.month)} ${d.day}, ${formatYear(cal, d.year)}`;
}

/**
 * Zkontroluje definici kalendáře a vrátí seznam problémů (prázdný = v pořádku).
 * Nastavení v Obsidianu to bude volat po každé změně a chyby ukáže u příslušného políčka.
 */
export function validateCalendar(cal: CalendarDef): string[] {
  const problems: string[] = [];
  const positiveInt = (v: number) => Number.isInteger(v) && v >= 1;
  // Jak položku v textu označit: názvem, a dokud žádný nemá, tak pořadím.
  const label = (kind: string, name: string, index: number) => (name.trim() === "" ? `${kind} ${index + 1}` : `${kind} "${name}"`);

  if (cal.name.trim() === "") problems.push("The calendar needs a name.");
  if (cal.weekdays.length === 0) problems.push("The calendar needs at least one weekday.");
  if (cal.months.length === 0) problems.push("The calendar needs at least one month.");
  if (cal.weekdays.length > 0 && !(Number.isInteger(cal.firstWeekday) && cal.firstWeekday >= 0 && cal.firstWeekday < cal.weekdays.length)) {
    problems.push("The first weekday must be one of the weekdays.");
  }

  cal.months.forEach((m, i) => {
    const month = label("Month", m.name, i);
    const rule = `The leap rule of ${label("month", m.name, i)}`;
    if (!positiveInt(m.length)) problems.push(`${month} needs a length of at least 1 day.`);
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

  // Aktuální datum kontrolujeme až když je zbytek v pořádku, jinak by ověření padalo na dalších chybách.
  if (problems.length === 0 && !isValidDate(cal, cal.current)) {
    problems.push("The current date does not exist in this calendar.");
  }
  return problems;
}
