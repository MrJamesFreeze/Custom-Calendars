import type { Setting } from "obsidian";
import type { CalDate, CalendarDef } from "../core/types";
import { dateProblem, monthName } from "../core/calendar";
import { eraName } from "../core/names";
import { displayYear, eraIndexAt, yearFromDisplay } from "../core/years";
import { numberField, selectField, setFieldError } from "./fields";

/**
 * Fields for a date in the given calendar: day, month, year and, if needed, era.
 * The year is entered the way people write it ("44" and "Before Christ"), not the way the core keeps it (-43).
 * `apply` receives the whole new date every time, even one that does not exist (February 30). The wrong field is then red
 * with the reason below it. Returns the field with the day, for problems of the date as a whole.
 */
export function dateFields(setting: Setting, cal: CalendarDef, value: CalDate, apply: (date: CalDate) => void): HTMLInputElement {
  const date = { ...value };
  let era = eraIndexAt(cal, date.year);
  let yearNumber = displayYear(cal, date.year).number;

  const changed = (): void => {
    apply({ ...date });
    check();
  };
  const check = (): void => {
    const problem = dateProblem(cal, date);
    setFieldError(monthSelect, problem?.field === "month" ? problem.message : undefined);
    // Something that is not a number keeps its own error. The date then still has the last valid day.
    if (Number(dayInput.value) === date.day) setFieldError(dayInput, problem?.field === "day" ? problem.message : undefined);
  };

  const dayInput = numberField(setting, { label: "Day", min: 1 }, date.day, (n) => {
    date.day = n;
    changed();
  });
  const monthSelect = selectField(setting, { label: "Month" }, cal.months.map((_, i) => monthName(cal, i + 1)), date.month - 1, (index) => {
    date.month = index + 1;
    changed();
  });

  const applyYear = (): void => {
    const year = yearFromDisplay(cal, era, yearNumber);
    setFieldError(yearInput, year === undefined ? (yearNumber === 0 ? "There is no year 0 in this era" : "This year does not exist") : undefined);
    if (year === undefined) return;
    date.year = year;
    changed();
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
  check();
  return dayInput;
}
