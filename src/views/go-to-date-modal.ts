import { type App, Modal, Setting } from "obsidian";
import { isValidDate } from "../core/calendar";
import type { CalDate, CalendarDef } from "../core/types";
import { dateFields } from "../ui/date-fields";

/** Okno pro skok na datum. Hodí se hlavně pro vzdálené roky, kam by se šipkami klikalo dlouho. */
export class GoToDateModal extends Modal {
	constructor(
		app: App,
		private readonly calendar: CalendarDef,
		private date: CalDate,
		private readonly onSubmit: (date: CalDate) => void,
	) {
		super(app);
	}

	override onOpen(): void {
		this.setTitle("Go to date");
		const row = new Setting(this.contentEl).setName("Date");
		const message = this.contentEl.createDiv({ cls: "custom-calendars-error" });
		const submit = (): void => {
			if (!isValidDate(this.calendar, this.date)) {
				message.setText("This date does not exist in the calendar.");
				return;
			}
			this.close();
			this.onSubmit(this.date);
		};
		dateFields(row, this.calendar, this.date, (date) => {
			this.date = date;
			message.empty();
		});
		new Setting(this.contentEl).addButton((button) => button.setButtonText("Go").setCta().onClick(submit));
		this.scope.register([], "Enter", (event) => {
			event.preventDefault();
			submit();
		});
	}

	override onClose(): void {
		this.contentEl.empty();
	}
}
