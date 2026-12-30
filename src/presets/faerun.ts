import { SEASON_COLORS } from "../core/colors";
import type { CalendarDef } from "../core/types";

/**
 * Calendar of Harptos, used in most of Faerûn. A year has 12 months of 30 days with five festivals between them, which are
 * months of a single day here. Shieldmeet, the day after Midsummer, exists only in years divisible by four.
 *
 * Every month has exactly three tendays. Festivals do not belong to any, so they are outside the week.
 */
export const faerun: CalendarDef = {
  name: "Faerûn",
  // Days of a tenday have no names of their own, they are only counted.
  weekdays: [
    { name: "First day", abbr: "1st" },
    { name: "Second day", abbr: "2nd" },
    { name: "Third day", abbr: "3rd" },
    { name: "Fourth day", abbr: "4th" },
    { name: "Fifth day", abbr: "5th" },
    { name: "Sixth day", abbr: "6th" },
    { name: "Seventh day", abbr: "7th" },
    { name: "Eighth day", abbr: "8th" },
    { name: "Ninth day", abbr: "9th" },
    { name: "Tenth day", abbr: "10th" },
  ],
  weekRestartsEachMonth: true,
  firstWeekday: 0,
  months: [
    { name: "Hammer", length: 30 },
    { name: "Midwinter", length: 1, outsideWeek: true },
    { name: "Alturiak", length: 30 },
    { name: "Ches", length: 30 },
    { name: "Tarsakh", length: 30 },
    { name: "Greengrass", length: 1, outsideWeek: true },
    { name: "Mirtul", length: 30 },
    { name: "Kythorn", length: 30 },
    { name: "Flamerule", length: 30 },
    { name: "Midsummer", length: 1, outsideWeek: true },
    { name: "Shieldmeet", length: 1, appears: { conditions: [{ every: 4, offset: 0 }] }, outsideWeek: true },
    { name: "Eleasis", length: 30 },
    { name: "Eleint", length: 30 },
    { name: "Highharvestide", length: 1, outsideWeek: true },
    { name: "Marpenoth", length: 30 },
    { name: "Uktar", length: 30 },
    { name: "Feast of the Moon", length: 1, outsideWeek: true },
    { name: "Nightal", length: 30 },
  ],
  // The year 0 DR exists and earlier years are negative, such as -74 DR, so one era is enough.
  eras: [{ name: "Dalereckoning", format: "{{year}} DR" }],
  // Equinoxes and solstices.
  seasons: [
    { name: "Spring", color: SEASON_COLORS.spring, month: 4, day: 19 },
    { name: "Summer", color: SEASON_COLORS.earlySummer, month: 8, day: 20 },
    { name: "Autumn", color: SEASON_COLORS.autumn, month: 13, day: 21 },
    { name: "Winter", color: SEASON_COLORS.winter, month: 18, day: 20 },
  ],
  // The cycle takes 30 days, 10 hours and 30 minutes, so four years are exactly 48 cycles. The moon was full at midnight on
  // Hammer 1, 1372 DR, and so it is on the first day of every leap year. The phase is computed for the start of the day,
  // so the offset is shifted by half a day to make the phase match noon.
  moons: [{ name: "Selûne", cycle: 30.4375, offset: 13.96875, faceColor: "#ffffff", shadowColor: "#000000" }],
  categories: [],
  campaigns: [],
  // The year of many adventures for the fifth edition.
  current: { year: 1492, month: 1, day: 1 },
};
