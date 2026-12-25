import { ColorComponent, DropdownComponent, type Setting, TextComponent } from "obsidian";

// Políčka pro řádky, které mají víc hodnot najednou (měsíc = název + počet dní, období = barva + název + začátek...).
// Obsidian umí sám vykreslit řádek s jednou hodnotou; pro víc hodnot si řádek skládáme tady.
//
// Každé políčko při změně zavolá `apply` s novou hodnotou. Nic se nepřekresluje, takže při psaní neutíká kurzor.

export interface FieldOptions {
	/**
	 * Co políčko znamená. Popisek je vždycky součástí stránky, aby ho přečetla čtečka obrazovky, ale vidět je jen tam,
	 * kde ho zapne CSS: v tabulkách nad prvním řádkem jako záhlaví sloupců a v úzkém okně u každého řádku.
	 * Tooltip záměrně nemá. Obsidian ho dělá z atributu aria-label a ten patří jen tlačítkům s ikonou.
	 */
	label: string;
	/** Nápověda v prázdném políčku. */
	placeholder?: string;
	/** Široké políčko si vezme volné místo v řádku (typicky název). */
	wide?: boolean;
}

export interface NumberFieldOptions extends FieldOptions {
	/** Výchozí je true: jen celá čísla. */
	integer?: boolean;
	min?: number;
}

/** Připraví řádek: skryje levý sloupec s názvem, aby políčka měla celou šířku. */
export function prepareRow(setting: Setting): void {
	setting.settingEl.addClass("custom-calendars-row");
}

/** Obal jednoho políčka. Je to <label>, takže kliknutí na popisek vybere políčko. */
function createFieldEl(setting: Setting, options: FieldOptions): HTMLElement {
	const el = setting.controlEl.createEl("label", { cls: "custom-calendars-field" });
	if (options.wide === true) el.addClass("mod-wide");
	el.createSpan({ cls: "custom-calendars-caption", text: options.label });
	return el;
}

export function textField(
	setting: Setting,
	options: FieldOptions,
	value: string,
	apply: (value: string) => void,
): HTMLInputElement {
	const text = new TextComponent(createFieldEl(setting, options)).setValue(value).onChange(apply);
	if (options.placeholder !== undefined) text.setPlaceholder(options.placeholder);
	return text.inputEl;
}

/** Číslo, které musí být vyplněné. Neplatný zápis se nepoužije a políčko zčervená. */
export function numberField(
	setting: Setting,
	options: NumberFieldOptions,
	value: number,
	apply: (value: number) => void,
): HTMLInputElement {
	return createNumberInput(setting, options, value, true, (n) => {
		if (n !== undefined) apply(n);
	});
}

/** Číslo, které může zůstat prázdné (undefined = "bez hodnoty"). */
export function optionalNumberField(
	setting: Setting,
	options: NumberFieldOptions,
	value: number | undefined,
	apply: (value: number | undefined) => void,
): HTMLInputElement {
	return createNumberInput(setting, options, value, false, apply);
}

function createNumberInput(
	setting: Setting,
	options: NumberFieldOptions,
	value: number | undefined,
	required: boolean,
	apply: (value: number | undefined) => void,
): HTMLInputElement {
	const integer = options.integer !== false;
	const text = new TextComponent(createFieldEl(setting, options));
	const input = text.inputEl;
	input.type = "number";
	input.step = integer ? "1" : "any";
	if (options.min !== undefined) input.min = String(options.min);
	input.addClass("custom-calendars-number");
	if (options.placeholder !== undefined) text.setPlaceholder(options.placeholder);
	// Po skoku do políčka se vybere celé číslo, takže se rovnou přepíše a nepíše se za něj ("30" -> "3028").
	input.addEventListener("focus", () => input.select());

	text.setValue(value === undefined ? "" : String(value)).onChange((raw) => {
		// Když je v číselném políčku nesmysl (třeba "1e"), prohlížeč vrací prázdný text a nastaví badInput.
		const empty = raw.trim() === "" && !input.validity.badInput;
		const n = Number(raw);
		const valid = empty
			? !required
			: !input.validity.badInput &&
				Number.isFinite(n) &&
				(!integer || Number.isInteger(n)) &&
				(options.min === undefined || n >= options.min);
		input.toggleClass("custom-calendars-invalid", !valid);
		if (valid) apply(empty ? undefined : n);
	});
	return input;
}

export function colorField(setting: Setting, options: FieldOptions, value: string, apply: (value: string) => void): void {
	new ColorComponent(createFieldEl(setting, options)).setValue(value).onChange(apply);
}

/** Výběr ze seznamu. Pracuje s pořadím položky od 0. */
export function selectField(
	setting: Setting,
	options: FieldOptions,
	labels: string[],
	selected: number,
	apply: (index: number) => void,
): void {
	const dropdown = new DropdownComponent(createFieldEl(setting, options));
	labels.forEach((label, i) => dropdown.addOption(String(i), displayName(label)));
	dropdown.setValue(String(selected)).onChange((value) => apply(Number(value)));
}

/** Krátký text mezi políčky, například jednotka ("days"). */
export function unit(setting: Setting, text: string): HTMLElement {
	return setting.controlEl.createSpan({ cls: "custom-calendars-unit", text });
}

export function displayName(name: string): string {
	return name.trim() === "" ? "(unnamed)" : name;
}
