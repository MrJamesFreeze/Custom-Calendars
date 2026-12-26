import type { CalendarDef } from "../core/types";
import { faerun } from "./faerun";
import { gregorian } from "./gregorian";
import { greyhawk } from "./greyhawk";
import { tamriel } from "./tamriel";

/** Ready-made calendars offered in the settings. To add another one, create a file next to this one and add a line here. */
export const presets: { title: string; create: () => CalendarDef }[] = [
  { title: "Gregorian", create: () => ({ ...structuredClone(gregorian), current: today() }) },
  { title: "Greyhawk", create: () => structuredClone(greyhawk) },
  { title: "Faerûn", create: () => structuredClone(faerun) },
  { title: "Tamriel", create: () => structuredClone(tamriel) },
];

/** Today according to the clock of the computer. Only makes sense for the real-world calendar. */
function today(): CalendarDef["current"] {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}
