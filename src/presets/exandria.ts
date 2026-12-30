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
  // Tal'Dorei Campaign Setting Reborn gives Catha a cycle of about a month and Ruidus an orbit of half a year, so it is rarely
  // full. It gives no dates. Catha follows Fantasy Calendar. Ruidus is full in the middle of the time when it was seen in
  // 836 PD, from Misuthar 22 to Unndilar 26. Its sudden flares cannot be computed.
  moons: [
    { name: "Catha", cycle: 33, offset: 7, faceColor: "#eef1f5", shadowColor: "#000000" },
    { name: "Ruidus", cycle: 164, offset: 16, faceColor: "#a63d33", shadowColor: "#000000" },
  ],
  categories: [],
  campaigns: [],
  current: { year: 836, month: 1, day: 1 },
};
