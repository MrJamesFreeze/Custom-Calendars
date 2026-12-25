import type { CalendarDef } from "../core/types";
import { gregorian } from "./gregorian";
import { greyhawk } from "./greyhawk";

/** Hotové kalendáře, které nabízí nastavení. Další se přidá vlastním souborem vedle a řádkem tady. */
export const presets: { title: string; create: () => CalendarDef }[] = [
  { title: "Gregorian", create: () => ({ ...structuredClone(gregorian), current: today() }) },
  { title: "Greyhawk", create: () => structuredClone(greyhawk) },
];

/** Dnešek podle hodin počítače. Dává smysl jen pro skutečný kalendář. */
function today(): CalendarDef["current"] {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}
