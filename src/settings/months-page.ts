import type { Setting, SettingDefinitionPage } from "obsidian";
import { addMonth, moveMonth, removeMonth } from "../core/editing";
import { nameOrPosition } from "../core/names";
import type { CalendarDef, MonthDef } from "../core/types";
import { MonthYearsModal } from "./month-years-modal";
import { type CalendarEditor, row, subpage, TABLE } from "./page-parts";
import { numberField, textField, unit } from "../ui/fields";

export function monthsPage(editor: CalendarEditor): SettingDefinitionPage {
  const cal = editor.entry.calendar;
  return subpage(editor, "Months", "Month names, lengths and leap days.", () => cal.months.length, [
    {
      name: "How months work",
      searchable: false,
      desc: "Add a festival that stands between months as a short month of its own. The first icon sets leap days, and in which years the month exists, for months like Shieldmeet in Faerûn. The crossed-out calendar puts a month outside the week: its days have no weekday, and the week goes on after them. Settle the order before you add events: an event remembers the number of its month, not the name.",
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
      items: cal.months.map((month, i) => row(`Month ${i + 1}`, (setting) => monthRow(editor, setting, cal, month, i))),
    },
  ]);
}

function monthRow(editor: CalendarEditor, setting: Setting, cal: CalendarDef, month: MonthDef, index: number): void {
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
      button.extraSettingsEl.toggleClass("is-active", leap !== undefined || month.appears !== undefined);
    };
    refresh();
    button
      .setIcon("calendar-plus")
      .setTooltip("Years and leap days")
      .onClick(() =>
        new MonthYearsModal(editor.app, cal, index, () => {
          refresh();
          editor.changed();
        }).open(),
      );
  });
  setting.addExtraButton((button) => {
    const { extraSettingsEl } = button;
    const refresh = (): void => {
      extraSettingsEl.toggleClass("is-active", month.outsideWeek === true);
      extraSettingsEl.setAttr("aria-pressed", String(month.outsideWeek === true));
    };
    button
      .setIcon("calendar-off")
      .setTooltip("Outside the week")
      .onClick(() => {
        if (month.outsideWeek === true) delete month.outsideWeek;
        else month.outsideWeek = true;
        refresh();
        editor.changed();
      });
    refresh();
  });
}
