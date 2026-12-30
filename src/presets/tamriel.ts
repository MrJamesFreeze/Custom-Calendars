import { SEASON_COLORS } from "../core/colors";
import { evenPhases } from "../core/phase-days";
import type { CalendarDef } from "../core/types";

/**
 * Calendar of Tamriel (The Elder Scrolls), the way Oblivion and Skyrim have it: months as long as in the real world, but
 * never a leap year. (One book has an entry from Sun's Dawn 29, 1E 2920, but no source has a rule for leap years.)
 * Everything is set by the beginning of Skyrim, Sundas, Last Seed 17, 4E 201, with both moons full.
 */
export const tamriel: CalendarDef = {
  name: "Tamriel",
  weekdays: [
    { name: "Morndas", abbr: "" },
    { name: "Tirdas", abbr: "" },
    { name: "Middas", abbr: "" },
    { name: "Turdas", abbr: "" },
    { name: "Fredas", abbr: "" },
    { name: "Loredas", abbr: "" },
    { name: "Sundas", abbr: "" },
  ],
  weekRestartsEachMonth: false,
  firstWeekday: 4,
  months: [
    { name: "Morning Star", length: 31 },
    { name: "Sun's Dawn", length: 28 },
    { name: "First Seed", length: 31 },
    { name: "Rain's Hand", length: 30 },
    { name: "Second Seed", length: 31 },
    { name: "Midyear", length: 30 },
    { name: "Sun's Height", length: 31 },
    { name: "Last Seed", length: 31 },
    { name: "Hearthfire", length: 30 },
    { name: "Frostfall", length: 31 },
    { name: "Sun's Dusk", length: 30 },
    { name: "Evening Star", length: 31 },
  ],
  // The First and Third Eras begin with year 0, the Second and Fourth with year 1. The Merethic Era counts down to 1E 0.
  // The Dawn Era has no years in the lore. Here it counts down too, because every day of a calendar needs a year.
  eras: [
    { name: "Dawn Era", format: "DE {{year}}", reverse: true },
    { name: "Merethic Era", format: "ME {{year}}", startYear: -2500, reverse: true },
    { name: "First Era", format: "1E {{year}}", startYear: 0, yearZero: true },
    { name: "Second Era", format: "2E {{year}}", startYear: 2921 },
    { name: "Third Era", format: "3E {{year}}", startYear: 3817, yearZero: true },
    { name: "Fourth Era", format: "4E {{year}}", startYear: 4251 },
  ],
  // Months are grouped by their usual weather, so every season begins a month earlier than in the real world.
  seasons: [
    { name: "Spring", color: SEASON_COLORS.spring, month: 2, day: 1 },
    { name: "Summer", color: SEASON_COLORS.earlySummer, month: 5, day: 1 },
    { name: "Autumn", color: SEASON_COLORS.autumn, month: 8, day: 1 },
    { name: "Winter", color: SEASON_COLORS.winter, month: 11, day: 1 },
  ],
  // The moons go together, as in Oblivion and Skyrim, and every phase lasts three days. Skyrim begins on the first day of the
  // full moon. In Morrowind, Secunda had a longer cycle of its own.
  moons: [
    { name: "Masser", cycle: 24, offset: 2, phases: evenPhases(24), faceColor: "#c9735b", shadowColor: "#000000" },
    { name: "Secunda", cycle: 24, offset: 2, phases: evenPhases(24), faceColor: "#e9e4d8", shadowColor: "#000000" },
  ],
  categories: [],
  campaigns: [],
  current: { year: 4451, month: 8, day: 17 },
};
