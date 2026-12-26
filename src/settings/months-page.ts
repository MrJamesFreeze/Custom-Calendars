import type { Setting, SettingDefinitionPage } from "obsidian";
import { addMonth, moveMonth, removeMonth } from "../core/editing";
import { nameOrPosition } from "../core/names";
import type { MonthDef } from "../core/types";
import { LeapModal } from "./leap-modal";
import { type CalendarEditor, row, subpage, TABLE } from "./page-parts";
import { numberField, textField, unit } from "../ui/fields";

export function monthsPage(editor: CalendarEditor): SettingDefinitionPage {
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
