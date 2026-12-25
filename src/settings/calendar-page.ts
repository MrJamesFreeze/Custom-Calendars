import type { Setting, SettingDefinition, SettingDefinitionPage } from "obsidian";
import { formatDate, isValidDate, monthName } from "../core/calendar";
import { SEASON_COLORS, distinctColor } from "../core/colors";
import {
  addMonth,
  addWeekday,
  moveItem,
  moveMonth,
  moveWeekday,
  removeMonth,
  removeWeekday,
  shortName,
} from "../core/editing";
import { eraName, moonName, nameOrPosition, weekdayName } from "../core/names";
import type { CalendarDef, MonthDef } from "../core/types";
import { type CalendarEntry, type UnknownCategory, sameName } from "./data";
import { dateFields } from "../ui/date-fields";
import {
  colorField,
  displayName,
  numberField,
  optionalNumberField,
  selectField,
  textField,
  uniqueNameField,
  unit,
} from "../ui/fields";
import { LeapModal } from "./leap-modal";
import { type CalendarEditor, TABLE, problemsRow, row, subpage } from "./page-parts";
import { PhasesModal } from "./phases-modal";
import { weatherPage } from "./weather-page";

// The settings page of one calendar and its subpages (weekdays, months, eras...).
//
// Nothing is drawn here directly. The functions only return a description ("a page with this list, the list has these rows")
// and Obsidian builds the window from it. This is what makes search in the settings, dragging of rows and deleting work.

/** Keys of the values that Obsidian reads and writes itself through getControlValue and setControlValue in the tab. */
export type CalendarField = "name" | "weekRestartsEachMonth";
export function controlKey(entry: CalendarEntry, field: CalendarField): string {
  return `${entry.id}/${field}`;
}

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
          categoriesPage(editor),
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

function monthNames(cal: CalendarDef): string[] {
  return cal.months.map((_, i) => monthName(cal, i + 1));
}

// ---------- Weekdays ----------

function weekdaysPage(editor: CalendarEditor): SettingDefinitionPage {
  const { entry } = editor;
  const cal = entry.calendar;
  return subpage(editor, "Weekdays", "Day names and how weeks run.", () => cal.weekdays.length, [
    {
      name: "How weekdays work",
      searchable: false,
      desc: "A week can have any number of days. The short name is optional and shows in narrow calendars; leave it empty to use the beginning of the name.",
    },
    {
      type: "list",
      cls: TABLE,
      heading: "Days of the week",
      addItem: {
        name: "Add weekday",
        action: () => {
          const next = addWeekday(cal);
          editor.replace(next, next.weekdays.at(-1));
        },
      },
      onReorder: (from, to) => editor.replace(moveWeekday(cal, from, to)),
      // The last item cannot be deleted, so it does not even show the delete button.
      onDelete: cal.weekdays.length > 1 ? (index) => editor.replace(removeWeekday(cal, index)) : undefined,
      items: cal.weekdays.map((day, i) =>
        row(`Weekday ${i + 1}`, (setting) => {
          const name = textField(setting, { label: "Name", placeholder: nameOrPosition("Weekday", "", i), wide: true }, day.name, (value) => {
            day.name = value;
            short.placeholder = shortHint();
            editor.changed();
          });
          editor.focusIfNew(day, name);
          // The empty field shows the short name that will be used instead.
          const shortHint = (): string => shortName(weekdayName(cal, i));
          const short = textField(setting, { label: "Short name", placeholder: shortHint() }, day.abbr, (value) => {
            day.abbr = value;
            editor.changed();
          });
          short.addClass("custom-calendars-short");
        }),
      ),
    },
    {
      type: "group",
      heading: "Weeks",
      items: [
        {
          name: "First weekday",
          desc: "The weekday on which year 1 begins. All other dates are counted from it.",
          render: (setting) => {
            // The options are filled in again after every change, so that the list shows the names as they were just edited.
            const fill = (): void => {
              setting.controlEl.empty();
              selectField(setting, { label: "First weekday" }, cal.weekdays.map((_, i) => weekdayName(cal, i)), cal.firstWeekday, (i) => {
                cal.firstWeekday = i;
                editor.changed();
              });
            };
            fill();
            return editor.onChanged(fill);
          },
        },
        {
          name: "Restart the week every month",
          desc: "Turn on if every month begins on the first weekday chosen above. Turn off if weeks run on from month to month, as they do in the real world.",
          control: { type: "toggle", key: controlKey(entry, "weekRestartsEachMonth") },
        },
      ],
    },
  ]);
}

// ---------- Months ----------

function monthsPage(editor: CalendarEditor): SettingDefinitionPage {
  const cal = editor.entry.calendar;
  return subpage(editor, "Months", "Month names, lengths and leap days.", () => cal.months.length, [
    {
      name: "How months work",
      searchable: false,
      desc: "Add a festival that stands between months as a short month of its own. The calendar icon sets leap days. Settle the order before you add events: an event remembers the number of its month, not the name.",
    },
    {
      type: "list",
      cls: TABLE,
      heading: "Months of the year",
      addItem: {
        name: "Add month",
        action: () => {
          const next = addMonth(cal);
          editor.replace(next, next.months.at(-1));
        },
      },
      onReorder: (from, to) => editor.replace(moveMonth(cal, from, to)),
      onDelete: cal.months.length > 1 ? (index) => editor.replace(removeMonth(cal, index)) : undefined,
      items: cal.months.map((month, i) => row(`Month ${i + 1}`, (setting) => monthRow(editor, setting, month, i))),
    },
  ]);
}

