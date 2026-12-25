import type { Setting } from "obsidian";
import type { CalDate, CalendarDef } from "../core/types";
import { monthName } from "../core/calendar";
import { displayYear, eraIndexAt, yearFromDisplay } from "../core/years";
import { numberField, selectField } from "./fields";

/**
 * Políčka pro datum v daném kalendáři: den, měsíc, rok a případně éra.
 * Rok se zadává tak, jak se píše ("44" a "Before Christ"), ne jak ho interně drží jádro (-43).
 * `apply` dostane pokaždé celé nové datum. Neexistující den (30. února) se tu nehlídá, to je na volajícím.
 */
export function dateFields(setting: Setting, cal: CalendarDef, value: CalDate, apply: (date: CalDate) => void): void {
	const date = { ...value };
	let era = eraIndexAt(cal, date.year);
	let yearNumber = displayYear(cal, date.year).number;

	numberField(setting, { label: "Day", min: 1 }, date.day, (n) => {
		date.day = n;
		apply({ ...date });
	});
	selectField(setting, { label: "Month" }, cal.months.map((_, i) => monthName(cal, i + 1)), date.month - 1, (index) => {
		date.month = index + 1;
		apply({ ...date });
	});

	const applyYear = (): boolean => {
		const year = yearFromDisplay(cal, era, yearNumber);
		if (year === undefined) return false; // například rok 0 AD
		date.year = year;
		apply({ ...date });
		return true;
	};
	const yearInput = numberField(setting, { label: "Year" }, yearNumber, (n) => {
		yearNumber = n;
		yearInput.toggleClass("custom-calendars-invalid", !applyYear());
	});
	if (cal.eras.length > 1) {
		selectField(setting, { label: "Era" }, cal.eras.map((e) => e.name), era, (index) => {
			era = index;
			yearInput.toggleClass("custom-calendars-invalid", !applyYear());
		});
	}
}
