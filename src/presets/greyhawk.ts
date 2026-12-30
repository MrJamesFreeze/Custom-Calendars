import { SEASON_COLORS } from "../core/colors";
import type { CalendarDef } from "../core/types";

/**
 * Calendar of the world of Greyhawk (Common Year). A year has 364 days: 12 months of 28 days with four week-long festivals
 * between them, which are short months here. Every month and festival starts on Starday.
 *
 * There is also an older version with six-day festivals and a 360-day year. It is left out on purpose: 364 days are exactly
 * 13 cycles of Luna and 4 cycles of Celene, so the phases fall on the same dates every year. With 360 days they would shift each year.
 */
export const greyhawk: CalendarDef = {
  name: "Greyhawk",
  weekdays: [
    { name: "Starday", abbr: "" },
    { name: "Sunday", abbr: "" },
    { name: "Moonday", abbr: "" },
    { name: "Godsday", abbr: "" },
    { name: "Waterday", abbr: "" },
    { name: "Earthday", abbr: "" },
    { name: "Freeday", abbr: "" },
  ],
  weekRestartsEachMonth: true,
  firstWeekday: 0,
  months: [
    { name: "Needfest", length: 7 },
    { name: "Fireseek", length: 28 },
    { name: "Readying", length: 28 },
    { name: "Coldeven", length: 28 },
    { name: "Growfest", length: 7 },
    { name: "Planting", length: 28 },
    { name: "Flocktime", length: 28 },
    { name: "Wealsun", length: 28 },
    { name: "Richfest", length: 7 },
    { name: "Reaping", length: 28 },
    { name: "Goodmonth", length: 28 },
    { name: "Harvester", length: 28 },
    { name: "Brewfest", length: 7 },
    { name: "Patchwall", length: 28 },
    { name: "Ready'reat", length: 28 },
    { name: "Sunsebb", length: 28 },
  ],
  eras: [{ name: "Common Year", format: "CY {{year}}", yearZero: false }],
  // Seasons always change on the 4th, just like the solstices and equinoxes in the middle of the festivals.
  seasons: [
    { name: "Spring", color: SEASON_COLORS.spring, month: 3, day: 4 },
    { name: "Low Summer", color: SEASON_COLORS.earlySummer, month: 5, day: 4 },
    { name: "High Summer", color: SEASON_COLORS.summer, month: 9, day: 4 },
    { name: "Autumn", color: SEASON_COLORS.autumn, month: 13, day: 4 },
    { name: "Winter", color: SEASON_COLORS.winter, month: 16, day: 4 },
  ],
  // Celene is full on the 4th day of every festival and new on the 11th of the middle month between festivals. That is not half
  // of the cycle, so it has its own phase days. Once a year, on Richfest 4, both moons are full.
  moons: [
    { name: "Luna", cycle: 28, offset: 3, faceColor: "#ffffff", shadowColor: "#000000" },
    {
      name: "Celene",
      cycle: 91,
      offset: 45,
      phaseDays: { firstQuarter: 21, full: 49, lastQuarter: 71 },
      faceColor: "#41d9e2",
      shadowColor: "#000000",
    },
  ],
  categories: [],
  campaigns: [],
  // The year in which the world was set when it was first published.
  current: { year: 576, month: 1, day: 1 },
};
