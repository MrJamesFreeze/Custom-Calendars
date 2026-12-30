import type { App, SettingDefinitionPage } from "obsidian";
import { UNITS } from "../core/weather-format";
import { EVENTS_PER_DAY, type MoonInfo, type ShownSessions } from "./data";
import { tagField } from "../ui/tag-field";

export const EVENTS_PER_DAY_KEY = "calendarView/eventsPerDay";
export const MOON_INFO_KEY = "dayView/moonInfo";
export const SESSIONS_KEY = "dayView/sessions";
export const TEMPERATURE_KEY = "temperatureUnit";

/** Hidden tags are not a control of Obsidian, so the page needs to read and save them by itself. */
export interface HiddenTags {
  get: () => readonly string[];
  set: (tags: string[]) => void;
}

/** Options shared by all calendars that are changed once at most. On a page of their own they do not distract from the calendars. */
export function moreOptionsPage(app: App, hiddenTags: HiddenTags): SettingDefinitionPage {
  return {
    type: "page",
    name: "More options",
    desc: "Events per day, moon phases, sessions, the temperature unit and hidden tags.",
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
          {
            name: "Sessions",
            desc: "Which sessions to show when a calendar has a current campaign. Calendars always show all of them, the current campaign first.",
            control: {
              type: "dropdown",
              key: SESSIONS_KEY,
              options: { all: "All campaigns", current: "Current campaign" } satisfies Record<ShownSessions, string>,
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
      {
        type: "group",
        heading: "Events",
        items: [
          {
            name: "Hidden tags",
            desc: "Events from notes with these tags do not appear in the calendar view and in the day view. A tag hides the tags nested in it too. Calendars in bases still show these events.",
            render: (setting) => tagField(app, setting, hiddenTags.get(), (tags) => hiddenTags.set(tags)),
          },
        ],
      },
    ],
  };
}
