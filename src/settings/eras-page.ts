import type { SettingDefinitionPage } from "obsidian";
import { moveItem } from "../core/editing";
import { eraName, nameOrPosition } from "../core/names";
import type { CalendarDef } from "../core/types";
import { hasYearZero } from "../core/years";
import { type CalendarEditor, row, subpage, TABLE } from "./page-parts";
import { optionalNumberField, selectField, textField, toggleField } from "../ui/fields";

export function erasPage(editor: CalendarEditor): SettingDefinitionPage {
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
          desc: "In the format, {{year}} stands for the number of the year; an empty format shows just the number. The first year says where an era begins, and numbering starts again there; leave it empty for the oldest era. Count down is for years that run backwards towards the next era, like BC. With year 0, an era starts with it instead of 1. In the oldest era it is between -1 and 1.",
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
                refreshYearZero();
                editor.changed();
              });
              // Years that count down end with 1, so there is nothing to choose.
              const canChoose = (): boolean => era.reverse !== true;
              const yearZero = toggleField(setting, { label: "Year 0" }, hasYearZero(cal, i), (value) => {
                if (!canChoose()) return; // Obsidian calls this for setValue too
                era.yearZero = value;
                editor.changed();
              });
              const refreshYearZero = (): void => {
                yearZero.setDisabled(!canChoose()).setValue(hasYearZero(cal, i));
              };
              refreshYearZero();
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
