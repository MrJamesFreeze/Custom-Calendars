import type { SettingDefinition, SettingDefinitionPage } from "obsidian";
import { formatDate, isValidDate } from "../core/calendar";
import { erasPage } from "./eras-page";
import { groupsPage } from "./groups-page";
import { monthsPage } from "./months-page";
import { moonsPage } from "./moons-page";
import { type CalendarEditor, controlKey, problemsRow } from "./page-parts";
import { seasonsPage } from "./seasons-page";
import { weatherPage } from "./weather-page";
import { weekdaysPage } from "./weekdays-page";
import { dateFields } from "../ui/date-fields";
import { displayName } from "../ui/fields";

// The settings page of one calendar and its subpages (weekdays, months, eras...).
//
// Nothing is drawn here directly. The functions only return a description ("a page with this list, the list has these rows")
// and Obsidian builds the window from it. This is what makes search in the settings, dragging of rows and deleting work.

export function calendarPage(editor: CalendarEditor, validateName: (name: string) => string | undefined): SettingDefinitionPage {
  const { entry } = editor;
  const cal = entry.calendar;
  return {
    type: "page",
    id: entry.id,
    name: displayName(cal.name),
    // A getter, so that the date is read only when the row is drawn. It may have changed by the time the user returns from the calendar page.
    get desc() {
      return isValidDate(cal, cal.current) ? formatDate(cal, cal.current) : "";
    },
    status: () => (editor.problems().length > 0 ? "warning" : null),
    items: [
      problemsRow(editor),
      {
        name: "Name",
        desc: "Shown above the calendar and written into events. After renaming, you can update your notes when you close the settings.",
        control: { type: "text", key: controlKey(entry, "name"), validate: validateName },
      },
      currentDateRow(editor),
      {
        type: "group",
        heading: "Structure",
        items: [
          weekdaysPage(editor),
          monthsPage(editor),
          erasPage(editor),
          seasonsPage(editor),
          moonsPage(editor),
          weatherPage(editor),
          groupsPage(editor, "category"),
          groupsPage(editor, "campaign"),
        ],
      },
    ],
  };
}

// ---------- Current date ----------

function currentDateRow(editor: CalendarEditor): SettingDefinition {
  const cal = editor.entry.calendar;
  return {
    name: "Current date",
    desc: "Today in your world. You can also set it by right-clicking a day in the calendar.",
    aliases: ["today"],
    render: (setting) => {
      // Obsidian draws the name field itself, in the row above this one. Both rows are in the window only after the drawing is finished.
      window.setTimeout(() => {
        const name = setting.settingEl.previousElementSibling?.querySelector("input");
        if (name) editor.focusIfNew(cal, name);
      }, 0);
      dateFields(setting, cal, cal.current, (date) => {
        cal.current = date;
        editor.changed();
      });
    },
  };
}
