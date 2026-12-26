import { type App, Modal, Setting } from "obsidian";
import type { CalDate, CalendarDef } from "../core/types";
import { dateFields } from "./date-fields";
import { FORM_CLASS, invalidField } from "./fields";

/** A window that asks for a date, for example to jump to a distant year, which would take long to reach with the arrows. */
export class DateModal extends Modal {
  constructor(
    app: App,
    private readonly calendar: CalendarDef,
    private date: CalDate,
    private readonly onSubmit: (date: CalDate) => void,
    private readonly texts = { title: "Go to date", button: "Go" },
  ) {
    super(app);
  }

  override onOpen(): void {
    this.setTitle(this.texts.title);
    this.modalEl.addClass(FORM_CLASS);
    const row = new Setting(this.contentEl).setName("Date");
    const submit = (): void => {
      const invalid = invalidField(this.contentEl);
      if (invalid !== null) {
        invalid.focus(); // the reason is right below it
        return;
      }
      this.close();
      this.onSubmit(this.date);
    };
    dateFields(row, this.calendar, this.date, (date) => {
      this.date = date;
    });
    new Setting(this.contentEl).addButton((button) => button.setButtonText(this.texts.button).setCta().onClick(submit));
    this.scope.register([], "Enter", (event) => {
      event.preventDefault();
      submit();
    });
  }

  override onClose(): void {
    this.contentEl.empty();
  }
}
