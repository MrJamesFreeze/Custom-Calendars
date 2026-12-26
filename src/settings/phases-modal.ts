import { type App, Modal, Setting } from "obsidian";
import { moveItem } from "../core/editing";
import { phaseOnDay } from "../core/moons";
import { capitalize } from "../core/names";
import { PHASE_NAMES, evenPhaseDays, evenPhases, phaseDaysFit, totalDays } from "../core/phase-days";
import type { MoonDef, PhaseDays, PhaseSpan } from "../core/types";
import { dragHandle } from "../ui/drag-rows";
import { numberField, prepareRow, selectField, unit } from "../ui/fields";
import { moonIcon } from "../ui/moon-icon";

/** The most icons in the preview of a cycle. A longer cycle shows only some of its days. */
const PREVIEW_ICONS = 40;

/**
 * Phases of a moon that does not wax and wane evenly, or that has phases of its own. Opened with the icon in the row of the
 * moon, saves every change immediately.
 */
export class PhasesModal extends Modal {
  private previewEl!: HTMLElement;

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

  private changed(): void {
    const { moon } = this;
    if (moon.phases !== undefined) moon.cycle = totalDays(moon.phases);
    this.onChange();
    this.drawPreview();
  }

  /** Redraws the window. Called only after a toggle changes, not while typing. */
  private render(): void {
    const { contentEl, moon } = this;
    contentEl.empty();

    new Setting(contentEl)
      .setName("Custom phases")
      .setDesc("Turn on for a moon with phases of its own, for example one that is always full.")
      .addToggle((toggle) =>
        toggle.setValue(moon.phases !== undefined).onChange((value) => {
          if (value) {
            moon.phases = evenPhases(moon.cycle);
            delete moon.phaseDays;
          } else {
            delete moon.phases;
          }
          this.render();
          this.changed();
        }),
      );
    if (moon.phases === undefined) this.renderUneven();
    else this.renderList();

    this.previewEl = contentEl.createDiv({ cls: "custom-calendars-phases-preview" });
    this.drawPreview();
  }

  private renderUneven(): void {
    const { contentEl, moon } = this;
    new Setting(contentEl)
      .setName("Uneven phases")
      .setDesc("Turn on for a moon whose phases are not spread evenly over its cycle.")
      .addToggle((toggle) =>
        toggle.setValue(moon.phaseDays !== undefined).onChange((value) => {
          if (value) moon.phaseDays = wholeDays(evenPhaseDays(moon.cycle));
          else delete moon.phaseDays;
          this.render();
          this.changed();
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
        this.changed();
      });
    };
    field("First quarter", "firstQuarter");
    field("Full moon", "full");
    field("Last quarter", "lastQuarter");
    const error = contentEl.createDiv({ cls: "custom-calendars-error", attr: { role: "alert" } });
    check();
  }

  private renderList(): void {
    const { contentEl, moon } = this;
    new Setting(contentEl)
      .setName("Phases of one cycle")
      .setDesc("They follow one another from the top, and then again from the first one. The length of the cycle is the sum of their days.")
      .setHeading()
      .addExtraButton((button) =>
        button
          .setIcon("plus")
          .setTooltip("Add phase")
          .onClick(() => {
            const phases = moon.phases ?? [];
            moon.phases = [...phases, nextPhase(phases)];
            this.renderRows(list);
            this.changed();
          }),
      );
    const list = contentEl.createDiv({ cls: "custom-calendars-phases" });
    this.renderRows(list);
  }

  /** Phases with their days. The rows are drawn again when one is added, removed or moved, but the list itself stays. */
  private renderRows(list: HTMLElement): void {
    const { phases } = this.moon;
    if (phases === undefined) return;
    const replace = (changed: PhaseSpan[]): void => {
      this.moon.phases = changed;
      this.renderRows(list);
      this.changed();
    };

    list.empty();
    phases.forEach((phase, index) => {
      const row = new Setting(list);
      prepareRow(row);
      const labels = PHASE_NAMES.map(capitalize);
      selectField(row, { label: "Phase", wide: true }, labels, PHASE_NAMES.indexOf(phase.name), (choice) => {
        phase.name = PHASE_NAMES[choice] ?? phase.name;
        this.changed();
      });
      numberField(row, { label: "Days", min: 1 }, phase.days, (n) => {
        phase.days = n;
        this.changed();
      });
      unit(row, "days");
      // A moon needs at least one phase. The list is turned off with the toggle at the top.
      if (phases.length > 1) {
        row.addExtraButton((button) =>
          button
            .setIcon("x")
            .setTooltip("Delete phase")
            .onClick(() => replace(phases.filter((_, i) => i !== index))),
        );
        row.addExtraButton((button) => {
          button.setIcon("menu").setTooltip("Drag to rearrange");
          dragHandle(button.extraSettingsEl, list, index, (from, to) => replace(moveItem(phases, from, to)));
        });
      }
    });
  }

  /** What the moon looks like during one cycle. */
  private drawPreview(): void {
    const { previewEl, moon } = this;
    previewEl.empty();
    if (!phaseDaysFit(moon) || moon.cycle <= 0) return;
    previewEl.createDiv({ cls: "custom-calendars-phases-length", text: `One cycle, ${moon.cycle} ${moon.cycle === 1 ? "day" : "days"}` });
    const icons = previewEl.createDiv({ cls: "custom-calendars-phases-icons" });
    const count = Math.min(PREVIEW_ICONS, Math.ceil(moon.cycle));
    for (let i = 0; i < count; i++) moonIcon(icons, moon, phaseOnDay(moon, Math.floor((moon.cycle * i) / count)));
  }
}

/** A new phase continues after the last one, and lasts as long. */
function nextPhase(phases: readonly PhaseSpan[]): PhaseSpan {
  const last = phases.at(-1);
  const index = last === undefined ? 0 : (PHASE_NAMES.indexOf(last.name) + 1) % PHASE_NAMES.length;
  return { name: PHASE_NAMES[index] ?? "new", days: last?.days ?? 1 };
}

const wholeDays = (days: PhaseDays): PhaseDays => ({
  firstQuarter: Math.round(days.firstQuarter),
  full: Math.round(days.full),
  lastQuarter: Math.round(days.lastQuarter),
});
