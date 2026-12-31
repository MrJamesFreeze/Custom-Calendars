import { type App, Modal, Setting } from "obsidian";
import { FORM_CLASS, invalidField, numberField } from "./fields";

/** Enough for thousands of years, and nobody gets there by a typo. */
const MOST_DAYS = 1_000_000;

/** A window that asks for a number of days. A negative one goes back. */
export class DaysModal extends Modal {
  private days = 1;

  constructor(
    app: App,
    private readonly title: string,
    /** Shown below the field and updated while typing. */
    private readonly describe: (days: number) => string,
    private readonly onSubmit: (days: number) => void,
  ) {
    super(app);
  }

  override onOpen(): void {
    this.setTitle(this.title);
    this.modalEl.addClass(FORM_CLASS);
    const row = new Setting(this.contentEl).setName("Days").setDesc(this.describe(this.days));
    numberField(row, { label: "Days", min: -MOST_DAYS, max: MOST_DAYS }, this.days, (days) => {
      this.days = days;
      row.setDesc(this.describe(days));
    });
    const submit = (): void => {
      const invalid = invalidField(this.contentEl);
      if (invalid !== null) {
        invalid.focus(); // the reason is right below it
        return;
      }
      this.close();
      this.onSubmit(this.days);
    };
    new Setting(this.contentEl).addButton((button) => button.setButtonText("Move").setCta().onClick(submit));
    this.scope.register([], "Enter", (event) => {
      event.preventDefault();
      submit();
    });
  }

  override onClose(): void {
    this.contentEl.empty();
  }
}
