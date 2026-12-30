// The classic (proleptic) Gregorian calendar. A preset in the plugin settings and test data at the same time.
// The core numbers years astronomically: 1 BC = year 0, 44 BC = year -43.
import { SEASON_COLORS } from "../core/colors";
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
  // Day 1 of year 1 is a Monday in the proleptic Gregorian calendar (index 1 in a week that starts on Sunday).
  firstWeekday: 1,
  months: [
    { name: "January", length: 31 },
    {
      name: "February",
      length: 28,
      // Every 4th year is a leap year, except every 100th, but every 400th is one again.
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
  // Before year 1, years count backwards: year 0 is 1 BC, year -1 is 2 BC. There is no year zero in writing.
  eras: [
    { name: "Before Christ", format: "{{year}} BC", reverse: true },
    { name: "Anno Domini", format: "{{year}} AD", startYear: 1 },
  ],
  // Astronomical seasons of the northern hemisphere (approximately).
  seasons: [
    { name: "Spring", color: SEASON_COLORS.spring, month: 3, day: 20 },
    { name: "Summer", color: SEASON_COLORS.earlySummer, month: 6, day: 21 },
    { name: "Autumn", color: SEASON_COLORS.autumn, month: 9, day: 22 },
    { name: "Winter", color: SEASON_COLORS.winter, month: 12, day: 21 },
  ],
  // The real Moon: the mean synodic month has 29.530589 days. The reference new moon was on January 6, 2000 at 18:14 UTC.
  // (The offset is reduced by whole cycles, so it is a small number with the same result.)
  // The phase is computed for the start of the day, so the offset is shifted by half a day to make the phase match noon.
  moons: [{ name: "Moon", cycle: 29.530588853, offset: 9.9809, faceColor: "#f5f3ce", shadowColor: "#000000" }],
  categories: [],
  campaigns: [],
  current: { year: 2026, month: 12, day: 25 },
};
