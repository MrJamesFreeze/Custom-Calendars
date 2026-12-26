import type { SettingDefinitionPage } from "obsidian";
import { moveItem } from "../core/editing";
import { moonName, nameOrPosition } from "../core/names";
import { type CalendarEditor, row, subpage, TABLE } from "./page-parts";
import { PhasesModal } from "./phases-modal";
import { colorField, numberField, textField } from "../ui/fields";

export function moonsPage(editor: CalendarEditor): SettingDefinitionPage {
  const cal = editor.entry.calendar;
  return subpage(editor, "Moons", "Phases shown in the day view.", () => cal.moons.length, [
    {
      name: "How moons work",
      searchable: false,
      desc: "The cycle is the number of days from one new moon to the next. The offset moves the phases to later days. Both can have decimals. The moon icon is for a moon whose phases are not spread evenly, or that has phases of its own. Such a moon has its cycle set there. The day view shows the result for any date.",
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
          const cycle = numberField(setting, { label: "Cycle", integer: false, min: 0 }, moon.cycle, (n) => {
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
              button.extraSettingsEl.toggleClass("is-active", moon.phaseDays !== undefined || moon.phases !== undefined);
              // With custom phases, the cycle is the sum of their days.
              cycle.disabled = moon.phases !== undefined;
              cycle.value = String(moon.cycle);
            };
            refresh();
            button
              .setIcon("moon")
              .setTooltip("Phases")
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
