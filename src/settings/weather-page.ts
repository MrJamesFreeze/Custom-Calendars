import type { SettingDefinition, SettingDefinitionItem, SettingDefinitionPage } from "obsidian";
import { formatDate, isValidDate } from "../core/calendar";
import { seasonWeather } from "../core/climate";
import { moveItem } from "../core/editing";
import { NO_CHANGE, isLandscapeUsed, newWeather, removeLandscape, renameLandscape } from "../core/landscapes";
import { sameName, seasonName } from "../core/names";
import type { CalendarDef, LandscapeDef, SeasonWeather, WeatherDef } from "../core/types";
import {
  UNITS,
  WIND_NAMES,
  differenceToCelsius,
  differenceToUnit,
  formatTemperature,
  formatWeather,
  toCelsius,
  toUnit,
} from "../core/weather-format";
import { ConfirmModal } from "../ui/confirm-modal";
import { numberField, textCell, uniqueNameField } from "../ui/fields";
import { type CalendarEditor, TABLE, row, subpage } from "./page-parts";

/** The page about the weather of one calendar: turning it on, the seed, what seasons are like, and days set by hand. */
export function weatherPage(editor: CalendarEditor): SettingDefinitionPage {
  const cal = editor.entry.calendar;
  const { weather } = cal;
  return {
    ...subpage(editor, "Weather", "Generated for every day from its season.", () => 0, [
      {
        name: "Generate weather",
        desc: "Shows weather in the day view, in weeks, and in months wide enough for it. The same day always has the same weather, and it changes little by little from day to day.",
        render: (setting) => {
          setting.addToggle((toggle) =>
            toggle.setValue(weather?.enabled === true).onChange((enabled) => {
              // Turning it off keeps the seed and the days set by hand, so that turning it on again returns the same weather.
              const kept = cal.weather ?? newWeather(randomSeed());
              editor.replace({ ...cal, weather: { ...kept, enabled } });
            }),
          );
        },
      },
      ...(weather?.enabled === true ? details(editor, cal, weather) : []),
    ]),
    displayValue: () => (weather?.enabled === true ? "On" : "Off"),
  };
}

function details(editor: CalendarEditor, cal: CalendarDef, weather: WeatherDef): SettingDefinitionItem[] {
  if (cal.seasons.length === 0) {
    return [
      {
        name: "Add seasons first",
        searchable: false,
        desc: "The weather depends on the season, and this calendar has none yet. You can add them on the Seasons page.",
      },
    ];
  }
  return [
    {
      name: "Seed",
      desc: "The number that all the weather is computed from. A different seed gives different weather, only days set by hand stay.",
      render: (setting) => {
        numberField(setting, { label: "Seed" }, weather.seed, (seed) => {
          weather.seed = seed;
          editor.changed();
        });
        setting.addExtraButton((button) =>
          button
            .setIcon("dices")
            .setTooltip("New seed")
            .onClick(() => editor.replace({ ...cal, weather: { ...weather, seed: randomSeed() } })),
        );
      },
    },
    {
      name: "Temperatures decide about snow",
      searchable: false,
      desc: `At ${formatTemperature(0, editor.temperatureUnit())} and below it snows, above it rains, whatever the season is called. For a snowy season, set its temperatures below freezing. You can change the unit in the plugin settings, under More options.`,
    },
    {
      name: "What the columns mean",
      searchable: false,
      desc: "Most days are between the lowest and the highest temperature. The rest says how many days in a hundred have rain or snow, how many of the others are overcast, and how many have strong wind. The first numbers are guessed from English names such as Winter or Spring, change them as you like. Seasons blend into each other.",
    },
    {
      type: "list",
      cls: TABLE,
      heading: "Weather by season",
      items: cal.seasons.map((_, i) => seasonRow(editor, cal, i)),
    },
    {
      name: "Landscapes for trips",
      searchable: false,
      desc: "The seasons above are the default weather. A landscape says how it differs there: by how many degrees it is warmer (a negative number is colder), and how much rain and strong wind it has, where 100 % is as much as usual. Plan a trip with the map icon next to the weather in the day view.",
    },
    landscapeList(editor, cal, weather),
    {
      type: "list",
      heading: "Days set by hand",
      emptyState: "None yet. Select the pencil next to the weather in the day view.",
      onDelete: (index) => {
        const overrides = weather.overrides.filter((_, i) => i !== index);
        editor.replace({ ...cal, weather: { ...weather, overrides } });
      },
      items: weather.overrides.map((override): SettingDefinition => {
        const around = override.reach === 0 ? "" : ` · reach ${override.reach} ${override.reach === 1 ? "day" : "days"}`;
        return {
          name: isValidDate(cal, override.date) ? formatDate(cal, override.date) : "This date does not exist",
          desc: `${formatWeather(override, editor.temperatureUnit())}, ${WIND_NAMES[override.wind].toLowerCase()}${around}${override.landscape === undefined ? "" : ` · ${override.landscape}`}`,
          searchable: false,
        };
      }),
    },
  ];
}

