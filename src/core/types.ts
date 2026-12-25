// Základní datové typy kalendáře.
// Celé jádro (složka src/core) je čistá logika bez závislosti na Obsidianu,
// takže se dá testovat samostatně a bez spuštění aplikace.

/**
 * Datum v konkrétním kalendáři. Měsíc a den se číslují od 1.
 * Rok je celé číslo v "astronomickém" číslování: rok 1 následuje po roce 0 a před rokem 0 je rok -1.
 * U gregoriánského kalendáře je tedy rok 0 = 1 př. n. l. a rok -43 = 44 př. n. l.
 * Jak se rok zobrazí (AD, BC, CY 996...) řeší éry, viz EraDef.
 */
export interface CalDate {
  year: number;
  month: number;
  day: number;
}

export interface Weekday {
  name: string;
  /** Zkratka v mřížce kalendáře, např. "STA". */
  abbr: string;
}

/**
 * Jedna podmínka přestupného roku: rok vyhovuje, když (year + offset) % every === 0.
 * `exclude` rok naopak z přestupných vyřadí.
 */
export interface LeapCondition {
  every: number;
  offset: number;
  exclude?: boolean;
}

/**
 * Pravidlo přestupného dne, které patří k měsíci: v přestupných letech má měsíc navíc `extraDays` dní.
 * Podmínky se vyhodnocují popořadě a rozhoduje poslední, která na rok sedí.
 * Gregoriánský kalendář: [každé 4 roky] [kromě každých 100] [ale každých 400 zase ano].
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
 * Éra určuje, jak se rok zapisuje a odkud se počítá.
 * - První éra platí i pro všechny roky před začátkem druhé.
 * - Další éry musí mít `startYear` (první rok éry v astronomickém číslování), vzestupně.
 * - `reverse`: roky se v éře počítají směrem k začátku další éry (př. n. l.: 1, 2, 3... dozadu).
 * - `{{year}}` ve `format` se nahradí číslem roku v této éře. Prázdný `format` znamená jen číslo.
 */
export interface EraDef {
  name: string;
  format: string;
  startYear?: number;
  reverse?: boolean;
}

/** Roční období. Začíná v daný den a trvá do začátku dalšího (kruhově přes konec roku). */
export interface SeasonDef {
  name: string;
  color: string;
  month: number;
  day: number;
}

/** Kolikátý den po novu nastávají ostatní hlavní fáze. Musí jít po sobě a vejít se do cyklu. */
export interface PhaseDays {
  firstQuarter: number;
  full: number;
  lastQuarter: number;
}

export interface MoonDef {
  name: string;
  /** Délka jednoho celého cyklu ve dnech. Může být desetinná (skutečný Měsíc má 29,530589 dne). */
  cycle: number;
  /** Posun fáze ve dnech (může být desetinný). Nov nastává, když (pořadí dne - offset) % cycle === 0. */
  offset: number;
  /** Jen u měsíce, který nedorůstá a necouvá rovnoměrně. Bez toho je mezi fázemi vždy čtvrtina cyklu. */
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
  /** true: týden se v každém měsíci začíná znovu od prvního dne týdne. false: týdny plynou přes hranice měsíců. */
  weekRestartsEachMonth: boolean;
  /** Který den týdne je 1. den 1. měsíce roku 1 (index do `weekdays`, od 0). */
  firstWeekday: number;
  months: MonthDef[];
  eras: EraDef[];
  seasons: SeasonDef[];
  moons: MoonDef[];
  categories: CategoryDef[];
  /** "Dnešní" datum ve světě. */
  current: CalDate;
}

export type RepeatUnit = "day" | "week" | "month" | "year";

export interface Repeat {
  every: number;
  unit: RepeatUnit;
  /** Poslední datum, kdy se ještě může opakování začít. */
  until?: CalDate;
}

/** Jeden záznam v property `event` v poznámce. */
export interface EventEntry {
  date: CalDate;
  end?: CalDate;
  repeat?: Repeat;
  /** Název kalendáře. Když chybí, použije se výchozí kalendář. */
  calendar?: string;
  /** Zobrazovaný název. Když chybí, použije se název souboru. */
  name?: string;
  category?: string;
}
