// Test data: the Greyhawk preset as it looks in a running campaign, with categories and a different
// current date.
import type { CalendarDef } from "../src/core/types";
import { greyhawk as preset } from "../src/presets/greyhawk";

export const greyhawk: CalendarDef = {
  ...preset,
  categories: [
    { name: "Natural Events", color: "#169914" },
    { name: "Religious Holidays", color: "#d7c133" },
    { name: "Secular Holidays", color: "#2e3ae0" },
    { name: "Magical Events", color: "#7e2be3" },
    { name: "Miscellaneous Events", color: "#1ac1f9" },
  ],
  current: { year: 996, month: 2, day: 19 },
};
