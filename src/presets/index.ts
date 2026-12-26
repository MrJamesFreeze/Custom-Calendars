import type { CalendarDef } from "../core/types";
import { eberron } from "./eberron";
import { exandria } from "./exandria";
import { faerun } from "./faerun";
import { gregorian } from "./gregorian";
import { greyhawk } from "./greyhawk";
import { krynn } from "./krynn";
import { tamriel } from "./tamriel";

export interface Preset {
  title: string;
  /** The world it comes from and what is special about it. Numbers are added by the window (src/settings/preset-modal.ts). */
  desc: string;
  create: () => CalendarDef;
}

/** Ready-made calendars offered in the settings. To add another one, create a file next to this one and add it here. */
export const presets: readonly Preset[] = [
  {
    title: "Gregorian",
    desc: "The real world, with today as the current date.",
    create: () => ({ ...structuredClone(gregorian), current: today() }),
  },
  {
    title: "Greyhawk",
    desc: "Dungeons & Dragons. Festivals of a whole week between the months, and moons with the same phases every year.",
    create: () => structuredClone(greyhawk),
  },
  {
    title: "Faerûn",
    desc: "Dungeons & Dragons, the Forgotten Realms. Weeks of ten days, festivals outside the week, and Shieldmeet once in four years.",
    create: () => structuredClone(faerun),
  },
  {
    title: "Eberron",
    desc: "Dungeons & Dragons. Twelve months named after twelve moons, each with a cycle and a color of its own.",
    create: () => structuredClone(eberron),
  },
  {
    title: "Krynn",
    desc: "Dungeons & Dragons, Dragonlance. The Solamnic calendar and three moons, all full on the Night of the Eye.",
    create: () => structuredClone(krynn),
  },
  {
    title: "Exandria",
    desc: "Dungeons & Dragons, Critical Role. Eleven months from 27 to 32 days long, and two moons: silver Catha and the rarely full Ruidus.",
    create: () => structuredClone(exandria),
  },
  {
    title: "Tamriel",
    desc: "The Elder Scrolls. All six eras, both moons, and the beginning of Skyrim as the current date.",
    create: () => structuredClone(tamriel),
  },
];

/** Today according to the clock of the computer. Only makes sense for the real-world calendar. */
function today(): CalendarDef["current"] {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}
