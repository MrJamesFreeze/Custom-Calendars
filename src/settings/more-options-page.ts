import type { SettingDefinitionPage } from "obsidian";
import { UNITS } from "../core/weather-format";
import { EVENTS_PER_DAY, type MoonInfo } from "./data";

export const EVENTS_PER_DAY_KEY = "calendarView/eventsPerDay";
export const MOON_INFO_KEY = "dayView/moonInfo";
export const TEMPERATURE_KEY = "temperatureUnit";

/** Options shared by all calendars that are changed once at most. On a page of their own they do not distract from the calendars. */
export function moreOptionsPage(): SettingDefinitionPage {
  return {
    type: "page",
    name: "More options",
    desc: "Events per day, moon phases and the temperature unit.",
    items: [
      {
        type: "group",
        heading: "Calendar view",
        items: [
          {
            name: "Events per day",
            desc: "How many events fit in a day when a week or a month is wide enough for their names. If there are more, the day shows how many are left. A calendar in a base has its own option for this.",
            control: { type: "slider", key: EVENTS_PER_DAY_KEY, min: EVENTS_PER_DAY.min, max: EVENTS_PER_DAY.max, step: 1 },
          },
        ],
      },
      {
        type: "group",
        heading: "Day view",
        items: [
          {
            name: "Moon phases",
            desc: "Where to show the names and phases of moons. With tooltips, the moons take less space; hover over one to see its phase.",
            control: {
              type: "dropdown",
              key: MOON_INFO_KEY,
              options: { beside: "Next to the moon", tooltip: "In a tooltip" } satisfies Record<MoonInfo, string>,
            },
          },
        ],
      },
      {
        type: "group",
        heading: "Weather",
        items: [
          {
            name: "Temperature unit",
            desc: "How temperatures are shown and entered. You turn the weather on in every calendar separately.",
            control: {
              type: "dropdown",
              key: TEMPERATURE_KEY,
              options: Object.fromEntries(Object.entries(UNITS).map(([unit, { name, symbol }]) => [unit, `${name} (${symbol})`])),
            },
          },
        ],
      },
    ],
  };
}