function seasonRow(editor: CalendarEditor, cal: CalendarDef, index: number): SettingDefinition {
  return row(`Weather ${index + 1}`, (setting) => {
    const season = cal.seasons[index];
    if (season === undefined) return;
    const unit = editor.temperatureUnit();
    const current = seasonWeather(season);
    const change = (key: keyof SeasonWeather, value: number): void => {
      season.weather = { ...seasonWeather(season), [key]: value };
      editor.changed();
    };

    textCell(setting, { label: "Season", wide: true }, seasonName(cal, season));
    for (const [key, label] of [["low", "Lowest"], ["high", "Highest"]] as const) {
      numberField(setting, { label: `${label} ${UNITS[unit].symbol}` }, toUnit(current[key], unit), (n) =>
        change(key, toCelsius(n, unit)),
      );
    }
    for (const [key, label] of [["precipitation", "Rain %"], ["overcast", "Overcast %"], ["strongWind", "Wind %"]] as const) {
      numberField(setting, { label, min: 0, max: 100 }, Math.round(current[key]), (n) => change(key, n));
    }
  });
}

function landscapeList(editor: CalendarEditor, cal: CalendarDef, weather: WeatherDef): SettingDefinitionItem {
  const { landscapes } = weather;
  const replace = (changed: LandscapeDef[], focus?: LandscapeDef): void =>
    editor.replace({ ...cal, weather: { ...weather, landscapes: changed } }, focus);
  return {
    type: "list",
    cls: TABLE,
    heading: "Landscapes",
    emptyState: "No landscapes yet.",
    addItem: {
      name: "Add landscape",
      action: () => {
        const landscape: LandscapeDef = { name: "", ...NO_CHANGE };
        replace([...landscapes, landscape], landscape);
      },
    },
    onReorder: (from, to) => replace(moveItem(landscapes, from, to)),
    onDelete: (index) => {
      const name = landscapes[index]?.name ?? "";
      if (!isLandscapeUsed(cal, name)) return replace(landscapes.filter((_, i) => i !== index));
      new ConfirmModal(
        editor.app,
        "Delete landscape",
        `Trips lead through "${name}", or it has weather set by hand. Without it, those days will have the default weather.`,
        "Delete",
        () => {
          removeLandscape(cal, name);
          editor.replace({ ...cal });
        },
      ).open();
    },
    items: landscapes.map((landscape, i) => landscapeRow(editor, cal, landscape, i)),
  };
}

function landscapeRow(editor: CalendarEditor, cal: CalendarDef, landscape: LandscapeDef, index: number): SettingDefinition {
  return row(`Landscape ${index + 1}`, (setting) => {
    const unit = editor.temperatureUnit();
    const problemWith = (value: string): string | undefined => {
      if (value.trim() === "") return "A name is required";
      const isTaken = cal.weather?.landscapes.some((other) => other !== landscape && sameName(other.name, value)) === true;
      return isTaken ? "Another landscape already uses this name" : undefined;
    };
    const name = uniqueNameField(setting, { label: "Name", placeholder: "Landscape name", wide: true }, landscape.name, problemWith, (value) => {
      renameLandscape(cal, landscape, value);
      editor.changed();
    });
    editor.focusIfNew(landscape, name);
    numberField(setting, { label: `Warmer ${UNITS[unit].symbol}` }, differenceToUnit(landscape.warmer, unit), (n) => {
      landscape.warmer = differenceToCelsius(n, unit);
      editor.changed();
    });
    for (const [key, label] of [["rain", "Rain %"], ["wind", "Wind %"]] as const) {
      numberField(setting, { label, min: 0 }, landscape[key], (n) => {
        landscape[key] = n;
        editor.changed();
      });
    }
  });
}

const randomSeed = (): number => Math.floor(Math.random() * 1_000_000);
