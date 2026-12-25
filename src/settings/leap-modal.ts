import { type App, Modal, Setting } from "obsidian";
import type { LeapRule, MonthDef } from "../core/types";
import { numberField, prepareRow, selectField, unit } from "../ui/fields";

/**
 * Leap days of one month. Opened with the icon in the row of the month.
 * Like the rest of the settings, it saves every change immediately, so there is nothing to confirm or cancel; the cross just closes the window.
 */
export class LeapModal extends Modal {
  constructor(
    app: App,
    private readonly month: MonthDef,
    private readonly name: string,
    /** Called after every change. */
    private readonly onChange: () => void,
  ) {
    super(app);
  }

  override onOpen(): void {
    this.setTitle(`Leap days in ${this.name}`);
    this.render();
  }

  override onClose(): void {
    this.contentEl.empty();
  }

  /** Redraws the window. Called only when a row is added or removed, not while typing. */
  private render(): void {
    const { contentEl, month } = this;
    contentEl.empty();

    new Setting(contentEl)
      .setName("Has leap days")
      .setDesc("Adds extra days to this month in some years.")
      .addToggle((toggle) =>
        toggle.setValue(month.leap !== undefined).onChange((value) => {
          if (value) month.leap = { extraDays: 1, conditions: [{ every: 4, offset: 0 }] };
          else delete month.leap;
          this.onChange();
          this.render();
        }),
      );

    if (month.leap !== undefined) this.renderRule(month.leap);
  }

  private renderRule(leap: LeapRule): void {
    const { contentEl } = this;

    const extraDays = new Setting(contentEl).setName("Extra days").setDesc("How many days a leap year adds.");
    numberField(extraDays, { label: "Extra days", min: 1 }, leap.extraDays, (n) => {
      leap.extraDays = n;
      this.onChange();
    });

    new Setting(contentEl)
      .setName("Rules")
      .setDesc(
        "A rule applies when the year plus the offset can be divided by the interval. If several rules apply, the last one decides. In the real world: every 4 years is a leap year, every 100 is not, every 400 is.",
      )
      .setHeading()
      .addExtraButton((button) =>
        button
          .setIcon("plus")
          .setTooltip("Add rule")
          .onClick(() => {
            leap.conditions.push({ every: 4, offset: 0 });
            this.onChange();
            this.render();
          }),
      );

    leap.conditions.forEach((condition, index) => {
      const row = new Setting(contentEl);
      prepareRow(row);
      unit(row, "Every");
      numberField(row, { label: "Interval in years", min: 1 }, condition.every, (n) => {
        condition.every = n;
        this.onChange();
      });
      unit(row, "years, offset");
      numberField(row, { label: "Offset in years" }, condition.offset, (n) => {
        condition.offset = n;
        this.onChange();
      });
      selectField(
        row,
        { label: "Result", wide: true },
        ["is a leap year", "is not a leap year"],
        condition.exclude === true ? 1 : 0,
        (choice) => {
          if (choice === 1) condition.exclude = true;
          else delete condition.exclude;
          this.onChange();
        },
      );
      // The rule would make no sense without a condition, so the last one cannot be deleted. Leap days are turned off with the toggle at the top.
      if (leap.conditions.length > 1) {
        row.addExtraButton((button) =>
          button
            .setIcon("trash-2")
            .setTooltip("Delete rule")
            .onClick(() => {
              leap.conditions.splice(index, 1);
              this.onChange();
              this.render();
            }),
        );
      }
    });
  }
}
