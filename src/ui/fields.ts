import { ColorComponent, DropdownComponent, type Setting, TextComponent } from "obsidian";

// Fields for rows that hold several values at once (month = name + number of days, season = color + name + start...).
// Obsidian can draw a row with one value by itself; rows with more values are put together here.
//
// Every field calls `apply` with the new value when it changes. Nothing is redrawn, so the cursor stays in place while typing.

export interface FieldOptions {
  /**
   * What the field means. The label is always part of the page so that screen readers can read it, but it is visible only
   * where CSS turns it on: above the first row of a table as a column header, and in every row in a narrow window.
   * It has no tooltip on purpose. Obsidian makes tooltips from the aria-label attribute, which belongs only to icon buttons.
   */
  label: string;
  /** Placeholder of the empty field. */
  placeholder?: string;
  /** A wide field takes the free space in the row (typically a name). */
  wide?: boolean;
}

export interface NumberFieldOptions extends FieldOptions {
  /** The default is true: whole numbers only. */
  integer?: boolean;
  min?: number;
  max?: number;
}

/** Prepares the row: hides the left column with the name so that the fields get the full width. */
export function prepareRow(setting: Setting): void {
  setting.settingEl.addClass("custom-calendars-row");
}

/** Wrapper of one field. It is a <label>, so clicking the label selects the field. */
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

/** A number that must be filled in. Invalid input is not used and the field turns red. */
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

/** A number that may stay empty (undefined = "no value"). */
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
  if (options.max !== undefined) input.max = String(options.max);
  input.addClass("custom-calendars-number");
  if (options.placeholder !== undefined) text.setPlaceholder(options.placeholder);
  // Moving to the field selects the whole number, so typing replaces it instead of adding to it ("30" -> "3028").
  input.addEventListener("focus", () => input.select());

  text.setValue(value === undefined ? "" : String(value)).onChange((raw) => {
    // When a number field contains nonsense (such as "1e"), the browser returns an empty text and sets badInput.
    const empty = raw.trim() === "" && !input.validity.badInput;
    const n = Number(raw);
    const valid = empty
      ? !required
      : !input.validity.badInput &&
        Number.isFinite(n) &&
        (!integer || Number.isInteger(n)) &&
        (options.min === undefined || n >= options.min) &&
        (options.max === undefined || n <= options.max);
    input.toggleClass("custom-calendars-invalid", !valid);
    if (valid) apply(empty ? undefined : n);
  });
  return input;
}

export function colorField(setting: Setting, options: FieldOptions, value: string, apply: (value: string) => void): void {
  new ColorComponent(createFieldEl(setting, options)).setValue(value).onChange(apply);
}

/** Selection from a list. Works with the position of the item, from 0. */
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

/** A text in a table that cannot be edited there, with the same header as the fields have. */
export function textCell(setting: Setting, options: FieldOptions, text: string): void {
  const el = setting.controlEl.createDiv({ cls: "custom-calendars-field" });
  if (options.wide === true) el.addClass("mod-wide");
  el.createSpan({ cls: "custom-calendars-caption", text: options.label });
  el.createSpan({ cls: "custom-calendars-cell", text });
}

/** Short text between fields, for example a unit ("days"). */
export function unit(setting: Setting, text: string): HTMLElement {
  return setting.controlEl.createSpan({ cls: "custom-calendars-unit", text });
}

export function displayName(name: string): string {
  return name.trim() === "" ? "(unnamed)" : name;
}