function monthRow(editor: CalendarEditor, setting: Setting, month: MonthDef, index: number): void {
  const name = textField(setting, { label: "Name", placeholder: nameOrPosition("Month", "", index), wide: true }, month.name, (value) => {
    month.name = value;
    editor.changed();
  });
  editor.focusIfNew(month, name);
  numberField(setting, { label: "Days", min: 1 }, month.length, (n) => {
    month.length = n;
    editor.changed();
  });
  const extraDays = unit(setting, "");
  extraDays.addClass("custom-calendars-extra-days");
  setting.addExtraButton((button) => {
    const refresh = (): void => {
      const { leap } = month;
      extraDays.setText(leap === undefined ? "" : `+${leap.extraDays}`);
      button.extraSettingsEl.toggleClass("is-active", leap !== undefined);
    };
    refresh();
    button
      .setIcon("calendar-plus")
      .setTooltip("Leap days")
      .onClick(() =>
        new LeapModal(editor.app, month, nameOrPosition("Month", month.name, index), () => {
          refresh();
          editor.changed();
        }).open(),
      );
  });
}

// ---------- Eras ----------

function erasPage(editor: CalendarEditor): SettingDefinitionPage {
  const cal = editor.entry.calendar;
  return {
    ...subpage(
      editor,
      "Eras",
      "How years are counted and written, such as 44 BC.",
      () => cal.eras.length,
      [
        {
          name: "How eras work",
          searchable: false,
          desc: "In the format, {{year}} stands for the number of the year; an empty format shows just the number. The first year says where an era begins, and numbering starts again from 1 there; leave it empty for the oldest era. Count down is for years that run backwards towards the next era, like BC.",
        },
        {
          type: "list",
          cls: TABLE,
          heading: "Eras from oldest to newest",
          addItem: {
            name: "Add era",
            action: () => {
              const era = { name: "", format: "", startYear: nextEraStart(cal) };
              editor.replace({ ...cal, eras: [...cal.eras, era] }, era);
            },
          },
          onReorder: (from, to) => editor.replace({ ...cal, eras: moveItem(cal.eras, from, to) }),
          onDelete:
            cal.eras.length > 1
              ? (index) => editor.replace({ ...cal, eras: cal.eras.filter((_, i) => i !== index) })
              : undefined,
          items: cal.eras.map((era, i) =>
            row(`Era ${i + 1}`, (setting) => {
              const name = textField(setting, { label: "Name", placeholder: nameOrPosition("Era", "", i), wide: true }, era.name, (value) => {
                era.name = value;
                editor.changed();
              });
              editor.focusIfNew(era, name);
              textField(setting, { label: "Format", placeholder: "{{year}}", wide: true }, era.format, (value) => {
                era.format = value;
                editor.changed();
              });
              optionalNumberField(setting, { label: "First year", placeholder: "None" }, era.startYear, (n) => {
                if (n === undefined) delete era.startYear;
                else era.startYear = n;
                editor.changed();
              });
              selectField(setting, { label: "Years" }, ["Count up", "Count down"], era.reverse === true ? 1 : 0, (choice) => {
                if (choice === 1) era.reverse = true;
                else delete era.reverse;
                editor.changed();
              });
            }),
          ),
        },
      ],
    ),
    // For eras, their names are more useful than their number.
    displayValue: () => cal.eras.map((_, i) => eraName(cal, i)).join(", "),
  };
}

/** A new era starts after the last existing one, so that the calendar does not become invalid right after adding it. */
function nextEraStart(cal: CalendarDef): number {
  const last = cal.eras.at(-1)?.startYear;
  return Math.max(cal.current.year, last === undefined ? 1 : last + 1);
}

// ---------- Seasons ----------

/** Newly added seasons take these colors in turn, so that they differ from one another right away. */
const NEW_SEASON_COLORS = Object.values(SEASON_COLORS);

