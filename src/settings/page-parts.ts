import type { App, Setting, SettingDefinition, SettingDefinitionItem, SettingDefinitionPage } from "obsidian";
import type { GroupKind, UnknownGroup } from "../core/groups";
import type { CalendarDef, TemperatureUnit } from "../core/types";
import { prepareRow } from "../ui/fields";
import type { CalendarEntry } from "./data";

// What the pages of a calendar in the settings have in common.

/** What the page needs from the settings tab. */
export interface CalendarEditor {
  app: App;
  entry: CalendarEntry;
  temperatureUnit(): TemperatureUnit;
  /** Categories or campaigns that events in notes name, but the calendar does not have. */
  unknownGroups(kind: GroupKind): UnknownGroup[];
  /** Asks, and then removes such a one from the notes. */
  removeFromNotes(kind: GroupKind, name: string): void;
  /** List of problems of the calendar (empty = all good). */
  problems(): string[];
  /** A value changed: save and check. The window is not redrawn. */
  changed(): void;
  /** The number or the order of rows changed: save and rebuild the window. `focus` is a new item that should get the cursor. */
  replace(calendar: CalendarDef, focus?: object): void;
  /** When `item` is the item that was just added, moves the cursor to its field. */
  focusIfNew(item: object, input: HTMLInputElement): void;
  /** Registers a function that is called after every change (for texts that depend on the data). Returns a function that unregisters it. */
  onChanged(callback: () => void): () => void;
}

/** A row with a list of problems. It is at the top of every page and shows only when there is something to show. */
export function problemsRow(editor: CalendarEditor): SettingDefinition {
  return {
    name: "This calendar needs attention",
    id: "problems",
    searchable: false,
    visible: () => editor.problems().length > 0,
    render: (setting) => {
      setting.settingEl.addClass("custom-calendars-problems");
      const refresh = (): void => {
        setting.descEl.empty();
        for (const problem of editor.problems()) setting.descEl.createDiv({ text: problem });
      };
      refresh();
      return editor.onChanged(refresh);
    },
  };
}

export function subpage(
  editor: CalendarEditor,
  name: string,
  desc: string,
  count: () => number,
  items: SettingDefinitionItem[],
): SettingDefinitionPage {
  return { type: "page", name, desc, displayValue: () => String(count()), items: [problemsRow(editor), ...items] };
}

/** Class for lists with several columns. styles.css uses it to show the column headers. */
export const TABLE = "custom-calendars-table";

/** A row of a list with its own fields. */
export function row(name: string, build: (setting: Setting) => void | (() => void)): SettingDefinition {
  return {
    name,
    searchable: false,
    render: (setting) => {
      prepareRow(setting);
      return build(setting);
    },
  };
}

/** Keys of the values that Obsidian reads and writes itself through getControlValue and setControlValue in the tab. */
type CalendarField = "name" | "weekRestartsEachMonth";
export function controlKey(entry: CalendarEntry, field: CalendarField): string {
  return `${entry.id}/${field}`;
}
