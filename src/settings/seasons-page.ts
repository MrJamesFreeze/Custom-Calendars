import type { SettingDefinitionPage } from "obsidian";
import { monthName } from "../core/calendar";
import { SEASON_COLORS } from "../core/colors";
import { nameOrPosition } from "../core/names";
import type { CalendarDef } from "../core/types";
import { type CalendarEditor, row, subpage, TABLE } from "./page-parts";
import { colorField, numberField, selectField, textField } from "../ui/fields";

/** Newly added seasons take these colors in turn, so that they differ from one another right away. */
const NEW_SEASON_COLORS = Object.values(SEASON_COLORS);

export function seasonsPage(editor: CalendarEditor): SettingDefinitionPage {
  const cal = editor.entry.calendar;
  return subpage(editor, "Seasons", "The colored lines above the days.", () => cal.seasons.length, [
    {
      name: "How seasons work",
      searchable: false,
      desc: "A season lasts until the next one begins, even across the end of the year. Add each season once; the order does not matter.",
    },
    {
      type: "list",
      cls: TABLE,
      heading: "Seasons of the year",
      emptyState: "No seasons yet.",
      addItem: {
        name: "Add season",
        action: () => {
          const count = cal.seasons.length;
          const color = NEW_SEASON_COLORS[count % NEW_SEASON_COLORS.length] ?? SEASON_COLORS.spring;
          const season = { name: "", color, month: 1, day: 1 };
          editor.replace({ ...cal, seasons: [...cal.seasons, season] }, season);
        },
      },
      onDelete: (index) => editor.replace({ ...cal, seasons: cal.seasons.filter((_, i) => i !== index) }),
      items: cal.seasons.map((season, i) =>
        row(`Season ${i + 1}`, (setting) => {
          colorField(setting, { label: "Color" }, season.color, (value) => {
            season.color = value;
            editor.changed();
          });
          const name = textField(setting, { label: "Name", placeholder: nameOrPosition("Season", "", i), wide: true }, season.name, (value) => {
            season.name = value;
            editor.changed();
          });
          editor.focusIfNew(season, name);
          selectField(setting, { label: "First month" }, monthNames(cal), season.month - 1, (index) => {
            season.month = index + 1;
            editor.changed();
          });
          numberField(setting, { label: "First day", min: 1 }, season.day, (n) => {
            season.day = n;
            editor.changed();
          });
        }),
      ),
    },
  ]);
}

function monthNames(cal: CalendarDef): string[] {
  return cal.months.map((_, i) => monthName(cal, i + 1));
}
