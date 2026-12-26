import { type App, Modal, Setting } from "obsidian";
import { evenPhaseDays, phaseDaysFit } from "../core/phase-days";
import type { MoonDef, PhaseDays } from "../core/types";
import { numberField } from "../ui/fields";

/** Phases of a moon that does not wax and wane evenly, or not at all. Opened with the icon in the row of the moon, saves every change immediately. */
export class PhasesModal extends Modal {
  constructor(
    app: App,
    private readonly moon: MoonDef,
    private readonly name: string,
    /** Called after every change. */
    private readonly onChange: () => void,
  ) {
    super(app);
  }

  override onOpen(): void {
    this.setTitle(`Phases of ${this.name}`);
    this.render();
  }

  override onClose(): void {
    this.contentEl.empty();
  }

  /** Redraws the window. Called only after a toggle changes, not while typing. */
  private render(): void {
    const { contentEl, moon } = this;
    contentEl.empty();

    new Setting(contentEl)
      .setName("Always full")
      .setDesc("Turn on for a moon that does not wax and wane. Its cycle and offset are then not used.")
      .addToggle((toggle) =>
        toggle.setValue(moon.alwaysFull === true).onChange((value) => {
          if (value) {
            moon.alwaysFull = true;
            delete moon.phaseDays;
          } else {
            delete moon.alwaysFull;
          }
          this.onChange();
          this.render();
        }),
      );
    if (moon.alwaysFull === true) return;

    new Setting(contentEl)
      .setName("Uneven phases")
      .setDesc("Turn on for a moon whose phases are not spread evenly over its cycle.")
      .addToggle((toggle) =>
        toggle.setValue(moon.phaseDays !== undefined).onChange((value) => {
          if (value) moon.phaseDays = wholeDays(evenPhaseDays(moon.cycle));
          else delete moon.phaseDays;
          this.onChange();
          this.render();
        }),
      );

    const { phaseDays } = moon;
    if (phaseDays === undefined) return;

    const check = (): void =>
      error.setText(phaseDaysFit(moon) ? "" : `The phases must follow one another and fit into the cycle of ${moon.cycle} days.`);
    const field = (name: string, key: keyof PhaseDays): void => {
      const setting = new Setting(contentEl).setName(name).setDesc("Days after the new moon.");
      numberField(setting, { label: name, integer: false, min: 0 }, phaseDays[key], (n) => {
        phaseDays[key] = n;
        check();
        this.onChange();
      });
    };
    field("First quarter", "firstQuarter");
    field("Full moon", "full");
    field("Last quarter", "lastQuarter");
    const error = contentEl.createDiv({ cls: "custom-calendars-error", attr: { role: "alert" } });
    check();
  }
}

const wholeDays = (days: PhaseDays): PhaseDays => ({
  firstQuarter: Math.round(days.firstQuarter),
  full: Math.round(days.full),
  lastQuarter: Math.round(days.lastQuarter),
});
