import { type App, Modal, Setting, type TFile } from "obsidian";
import { addDays, compareDates, isValidDate } from "../core/calendar";
import { eventProblems } from "../core/events";
import type { CalDate, EventEntry, RepeatUnit } from "../core/types";
import { type CalendarEntry, type CustomCalendarsSettings, calendarProblems, sameName } from "../settings/data";
import { dateFields } from "../ui/date-fields";
import { numberField, selectField, textField } from "../ui/fields";
import { NoteSuggest } from "../ui/note-suggest";
import { noteNameProblem } from "./note-events";

/** Kam se nová událost zapíše: do vybrané poznámky, nebo do nové s daným názvem. */
export type EventTarget = { file: TFile } | { newNote: string };

export interface EventFormOptions {
	settings: CustomCalendarsSettings;
	calendar: CalendarEntry;
	/** Datum, které je ve formuláři předvyplněné. */
	date: CalDate;
	/** Upravovaná událost. Když chybí, zakládá se nová. */
	entry?: EventEntry;
	/** Když je poznámka daná předem, formulář se na ni neptá. */
	noteName?: string;
	/** Vybraný den v jiném kalendáři, pro případ, že ho uživatel ve formuláři přepne. */
	dateIn: (calendar: CalendarEntry) => CalDate;
	/** Uloží událost. Chybu, kterou vyhodí, formulář ukáže a zůstane otevřený. */
	onSubmit: (entry: EventEntry, target: EventTarget | undefined) => Promise<void> | void;
}

const UNITS: readonly RepeatUnit[] = ["day", "week", "month", "year"];

/**
 * Formulář události. Stejný pro všechny cesty: nová událost z kalendáře, úprava, i property v poznámce.
 *
 * Na rozdíl od nastavení se tu nic neukládá průběžně. Poznámka se změní až tlačítkem dole,
 * zavření křížkem nebo klávesou Esc nechá všechno, jak bylo.
 */
export class EventModal extends Modal {
	private calendar: CalendarEntry;
	private date: CalDate;
	private end: CalDate | undefined;
	private name: string;
	private category: string | undefined;
	private unit: RepeatUnit | undefined;
	private every: number;
	private until: CalDate | undefined;

	private noteName = "";
	private noteFile: TFile | undefined;
	private errorEl!: HTMLElement;
	private saving = false;

	constructor(
		app: App,
		private readonly options: EventFormOptions,
	) {
		super(app);
		const { entry } = options;
		this.calendar = options.calendar;
		this.date = entry?.date ?? options.date;
		this.end = entry?.end;
		this.name = entry?.name ?? "";
		this.category = entry?.category;
		this.unit = entry?.repeat?.unit;
		this.every = entry?.repeat?.every ?? 1;
		this.until = entry?.repeat?.until;
	}

	override onOpen(): void {
		this.setTitle(this.options.entry === undefined ? "Add event" : "Edit event");
		this.modalEl.addClass("custom-calendars-event-modal");
		this.scope.register([], "Enter", (event) => {
			// V políčku Enter uloží, na tlačítku nebo výběru dělá to, co obvykle.
			if ((event.target as HTMLElement).tagName !== "INPUT") return;
			event.preventDefault();
			void this.submit();
		});
		this.render();
	}

	override onClose(): void {
		this.contentEl.empty();
	}

