import { SEASON_COLORS } from "../core/colors";
import type { CalendarDef } from "../core/types";

/**
 * Calendar of Galifar, used in most of Khorvaire. Twelve months of four weeks, each named after the moon that is unusually
 * bright at that time. It starts on the first day of 998 YK, where a campaign begins by default.
 */
export const eberron: CalendarDef = {
  name: "Eberron",
  weekdays: [
    { name: "Sul", abbr: "" },
    { name: "Mol", abbr: "" },
    { name: "Zol", abbr: "" },
    { name: "Wir", abbr: "" },
    { name: "Zor", abbr: "" },
    { name: "Far", abbr: "" },
    { name: "Sar", abbr: "" },
  ],
  weekRestartsEachMonth: true,
  firstWeekday: 0,
  months: [
    { name: "Zarantyr", length: 28 },
    { name: "Olarune", length: 28 },
    { name: "Therendor", length: 28 },
    { name: "Eyre", length: 28 },
    { name: "Dravago", length: 28 },
    { name: "Nymm", length: 28 },
    { name: "Lharvion", length: 28 },
    { name: "Barrakas", length: 28 },
    { name: "Rhaan", length: 28 },
    { name: "Sypheros", length: 28 },
    { name: "Aryth", length: 28 },
    { name: "Vult", length: 28 },
  ],
  eras: [{ name: "Year of the Kingdom", format: "{{year}} YK" }],
  seasons: [
    { name: "Spring", color: SEASON_COLORS.spring, month: 3, day: 1 },
    { name: "Summer", color: SEASON_COLORS.earlySummer, month: 6, day: 1 },
    { name: "Autumn", color: SEASON_COLORS.autumn, month: 9, day: 1 },
    { name: "Winter", color: SEASON_COLORS.winter, month: 12, day: 1 },
  ],
  // Cycles come from the Eberron Cosmology & Calendar Tool (Wizards of the Coast, 2004), which counts them from Vult 28,
  // -2203 YK, when all the moons were full. The books of the fifth edition do not have them. Colors come from the article
  // The Moons of Eberron (Wizards of the Coast, 2005).
  moons: [
    { name: "Zarantyr", cycle: 77, offset: 30.5, faceColor: "#f1eee4", shadowColor: "#000000" },
    { name: "Olarune", cycle: 56, offset: 27, faceColor: "#eec39a", shadowColor: "#000000" },
    { name: "Therendor", cycle: 42, offset: 20, faceColor: "#c3c7cc", shadowColor: "#000000" },
    { name: "Eyre", cycle: 63, offset: 9.5, faceColor: "#a9b1ba", shadowColor: "#000000" },
    { name: "Dravago", cycle: 91, offset: 30.5, faceColor: "#cfc3e2", shadowColor: "#000000" },
    { name: "Nymm", cycle: 28, offset: 13, faceColor: "#f1e6a8", shadowColor: "#000000" },
    { name: "Lharvion", cycle: 98, offset: 34, faceColor: "#dcdad2", shadowColor: "#000000" },
    { name: "Barrakas", cycle: 105, offset: 93.5, faceColor: "#d2d3d3", shadowColor: "#000000" },
    { name: "Rhaan", cycle: 49, offset: 9.5, faceColor: "#b5cfe6", shadowColor: "#000000" },
    { name: "Sypheros", cycle: 35, offset: 23.5, faceColor: "#85878c", shadowColor: "#000000" },
    { name: "Aryth", cycle: 84, offset: 41, faceColor: "#de6c43", shadowColor: "#000000" },
    { name: "Vult", cycle: 70, offset: 6, faceColor: "#9b9b99", shadowColor: "#000000" },
  ],
  categories: [],
  campaigns: [],
  current: { year: 998, month: 1, day: 1 },
};
