import { SEASON_COLORS } from "../core/colors";
import type { CalendarDef } from "../core/types";

/**
 * The Solamnic calendar of Krynn (Dragonlance), as in Shadow of the Dragon Queen: twelve months of four weeks. Older books
 * also have years of 360 and 365 days. It starts with the year of that adventure, 351 AC.
 */
export const krynn: CalendarDef = {
  name: "Krynn",
  weekdays: [
    { name: "Linaras", abbr: "" },
    { name: "Palast", abbr: "" },
    { name: "Magetag", abbr: "" },
    { name: "Kirinor", abbr: "" },
    { name: "Misham", abbr: "" },
    { name: "Bakukal", abbr: "" },
    { name: "Bracha", abbr: "" },
  ],
  weekRestartsEachMonth: true,
  firstWeekday: 0,
  months: [
    { name: "Newkolt", length: 28 },
    { name: "Deepkolt", length: 28 },
    { name: "Brookgreen", length: 28 },
    { name: "Yurthgreen", length: 28 },
    { name: "Fleurgreen", length: 28 },
    { name: "Holmswelt", length: 28 },
    { name: "Fierswelt", length: 28 },
    { name: "Paleswelt", length: 28 },
    { name: "Reapember", length: 28 },
    { name: "Gildember", length: 28 },
    { name: "Darkember", length: 28 },
    { name: "Frostkolt", length: 28 },
  ],
  // Years are counted from the Cataclysm in both directions, and there is no year 0. The abbreviations also stand for the
  // older Latin names, Prae Cataclius and Alt Cataclius.
  eras: [
    { name: "Pre-Cataclysm", format: "{{year}} PC", reverse: true },
    { name: "After Cataclysm", format: "{{year}} AC", startYear: 1 },
  ],
  // The book compares the months to ours (Newkolt is January), so the seasons do the same.
  seasons: [
    { name: "Spring", color: SEASON_COLORS.spring, month: 3, day: 1 },
    { name: "Summer", color: SEASON_COLORS.earlySummer, month: 6, day: 1 },
    { name: "Autumn", color: SEASON_COLORS.autumn, month: 9, day: 1 },
    { name: "Winter", color: SEASON_COLORS.winter, month: 12, day: 1 },
  ],
  // All three are full together every 504 days, a year and a half: the Night of the Eye. It is set by the one in Brothers Majere,
  // on Gildember 15, 348 AC. So every third year, it falls on the day of the Festival of the Eye. The dates in other novels do
  // not fit the same cycle, whatever the length of the year. The black moon is a little lighter, to be visible at all.
  moons: [
    { name: "Solinari", cycle: 36, offset: 20, faceColor: "#f4f4f8", shadowColor: "#000000" },
    { name: "Lunitari", cycle: 28, offset: 0, faceColor: "#c8372d", shadowColor: "#000000" },
    { name: "Nuitari", cycle: 8, offset: 6, faceColor: "#4b4458", shadowColor: "#000000" },
  ],
  categories: [],
  campaigns: [],
  current: { year: 351, month: 1, day: 1 },
};
