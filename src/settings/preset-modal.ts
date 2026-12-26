import { type App, Modal, Setting } from "obsidian";
import type { CalendarDef } from "../core/types";
import { formatYear } from "../core/years";
import { presets } from "../presets";

/** A window with ready-made calendars: what each of them is, and a button that adds it. */
export class PresetModal extends Modal {
  constructor(
    app: App,
    private readonly onChoose: (calendar: CalendarDef) => void,
  ) {
    super(app);
  }

  override onOpen(): void {
    this.setTitle("Add a ready-made calendar");
    this.modalEl.addClass("custom-calendars-presets");
    for (const { title, desc, create } of presets) {
      const calendar = create();
      const row = new Setting(this.contentEl).setName(title).addButton((button) =>
        button.setButtonText("Add").onClick(() => {
          this.close();
          this.onChoose(calendar);
        }),
      );
      row.descEl.createDiv({ text: desc });
      row.descEl.createDiv({ cls: "custom-calendars-preset-facts", text: facts(calendar) });
    }
  }

  override onClose(): void {
    this.contentEl.empty();
  }
}

/** "365 or 366 days a year · 10-day week · 1 moon · 1492 DR" */
function facts(cal: CalendarDef): string {
  const sum = (numbers: number[]): number => numbers.reduce((a, b) => a + b, 0);
  const shortest = sum(cal.months.map(({ length, appears }) => (appears === undefined ? length : 0)));
  const longest = sum(cal.months.map(({ length, leap }) => length + (leap?.extraDays ?? 0)));
  const moons = cal.moons.length;
  return [
    `${shortest === longest ? shortest : `${shortest} or ${longest}`} days a year`,
    `${cal.weekdays.length}-day week`,
    ...(moons === 0 ? [] : [`${moons} ${moons === 1 ? "moon" : "moons"}`]),
    formatYear(cal, cal.current.year),
  ]
    .map((fact) => fact.replaceAll(" ", "\u00a0").replaceAll("-", "\u2011")) // a line breaks only between facts
    .join("\u00a0· ");
}