	private render(): void {
		const { contentEl, options } = this;
		const cal = this.calendar.calendar;
		contentEl.empty();

		if (options.noteName === undefined) this.renderNote();

		textField(
			new Setting(contentEl).setName("Name").setDesc("Optional. Shown in the calendar instead of the note name."),
			{ label: "Name" },
			this.name,
			(value) => {
				this.name = value;
			},
		);

		// Kalendáře s chybou v definici se nenabízejí, nešlo by v nich zadat datum.
		const calendars = options.settings.calendars.filter(
			(c) => c === this.calendar || calendarProblems(options.settings, c).length === 0,
		);
		if (calendars.length > 1) {
			selectField(
				new Setting(contentEl).setName("Calendar"),
				{ label: "Calendar" },
				calendars.map((c) => c.calendar.name),
				calendars.indexOf(this.calendar),
				(index) => {
					const chosen = calendars[index];
					if (chosen !== undefined) this.changeCalendar(chosen);
				},
			);
		}

		dateFields(new Setting(contentEl).setName("Date"), cal, this.date, (date) => {
			this.date = date;
			this.clearError();
		});
		this.renderOptionalDate(
			"Lasts more than one day",
			"Last day",
			this.end,
			() => (isValidDate(cal, this.date) ? addDays(cal, this.date, 1) : this.date),
			(end) => {
				this.end = end;
			},
		);

		if (cal.categories.length > 0) {
			// Na kategorii bez názvu by se událost neměla jak odkázat.
			const names = cal.categories.map((c) => c.name).filter((name) => name.trim() !== "");
			const current = names.findIndex((n) => sameName(n, this.category ?? ""));
			selectField(new Setting(contentEl).setName("Category"), { label: "Category" }, ["None", ...names], current + 1, (index) => {
				this.category = index === 0 ? undefined : names[index - 1];
			});
		}

		this.renderRepeat();

		this.errorEl = contentEl.createDiv({ cls: "custom-calendars-error", attr: { role: "alert" } });
		new Setting(contentEl)
			.addButton((button) => button.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((button) =>
				button
					.setButtonText(options.entry === undefined ? "Add event" : "Save")
					.setCta()
					.onClick(() => void this.submit()),
			);
	}

	private changeCalendar(calendar: CalendarEntry): void {
		this.calendar = calendar;
		// Datum z jednoho kalendáře v druhém nedává smysl, začíná se od vybraného dne v novém.
		this.date = this.options.dateIn(calendar);
		this.end = undefined;
		this.until = undefined;
		this.category = calendar.calendar.categories.find((c) => sameName(c.name, this.category ?? ""))?.name;
		this.render();
	}

	private renderNote(): void {
		const setting = new Setting(this.contentEl).setName("Note");
		const describe = (): void => {
			setting.setDesc(
				this.noteFile === undefined
					? "Type a name for a new note, or pick an existing one."
					: `The event will be added to ${this.noteFile.path}.`,
			);
		};
		describe();
		const input = textField(setting, { label: "Note" }, this.noteName, (value) => {
			this.noteName = value;
			this.noteFile = undefined; // po přepsání už to není vybraná poznámka
			this.clearError();
			describe();
		});
		new NoteSuggest(this.app, input, (file) => {
			this.noteName = file.basename;
			this.noteFile = file;
			describe();
		});
	}

	/** Přepínač a pod ním datum, které je vidět, jen když je zapnutý. */
	private renderOptionalDate(
		toggleName: string,
		dateName: string,
		value: CalDate | undefined,
		initial: () => CalDate,
		apply: (date: CalDate | undefined) => void,
	): Setting[] {
		const toggleRow = new Setting(this.contentEl).setName(toggleName);
		const dateRow = new Setting(this.contentEl).setName(dateName);
		const show = (date: CalDate | undefined): void => {
			dateRow.controlEl.empty();
			dateRow.settingEl.toggle(date !== undefined);
			if (date === undefined) return;
			dateFields(dateRow, this.calendar.calendar, date, (changed) => {
				apply(changed);
				this.clearError();
			});
		};
		toggleRow.addToggle((toggle) =>
			toggle.setValue(value !== undefined).onChange((on) => {
				const date = on ? initial() : undefined;
				apply(date);
				show(date);
				this.clearError();
			}),
		);
		show(value);
		return [toggleRow, dateRow];
	}

	private renderRepeat(): void {
		const setting = new Setting(this.contentEl).setName("Repeats");
		// Řádky, které mají smysl jen u opakované události.
		const details = this.contentEl.createDiv();
		selectField(
			setting,
			{ label: "Repeats" },
			["Never", "By days", "By weeks", "By months", "By years"],
			this.unit === undefined ? 0 : UNITS.indexOf(this.unit) + 1,
			(index) => {
				this.unit = UNITS[index - 1];
				renderDetails();
				this.clearError();
			},
		);
		const renderDetails = (): void => {
			details.empty();
			const { unit } = this;
			if (unit === undefined) return;
			const interval = new Setting(details).setName("Interval");
			const describe = (): void => {
				interval.setDesc(this.every === 1 ? `Every ${unit}.` : `Every ${this.every} ${unit}s.`);
			};
			describe();
			numberField(interval, { label: "Interval", min: 1 }, this.every, (n) => {
				this.every = n;
				describe();
			});
			const rows = this.renderOptionalDate(
				"Stops repeating",
				"Repeats until",
				this.until,
				() => this.date,
				(until) => {
					this.until = until;
				},
			);
			for (const row of rows) details.appendChild(row.settingEl);
		};
		renderDetails();
	}

	// ---------- Uložení ----------

	private showError(message: string): void {
		this.errorEl.setText(message);
		this.errorEl.scrollIntoView({ block: "nearest" });
	}

	private clearError(): void {
		this.errorEl.empty();
	}

	private buildEntry(): EventEntry {
		const entry: EventEntry = { date: this.date, calendar: this.calendar.calendar.name };
		if (this.end !== undefined && compareDates(this.end, this.date) !== 0) entry.end = this.end;
		if (this.name.trim() !== "") entry.name = this.name.trim();
		if (this.category !== undefined) entry.category = this.category;
		if (this.unit !== undefined) {
			entry.repeat = { every: this.every, unit: this.unit };
			if (this.until !== undefined) entry.repeat.until = this.until;
		}
		return entry;
	}

	private async submit(): Promise<void> {
		if (this.saving) return;
		const entry = this.buildEntry();
		const problems = eventProblems(this.calendar.calendar, entry);

		let target: EventTarget | undefined;
		if (this.options.noteName === undefined) {
			if (this.noteFile !== undefined) {
				target = { file: this.noteFile };
			} else {
				// Bez názvu poznámky stačí název události.
				const name = this.noteName.trim() === "" ? this.name : this.noteName;
				const problem = noteNameProblem(name);
				if (problem !== undefined) problems.unshift(problem);
				target = { newNote: name.trim() };
			}
		}
		// Políčko s nesmyslem (rok 0 AD, písmena v čísle) drží poslední platnou hodnotu, ale uložit ji by mátlo.
		if (this.contentEl.querySelector(".custom-calendars-invalid") !== null) problems.unshift("Fix the highlighted field.");
		if (problems.length > 0) {
			this.showError(problems.join(" "));
			return;
		}

		this.saving = true;
		try {
			await this.options.onSubmit(entry, target);
			this.close();
		} catch (error) {
			this.showError(error instanceof Error ? error.message : String(error));
		} finally {
			this.saving = false;
		}
	}
}
