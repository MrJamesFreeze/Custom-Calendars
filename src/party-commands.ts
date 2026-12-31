import type { Editor } from "obsidian";
import { formatDate, monthName } from "./core/calendar";
import { NO_STORY, isSessionOf, lastSession, usableGroups } from "./core/groups";
import { usableLandscapes } from "./core/landscapes";
import { DEFAULT_WEATHER, currentStory, moveParty, placeOn, placeText, setCurrentStory } from "./core/trips";
import type { CalDate, CalendarDef, TemperatureUnit } from "./core/types";
import { weatherOn } from "./core/weather";
import { formatWeather } from "./core/weather-format";
import { noteLink } from "./events/event-link";
import type CustomCalendarsPlugin from "./main";
import type { CalendarEntry } from "./settings/data";
import { ChoiceModal } from "./ui/choice-modal";
import { displayName } from "./ui/fields";
import { openTrip } from "./views/trip-modal";
import { openWeather } from "./views/weather-modal";

type Action = (entry: CalendarEntry) => void;

export interface PartyActions {
  changeStory: Action;
  openLastSession: Action;
  changeLandscape: Action;
  planTrip: Action;
  setWeather: Action;
  insertWeather: (entry: CalendarEntry, editor: Editor) => void;
}

/** What commands do with the current story, with the place where its party is, and with its weather. They are added in current-date.ts. */
export function partyActions(plugin: CustomCalendarsPlugin, announce: (text: string) => void): PartyActions {
  const { app } = plugin;
  const nameOf = ({ calendar }: CalendarEntry): string => displayName(calendar.name);

  /** Trips change only the weather, so without it they would do nothing that the user could see. */
  const needsWeather =
    <Rest extends unknown[]>(action: (entry: CalendarEntry, ...rest: Rest) => void) =>
    (entry: CalendarEntry, ...rest: Rest): void => {
      const { weather, seasons } = entry.calendar;
      if (weather?.enabled !== true) announce(`Turn on the weather of ${nameOf(entry)} in the settings first`);
      else if (seasons.length === 0) announce(`${nameOf(entry)} has no weather, because it has no seasons yet`);
      else action(entry, ...rest);
    };

  return {
    changeStory: (entry) => {
      const { calendar } = entry;
      const stories = usableGroups(calendar.stories);
      if (stories.length === 0) return announce(`${nameOf(entry)} has no stories yet`);
      const choices = [...stories, undefined].map((story) => ({ text: story?.name ?? NO_STORY, value: story }));
      new ChoiceModal(app, "Change current story to…", choices, (story) => {
        setCurrentStory(calendar, story);
        plugin.requestSave();
        announce(`${nameOf(entry)}: ${story?.name ?? NO_STORY}`);
      }).open();
    },

    openLastSession: (entry) => {
      const { calendar } = entry;
      const story = currentStory(calendar);
      // Hidden tags do not matter here. Sorted by the names of notes, so that from two daily notes the later one is used.
      const sessions = plugin.eventIndex
        .getAll(entry)
        .filter((event) => isSessionOf(event.entry, story))
        .sort((a, b) => a.file.basename.localeCompare(b.file.basename, undefined, { numeric: true }) || a.index - b.index);
      const last = lastSession(sessions, calendar.current);
      if (last === undefined) {
        return announce(`${story?.name ?? nameOf(entry)} has no session until ${formatDate(calendar, calendar.current)}`);
      }
      void app.workspace.openLinkText(noteLink(app, last.file, last.entry.heading), "");
    },

    changeLandscape: needsWeather((entry) => {
      const { calendar } = entry;
      const names = usableLandscapes(calendar.weather?.landscapes ?? []).map(({ name }) => name);
      const choices = [undefined, ...names].map((name) => ({ text: name ?? DEFAULT_WEATHER, value: name }));
      new ChoiceModal(app, `Landscape from ${formatDate(calendar, calendar.current)}…`, choices, (landscape) => {
        moveParty(calendar, calendar.current, landscape);
        plugin.requestSave({ entry, date: calendar.current }); // open views show the day that has changed
        announce(`${nameOf(entry)}: ${landscape ?? DEFAULT_WEATHER} from ${formatDate(calendar, calendar.current)}`);
      }).open();
    }),

    planTrip: needsWeather((entry) => {
      const { calendar } = entry;
      plugin.state.select(entry, calendar.current); // so that open views show what the window changes
      openTrip(plugin, calendar, calendar.current, placeOn(calendar, calendar.current)?.trip);
    }),

    setWeather: needsWeather((entry) => {
      const { calendar } = entry;
      plugin.state.select(entry, calendar.current);
      openWeather(plugin, calendar, calendar.current);
    }),

    insertWeather: needsWeather(({ calendar }: CalendarEntry, editor: Editor) =>
      editor.replaceSelection(weatherText(calendar, calendar.current, plugin.settings.temperatureUnit)),
    ),
  };
}

/** "Fireseek 19, 14 °C, partly cloudy, Desert" */
function weatherText(cal: CalendarDef, date: CalDate, unit: TemperatureUnit): string {
  const weather = weatherOn(cal, date);
  const place = weather?.place;
  return [
    `${monthName(cal, date.month)} ${date.day}`,
    ...(weather === undefined ? [] : [formatWeather(weather, unit)]),
    // At home there is nothing to add, unless the party is on its way there.
    ...(place === undefined || (place.landscape === undefined && place.way === undefined) ? [] : [placeText(place)]),
  ].join(", ");
}
