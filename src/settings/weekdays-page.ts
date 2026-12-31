import type { SettingDefinitionPage } from "obsidian";
import { addWeekday, moveWeekday, removeWeekday, shortName } from "../core/editing";
import { nameOrPosition, weekdayName } from "../core/names";
import { type CalendarEditor, controlKey, row, subpage, TABLE } from "./page-parts";
import { selectField, textField } from "../ui/fields";

export function weekdaysPage(editor: CalendarEditor): SettingDefinitionPage {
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
          const short = textField(setting, { label: "Short name", placeholder: shortHint() }, day.abbr ?? "", (value) => {
            if (value.trim() === "") delete day.abbr;
            else day.abbr = value;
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
