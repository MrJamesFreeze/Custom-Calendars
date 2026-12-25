import type { Setting } from "obsidian";
import type { CalDate, CalendarDef } from "../core/types";
import { monthName } from "../core/calendar";
import { eraName } from "../core/names";
import { displayYear, eraIndexAt, yearFromDisplay } from "../core/years";
import { numberField, selectField, setFieldError } from "./fields";

/**
 * Fields for a date in the given calendar: day, month, year and, if needed, era.
 * The year is entered the way people write it ("44" and "Before Christ"), not the way the core keeps it (-43).
 * `apply` receives the whole new date every time. A day that does not exist (February 30) is not checked here, that is up to the caller.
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

  const applyYear = (): void => {
    const year = yearFromDisplay(cal, era, yearNumber);
    setFieldError(yearInput, year === undefined ? "This year does not exist" : undefined); // for example year 0 AD
    if (year === undefined) return;
    date.year = year;
    apply({ ...date });
  };
  const yearInput = numberField(setting, { label: "Year" }, yearNumber, (n) => {
    yearNumber = n;
    applyYear();
  });
  if (cal.eras.length > 1) {
    selectField(setting, { label: "Era" }, cal.eras.map((_, i) => eraName(cal, i)), era, (index) => {
      era = index;
      applyYear();
    });
  }
}
