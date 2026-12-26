import { type App, Modal, Setting } from "obsidian";
import { monthLength, monthName, nextYears, ruleProblems } from "../core/calendar";
import type { CalendarDef, MonthDef, YearRule } from "../core/types";
import { formatYear } from "../core/years";
import { numberField, prepareRow, selectField, unit } from "../ui/fields";

/** How many years are shown as an example under a rule. */
const EXAMPLES = 4;

/** What a list of rules decides. */
interface RuleTexts {
  desc: string;
  /** What the interval counts: "years". */
  counts: string;
  applies: string;
  doesNotApply: string;
}

/**
 * In which years a month exists, and in which of them it has leap days. Opened with the icon in the row of the month.
 * Like the rest of the settings, it saves every change immediately, so there is nothing to confirm or cancel; the cross just closes the window.
 */
export class MonthYearsModal extends Modal {
  private readonly month: MonthDef;
  /** Update the example years under the rules. */
  private examples: (() => void)[] = [];

  constructor(
    app: App,
    private readonly calendar: CalendarDef,
    /** Position of the month, from 0. */
    private readonly index: number,
    private readonly onChange: () => void,
  ) {
    super(app);
    this.month = calendar.months[index] ?? { name: "", length: 1 };
  }

  override onOpen(): void {
    this.setTitle(`Years and leap days of ${monthName(this.calendar, this.index + 1)}`);
    this.render();
  }

  override onClose(): void {
    this.contentEl.empty();
  }

  private changed(): void {
    this.onChange();
    for (const update of this.examples) update();
  }

  /** Redraws the window. Called only when a row is added or removed, not while typing. */
  private render(): void {
    this.contentEl.empty();
    this.examples = [];
    this.renderAppears();
    this.renderLeap();
  }

  private renderAppears(): void {
    const { month } = this;
    new Setting(this.contentEl)
      .setName("Is a leap month")
      .setDesc("The whole month exists only in some years.")
      .addToggle((toggle) =>
        toggle.setValue(month.appears !== undefined).onChange((value) => {
          if (value) month.appears = { conditions: [{ every: 4, offset: 0 }] };
          else delete month.appears;
          this.changed();
          this.render();
        }),
      );
    if (month.appears === undefined) return;
    this.renderRule(
      month.appears,
      {
        desc: "A rule applies when the year plus the offset can be divided by the interval. If several rules apply, the last one decides.",
        counts: "years",
        applies: "the month exists",
        doesNotApply: "it does not exist",
      },
      (year) => this.lengthIn(year) > 0,
    );
  }

  private renderLeap(): void {
    const { contentEl, month } = this;
    new Setting(contentEl)
      .setName("Has leap days")
      .setDesc("Adds extra days to this month in some years.")
      .addToggle((toggle) =>
        toggle.setValue(month.leap !== undefined).onChange((value) => {
          if (value) month.leap = { extraDays: 1, conditions: [{ every: month.appears === undefined ? 4 : 2, offset: 0 }] };
          else delete month.leap;
          this.changed();
          this.render();
        }),
      );
    const { leap } = month;
    if (leap === undefined) return;

    const extraDays = new Setting(contentEl).setName("Extra days").setDesc("How many days it gets in such a year.");
    numberField(extraDays, { label: "Extra days", min: 1 }, leap.extraDays, (n) => {
      leap.extraDays = n;
      this.changed();
    });
    const isEveryYear = month.appears === undefined;
    this.renderRule(
      leap,
      {
        desc: isEveryYear
          ? "A rule applies when the year plus the offset can be divided by the interval. If several rules apply, the last one decides. In the real world: every 4 years is a leap year, every 100 is not, every 400 is."
          : "Only years in which the month exists are counted, so an interval of 2 means every other time. If several rules apply, the last one decides.",
        counts: isEveryYear ? "years" : "times",
        applies: isEveryYear ? "is a leap year" : "it has leap days",
        doesNotApply: isEveryYear ? "is not a leap year" : "it has none",
      },
      (year) => this.lengthIn(year) > month.length,
    );
  }

  private lengthIn(year: number): number {
    return monthLength(this.calendar, year, this.index + 1);
  }

  /** The list of rules and the nearest years that match them. */
  private renderRule(rule: YearRule, texts: RuleTexts, test: (year: number) => boolean): void {
    const { contentEl } = this;
    new Setting(contentEl)
      .setName("Rules")
      .setDesc(texts.desc)
      .setHeading()
      .addExtraButton((button) =>
        button
          .setIcon("plus")
          .setTooltip("Add rule")
          .onClick(() => {
            rule.conditions.push({ every: 4, offset: 0 });
            this.changed();
            this.render();
          }),
      );

    rule.conditions.forEach((condition, index) => {
      const row = new Setting(contentEl);
      prepareRow(row);
      unit(row, "Every");
      numberField(row, { label: `Interval in ${texts.counts}`, min: 1 }, condition.every, (n) => {
        condition.every = n;
        this.changed();
      });
      unit(row, `${texts.counts}, offset`);
      numberField(row, { label: `Offset in ${texts.counts}` }, condition.offset, (n) => {
        condition.offset = n;
        this.changed();
      });
      selectField(row, { label: "Result", wide: true }, [texts.applies, texts.doesNotApply], condition.exclude === true ? 1 : 0, (choice) => {
        if (choice === 1) condition.exclude = true;
        else delete condition.exclude;
        this.changed();
      });
      // The rule would make no sense without a condition, so the last one cannot be deleted. It is turned off as a whole, above.
      if (rule.conditions.length > 1) {
        row.addExtraButton((button) =>
          button
            .setIcon("trash-2")
            .setTooltip("Delete rule")
            .onClick(() => {
              rule.conditions.splice(index, 1);
              this.changed();
              this.render();
            }),
        );
      }
    });

    const years = new Setting(contentEl).setName("Nearest years");
    const update = (): void => {
      years.setDesc(this.describeYears(test));
    };
    this.examples.push(update);
    update();
  }

  private describeYears(test: (year: number) => boolean): string {
    const { appears, leap } = this.month;
    // The years cannot be computed with a rule that is too complex.
    const problems = [appears, leap].flatMap((rule) => (rule === undefined ? [] : ruleProblems(rule, "The rule")));
    if (problems[0] !== undefined) return problems[0];
    const years = nextYears(this.calendar.current.year, EXAMPLES, test).map((year) => formatYear(this.calendar, year));
    return years.length === 0 ? "None, the rules exclude all of them." : `${years.join(", ")}${years.length < EXAMPLES ? "" : "\u2026"}`;
  }
}
