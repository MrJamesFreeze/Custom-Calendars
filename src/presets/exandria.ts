import { SEASON_COLORS } from "../core/colors";
import type { CalendarDef } from "../core/types";

/**
 * Calendar of Exandria (Critical Role). It starts with 836 PD, the year of Tal'Dorei Campaign Setting Reborn. Weeks run over
 * the ends of months. No book says which day a date falls on, so this follows fan calendars: Horisal 1, 836 PD is Miresen.
 */
export const exandria: CalendarDef = {
  name: "Exandria",
  weekdays: [
    { name: "Miresen", abbr: "" },
    { name: "Grissen", abbr: "" },
    { name: "Whelsen", abbr: "" },
    { name: "Conthsen", abbr: "" },
    { name: "Folsen", abbr: "" },
    { name: "Yulisen", abbr: "" },
    { name: "Da'leysen", abbr: "" },
  ],
  weekRestartsEachMonth: false,
  firstWeekday: 2,
  months: [
    { name: "Horisal", length: 29 },
    { name: "Misuthar", length: 30 },
    { name: "Dualahei", length: 30 },
    { name: "Thunsheer", length: 31 },
    { name: "Unndilar", length: 28 },
    { name: "Brussendar", length: 31 },
    { name: "Sydenstar", length: 32 },
    { name: "Fessuran", length: 29 },
    { name: "Quen'pillar", length: 27 },
    { name: "Cuersaar", length: 29 },
    { name: "Duscar", length: 32 },
  ],
  // The Divergence happened in the year 0, and earlier years are negative.
  eras: [{ name: "Post-Divergence", format: "{{year}} PD" }],
  // Seasons begin on holidays: the Renewal Festival, Zenith, Harvest's Close and Barren Eve.
  seasons: [
    { name: "Spring", color: SEASON_COLORS.spring, month: 3, day: 13 },
    { name: "Summer", color: SEASON_COLORS.earlySummer, month: 5, day: 26 },
    { name: "Autumn", color: SEASON_COLORS.autumn, month: 8, day: 3 },
    { name: "Winter", color: SEASON_COLORS.winter, month: 11, day: 2 },
  ],
  // Catha takes from 30 to 40 days, and no book gives the date of a full moon. Both numbers follow Fantasy Calendar.
  // Ruidus has no phases: whenever it is in the sky, it is full. Its orbit takes half a year.
  moons: [
    { name: "Catha", cycle: 33, offset: 7, faceColor: "#eaf1fa", shadowColor: "#000000" },
    { name: "Ruidus", cycle: 164, offset: 0, alwaysFull: true, faceColor: "#a63d33", shadowColor: "#000000" },
  ],
  categories: [],
  current: { year: 836, month: 1, day: 1 },
};
