import type { SettingDefinition, SettingDefinitionPage } from "obsidian";
import { distinctColor } from "../core/colors";
import { moveItem } from "../core/editing";
import { sameName, type UnknownCategory } from "./data";
import { type CalendarEditor, row, subpage, TABLE } from "./page-parts";
import { colorField, uniqueNameField } from "../ui/fields";
import { iconField } from "../ui/icons";

export function categoriesPage(editor: CalendarEditor): SettingDefinitionPage {
  const cal = editor.entry.calendar;
  return subpage(editor, "Categories", "Kinds of events, their colors and icons.", () => cal.categories.length, [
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
          iconField(editor.app, setting, { label: "Icon" }, category.icon, (icon) => {
            if (icon === undefined) delete category.icon;
            else category.icon = icon;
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