function seasonsPage(editor: CalendarEditor): SettingDefinitionPage {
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

// ---------- Moons ----------

function moonsPage(editor: CalendarEditor): SettingDefinitionPage {
  const cal = editor.entry.calendar;
  return subpage(editor, "Moons", "Phases shown in the day view.", () => cal.moons.length, [
    {
      name: "How moons work",
      searchable: false,
      desc: "The cycle is the number of days from one new moon to the next. The offset moves the phases to later days. Both can have decimals. The moon icon is for a moon whose phases are not spread evenly. The day view shows the result for any date.",
    },
    {
      type: "list",
      cls: TABLE,
      heading: "Moons in the sky",
      emptyState: "No moons yet.",
      addItem: {
        name: "Add moon",
        action: () => {
          const moon = {
            name: "",
            cycle: 28,
            offset: 0,
            faceColor: "#ffffff",
            shadowColor: "#000000",
          };
          editor.replace({ ...cal, moons: [...cal.moons, moon] }, moon);
        },
      },
      onReorder: (from, to) => editor.replace({ ...cal, moons: moveItem(cal.moons, from, to) }),
      onDelete: (index) => editor.replace({ ...cal, moons: cal.moons.filter((_, i) => i !== index) }),
      items: cal.moons.map((moon, i) =>
        row(`Moon ${i + 1}`, (setting) => {
          const name = textField(setting, { label: "Name", placeholder: nameOrPosition("Moon", "", i), wide: true }, moon.name, (value) => {
            moon.name = value;
            editor.changed();
          });
          editor.focusIfNew(moon, name);
          numberField(setting, { label: "Cycle", integer: false, min: 0 }, moon.cycle, (n) => {
            moon.cycle = n;
            editor.changed();
          });
          numberField(setting, { label: "Offset", integer: false }, moon.offset, (n) => {
            moon.offset = n;
            editor.changed();
          });
          colorField(setting, { label: "Lit" }, moon.faceColor, (value) => {
            moon.faceColor = value;
            editor.changed();
          });
          colorField(setting, { label: "Shadow" }, moon.shadowColor, (value) => {
            moon.shadowColor = value;
            editor.changed();
          });
          setting.addExtraButton((button) => {
            const refresh = (): void => {
              button.extraSettingsEl.toggleClass("is-active", moon.phaseDays !== undefined);
            };
            refresh();
            button
              .setIcon("moon")
              .setTooltip("Uneven phases")
              .onClick(() =>
                new PhasesModal(editor.app, moon, moonName(cal, i), () => {
                  refresh();
                  editor.changed();
                }).open(),
              );
          });
        }),
      ),
    },
  ]);
}

// ---------- Event categories ----------

function categoriesPage(editor: CalendarEditor): SettingDefinitionPage {
  const cal = editor.entry.calendar;
  return subpage(editor, "Categories", "Kinds of events and their colors.", () => cal.categories.length, [
    {
      type: "list",
      cls: TABLE,
      heading: "Event categories",
      emptyState: "No categories yet.",
      addItem: {
        name: "Add category",
        action: () => {
          const category = { name: "", color: distinctColor(cal.categories.map((c) => c.color)) };
          editor.replace({ ...cal, categories: [...cal.categories, category] }, category);
        },
      },
      onReorder: (from, to) => editor.replace({ ...cal, categories: moveItem(cal.categories, from, to) }),
      onDelete: (index) => editor.replace({ ...cal, categories: cal.categories.filter((_, i) => i !== index) }),
      items: cal.categories.map((category, i) =>
        row(`Category ${i + 1}`, (setting) => {
          colorField(setting, { label: "Color" }, category.color, (value) => {
            category.color = value;
            editor.changed();
          });
          const problemWith = (value: string): string | undefined => {
            if (value.trim() === "") return "A name is required";
            const isTaken = cal.categories.some((other) => other !== category && sameName(other.name, value));
            return isTaken ? "Another category already uses this name" : undefined;
          };
          const options = { label: "Name", placeholder: "Category name", wide: true };
          const name = uniqueNameField(setting, options, category.name, problemWith, (value) => {
            category.name = value;
            editor.changed();
          });
          editor.focusIfNew(category, name);
        }),
      ),
    },
    {
      type: "list",
      heading: "Used in notes, but not defined",
      visible: () => editor.unknownCategories().length > 0,
      // A getter, so that the notes are read when the page opens and not when the plugin starts.
      get items() {
        return editor.unknownCategories().map((unknown) => unknownCategoryRow(editor, unknown));
      },
    },
  ]);
}

/** A category that some events name, although the calendar does not have it. It can be added, or removed from the events. */
function unknownCategoryRow(editor: CalendarEditor, { name, count }: UnknownCategory): SettingDefinition {
  const cal = editor.entry.calendar;
  return {
    name,
    desc: eventCount(count),
    searchable: false,
    render: (setting) => {
      setting.addExtraButton((button) =>
        button
          .setIcon("plus")
          .setTooltip("Add category")
          .onClick(() => {
            const category = { name, color: distinctColor(cal.categories.map((c) => c.color)) };
            editor.replace({ ...cal, categories: [...cal.categories, category] });
          }),
      );
      setting.addExtraButton((button) =>
        button
          .setIcon("trash-2")
          .setTooltip("Remove from notes")
          .onClick(() => editor.removeFromNotes(name)),
      );
      // The user may give this name to a category above, or change the notes.
      return editor.onChanged(() => {
        const current = editor.unknownCategories().find((unknown) => sameName(unknown.name, name));
        setting.settingEl.toggle(current !== undefined);
        if (current !== undefined) setting.setDesc(eventCount(current.count));
      });
    },
  };
}

const eventCount = (count: number): string => (count === 1 ? "1 event" : `${count} events`);
