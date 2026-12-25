// Klasický (prolepticky) gregoriánský kalendář. Předvolba v nastavení pluginu a zároveň testovací data.
// Roky se v jádru číslují astronomicky: 1 př. n. l. = rok 0, 44 př. n. l. = rok -43.
import type { CalendarDef } from "../core/types";

export const gregorian: CalendarDef = {
  name: "Gregorian",
  weekdays: [
    { name: "Sunday", abbr: "Sun" },
    { name: "Monday", abbr: "Mon" },
    { name: "Tuesday", abbr: "Tue" },
    { name: "Wednesday", abbr: "Wed" },
    { name: "Thursday", abbr: "Thu" },
    { name: "Friday", abbr: "Fri" },
    { name: "Saturday", abbr: "Sat" },
  ],
  weekRestartsEachMonth: false,
  // 1. 1. roku 1 je v prolepticky gregoriánském kalendáři pondělí (index 1 při týdnu od neděle).
  firstWeekday: 1,
  months: [
    { name: "January", length: 31 },
    {
      name: "February",
      length: 28,
      // Přestupný je každý 4. rok, kromě každého 100., ale každý 400. zase ano.
      leap: {
        extraDays: 1,
        conditions: [
          { every: 4, offset: 0 },
          { every: 100, offset: 0, exclude: true },
          { every: 400, offset: 0 },
        ],
      },
    },
    { name: "March", length: 31 },
    { name: "April", length: 30 },
    { name: "May", length: 31 },
    { name: "June", length: 30 },
    { name: "July", length: 31 },
    { name: "August", length: 31 },
    { name: "September", length: 30 },
    { name: "October", length: 31 },
    { name: "November", length: 30 },
    { name: "December", length: 31 },
  ],
  // Před rokem 1 se počítá směrem dozadu: rok 0 je 1 BC, rok -1 je 2 BC. Roku nula se v zápisu nepíše.
  eras: [
    { name: "Before Christ", format: "{{year}} BC", reverse: true },
    { name: "Anno Domini", format: "{{year}} AD", startYear: 1 },
  ],
  // Astronomická období severní polokoule (přibližně).
  seasons: [
    { name: "Spring", color: "#72fb60", month: 3, day: 20 },
    { name: "Summer", color: "#fbd24b", month: 6, day: 21 },
    { name: "Autumn", color: "#fba050", month: 9, day: 22 },
    { name: "Winter", color: "#00f7ff", month: 12, day: 21 },
  ],
  // Skutečný Měsíc: průměrný synodický měsíc 29,530589 dne. Referenční nov byl 6. 1. 2000 v 18:14 UTC.
  // (Posun je zkrácený o celé cykly, takže je to malé číslo se stejným výsledkem.)
  // Fáze se počítá pro začátek dne, proto je offset posunutý o půl dne, aby fáze seděla na poledne.
  moons: [{ name: "Moon", cycle: 29.530588853, offset: 9.9809, faceColor: "#f5f3ce", shadowColor: "#000000" }],
  categories: [],
  current: { year: 2026, month: 12, day: 25 },
};
