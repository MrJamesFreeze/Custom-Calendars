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
  // Colors come from the article The Moons of Eberron (Wizards of the Coast, 2005). No book says how long the cycles are.
  // The article has the distances, which grow in the order of the months, so here every moon takes a week longer than the
  // one before it. In 998 YK, each is full in the middle of its own month.
  moons: [
    { name: "Zarantyr", cycle: 28, offset: 0, faceColor: "#f1eee4", shadowColor: "#000000" },
    { name: "Olarune", cycle: 35, offset: 31.5, faceColor: "#eec39a", shadowColor: "#000000" },
    { name: "Therendor", cycle: 42, offset: 7, faceColor: "#c3c7cc", shadowColor: "#000000" },
    { name: "Eyre", cycle: 49, offset: 3.5, faceColor: "#a9b1ba", shadowColor: "#000000" },
    { name: "Dravago", cycle: 56, offset: 42, faceColor: "#cfc3e2", shadowColor: "#000000" },
    { name: "Nymm", cycle: 63, offset: 17.5, faceColor: "#f1e6a8", shadowColor: "#000000" },
    { name: "Lharvion", cycle: 70, offset: 49, faceColor: "#dcdad2", shadowColor: "#000000" },
    { name: "Barrakas", cycle: 77, offset: 59.5, faceColor: "#d2d3d3", shadowColor: "#000000" },
    { name: "Rhaan", cycle: 84, offset: 28, faceColor: "#b5cfe6", shadowColor: "#000000" },
    { name: "Sypheros", cycle: 91, offset: 59.5, faceColor: "#85878c", shadowColor: "#000000" },
    { name: "Aryth", cycle: 98, offset: 77, faceColor: "#de6c43", shadowColor: "#000000" },
    { name: "Vult", cycle: 105, offset: 101.5, faceColor: "#9b9b99", shadowColor: "#000000" },
  ],
  categories: [],
  current: { year: 998, month: 1, day: 1 },
};
