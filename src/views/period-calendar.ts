import type { Component, HoverParent } from "obsidian";
import { addDays, compareDates, isOutsideWeek, isValidDate, monthLength, monthName } from "../core/calendar";
import { formatDaysOfYear } from "../core/event-format";
import { buildMonth, buildWeek, sameWeekday, shiftMonth, shiftWeek, weekRange } from "../core/month";
import type { CalDate, CalendarDef } from "../core/types";
import { formatYear } from "../core/years";
import type { CalendarEvent } from "../events/collect-events";
import type CustomCalendarsPlugin from "../main";
import type { CalendarEntry } from "../settings/data";
import { fitDays } from "../ui/fit-days";
import { fitText } from "../ui/fit-text";
import { CalendarGrid, type DayActions } from "./calendar-grid";
import { GoToDateModal } from "./go-to-date-modal";
import { iconButton, menuButton, scrollParent } from "./shared";

const PERIODS = { week: "Week", month: "Month", year: "Year" };
export type Period = keyof typeof PERIODS;
export const isPeriod = (value: unknown): value is Period => typeof value === "string" && value in PERIODS;

/** What a year looks like: small months next to each other, or full ones below each other. */
const YEAR_LAYOUTS = { overview: "Overview", months: "Full months" };
export type YearLayout = keyof typeof YEAR_LAYOUTS;
export const isYearLayout = (value: unknown): value is YearLayout => typeof value === "string" && value in YEAR_LAYOUTS;

/** What to draw. The calendar in Bases and the calendar view differ only in this. */
export interface PeriodContent {
  entry: CalendarEntry;
  events: readonly CalendarEvent[];
  period: Period;
  /** Remembers the period that the user has chosen. */
  setPeriod: (period: Period) => void;
  yearLayout: YearLayout;
  setYearLayout: (layout: YearLayout) => void;
  actions: DayActions;
  eventsPerDay: number;
  showNames: boolean;
  showSeasons: boolean;
  /** Adds something to the line above the date, next to the choice of the period. */
  drawTop?: (parent: HTMLElement) => void;
  redraw: () => void;
}

/**
 * A calendar that shows a week, a month or a year: the date, the buttons and the days. Shared by the calendar in Bases
 * and the calendar view. It remembers only where the user has turned to, the rest comes in with every drawing.
 */
export class PeriodCalendar {
  /** A day in the visible week, month or year. Until the user turns elsewhere, it is the selected day. */
  private turnedTo: CalDate | undefined;
  private calendarId: string | undefined;
  /** In a year of full months, the next drawing should scroll to the selected day, unless it is already visible. */
  private mustReveal = true;

  constructor(
    private readonly plugin: CustomCalendarsPlugin,
    private readonly hoverParent: HoverParent,
    /** The element that the calendar is drawn in, again and again. */
    private readonly containerEl: HTMLElement,
  ) {}

  /** Returns to the selected day. */
  followSelected(): void {
    this.turnedTo = undefined;
    this.mustReveal = true;
  }

  /** To be called after every drawing, once the view is scrolled where it was before. */
  settle(): void {
    if (!this.mustReveal) return;
    const day = this.containerEl.querySelector<HTMLElement>(".mod-year-months .custom-calendars-day.is-selected");
    const names = this.containerEl.querySelector(".mod-year-months > .mod-head");
    const scroller = scrollParent(this.containerEl);
    if (day === null || names === null || scroller === null) return;
    this.mustReveal = false;
    const { top, bottom } = day.getBoundingClientRect();
    // Days scrolled above the names of weekdays are hidden below them.
    if (bottom > scroller.getBoundingClientRect().bottom || top < names.getBoundingClientRect().bottom) day.scrollIntoView({ block: "center" });
  }

  /** `rendered` is the lifetime of this drawing. */
  draw(root: HTMLElement, rendered: Component, content: PeriodContent): void {
    const { entry, actions } = content;
    if (entry.id !== this.calendarId) this.turnedTo = undefined;
    this.calendarId = entry.id;
    // After the calendar is edited in the settings, the day may no longer exist.
    if (this.turnedTo !== undefined && !isValidDate(entry.calendar, this.turnedTo)) this.turnedTo = undefined;
    const shown = this.turnedTo ?? actions.selected;

    const isFullYear = content.period === "year" && content.yearLayout === "months";
    // What is above the days stays visible while scrolling.
    const pinned = root.createDiv({ cls: "custom-calendars-pinned" });
    this.drawTop(pinned, content);
    this.drawHeader(pinned, rendered, content, shown);
    const grid = this.drawPeriod(root, content, shown);
    this.pin(root, rendered, pinned, isFullYear);
    if (content.period !== "year" || isFullYear) fitDays(rendered, grid);
    grid.addEventListener("keydown", (event) => this.onKeyDown(event, content, shown));
  }

  // ---------- Drawing ----------

  /** Tells styles.css how tall the pinned part is, because the names of weekdays stay right below it. */
  private pin(root: HTMLElement, rendered: Component, pinned: HTMLElement, isNeededNow: boolean): void {
    const measure = (): void => root.setCssProps({ "--custom-calendars-pinned": `${pinned.getBoundingClientRect().height}px` });
    // The observer measures it before the window is painted. Only `settle` needs it sooner, and measuring takes time.
    if (isNeededNow) measure();
    const observer = new ResizeObserver(measure);
    observer.observe(pinned);
    rendered.register(() => observer.disconnect());
  }

  /** The line above the date: what is shown, and how much of it. */
  private drawTop(root: HTMLElement, content: PeriodContent): void {
    const top = root.createDiv({ cls: "custom-calendars-top" });
    content.drawTop?.(top);
    const periods = top.createDiv({ cls: "custom-calendars-periods", attr: { role: "group" } });
    for (const [period, name] of Object.entries(PERIODS)) {
      const el = periods.createEl("button", { cls: "clickable-icon", text: name });
      el.toggleClass("is-active", period === content.period);
      el.setAttr("aria-pressed", String(period === content.period));
      el.addEventListener("click", () => {
        if (isPeriod(period)) this.show(content, period);
      });
    }
  }

  private drawHeader(root: HTMLElement, rendered: Component, content: PeriodContent, shown: CalDate): void {
    const { entry, period, actions } = content;
    const cal = entry.calendar;
    const header = root.createDiv({ cls: "custom-calendars-header" });
    const title = header.createEl("button", { cls: "custom-calendars-title clickable-icon", attr: { "aria-label": "Go to date" } });
    const text = title.createSpan();
    drawTitle(text, cal, period, shown);
    title.addEventListener("click", () => new GoToDateModal(this.plugin.app, cal, shown, actions.select).open());
    fitText(rendered, text)();

    if (period === "year") {
      const layouts = Object.entries(YEAR_LAYOUTS).map(([layout, name]) => ({
        title: name,
        isChosen: layout === content.yearLayout,
        choose: () => {
          if (!isYearLayout(layout)) return;
          content.setYearLayout(layout);
          this.mustReveal = true;
          content.redraw();
        },
      }));
      menuButton(header, layouts);
    }
    iconButton(header, "chevron-left", `Previous ${period}`, () => this.turn(content, shown, -1));
    iconButton(header, "calendar-check", "Go to current date", () => actions.select(cal.current));
    iconButton(header, "chevron-right", `Next ${period}`, () => this.turn(content, shown, 1));
    iconButton(header, "plus", "Add event", () => actions.addEvent(actions.selected));
  }

  private drawPeriod(root: HTMLElement, content: PeriodContent, shown: CalDate): HTMLElement {
    const { entry, events, period, actions, eventsPerDay, showNames, showSeasons } = content;
    const cal = entry.calendar;
    const isFullYear = period === "year" && content.yearLayout === "months";
    const drawing = new CalendarGrid(this.plugin, this.hoverParent, entry, actions);
    // Full months look the same as a single one.
    const grid = drawing.createGrid(root, isFullYear ? "mod-month mod-year-months" : `mod-${period}`);
    if (!showSeasons) grid.removeClass("mod-seasons");

    if (period === "year") {
      if (isFullYear) {
        grid.toggleClass("mod-names", showNames);
        drawing.drawWeekdays(grid, true);
      }
      cal.months.forEach((_, i) => {
        const month = i + 1;
        if (monthLength(cal, shown.year, month) === 0) return;
        const el = grid.createDiv({ cls: "custom-calendars-year-month" });
        const title = el.createEl("button", { cls: "clickable-icon", text: monthName(cal, month) });
        title.addEventListener("click", () => {
          this.turnedTo = { year: shown.year, month, day: 1 };
          this.show(content, "month");
        });
        for (const week of buildMonth(cal, events, shown.year, month)) {
          if (isFullYear) drawing.drawWeek(el, week, eventsPerDay);
          else drawing.drawSmallWeek(el, week);
        }
      });
      return grid;
    }

    grid.toggleClass("mod-names", showNames);
    drawing.drawWeekdays(grid, !isOutsideWeek(cal, shown));
    const weeks = period === "week" ? [buildWeek(cal, events, shown)] : buildMonth(cal, events, shown.year, shown.month);
    for (const week of weeks) drawing.drawWeek(grid, week, eventsPerDay, { isOnlyWeek: period === "week" });
    return grid;
  }

  // ---------- Moving around ----------

  private show(content: PeriodContent, period: Period): void {
    content.setPeriod(period);
    this.mustReveal = true;
    content.redraw();
    this.revealSelected();
  }

  private turn(content: PeriodContent, shown: CalDate, delta: 1 | -1): void {
    const { entry, period, actions } = content;
    const cal = entry.calendar;
    let target: CalDate;
    if (period === "week") target = shiftWeek(cal, shown, delta);
    else if (period === "month") target = { ...shiftMonth(cal, shown.year, shown.month, delta), day: 1 };
    else {
      target = { year: shown.year + delta, month: shown.month, day: 1 };
      // The month may not exist in that year.
      if (!isValidDate(cal, target)) target.month = cal.months.findIndex(({ appears }) => appears === undefined) + 1;
    }
    // Back at the selected day, follow it again. Otherwise a switch from a month to a week would show the first week.
    this.turnedTo = isVisible(cal, period, target, actions.selected) ? undefined : target;
    content.redraw();
  }

  /** Arrow keys move the selected day, Page Up and Page Down turn to another week, month or year. */
  private onKeyDown(event: KeyboardEvent, content: PeriodContent, shown: CalDate): void {
    const { entry, actions } = content;
    const cal = entry.calendar;
    const { selected } = actions;
    const target = {
      ArrowLeft: () => addDays(cal, selected, -1),
      ArrowRight: () => addDays(cal, selected, 1),
      ArrowUp: () => sameWeekday(cal, selected, -1),
      ArrowDown: () => sameWeekday(cal, selected, 1),
    }[event.key];
    if (target !== undefined) {
      actions.select(target());
      this.revealSelected();
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      this.turn(content, shown, event.key === "PageUp" ? -1 : 1);
    } else {
      return;
    }
    event.preventDefault();
  }

  /** A year in a narrow window is long, the selected day may be outside it. */
  private revealSelected(): void {
    this.containerEl.querySelector(".custom-calendars-day.is-selected")?.scrollIntoView({ block: "nearest" });
  }
}

/** The year is always highlighted, also when a week begins in one year and ends in another. */
function drawTitle(el: HTMLElement, cal: CalendarDef, period: Period, shown: CalDate): void {
  const year = (date: CalDate): void => {
    el.createSpan({ cls: "custom-calendars-year", text: formatYear(cal, date.year) });
  };
  if (period === "year") {
    year(shown);
  } else if (period === "month") {
    el.appendText(`${monthName(cal, shown.month)} `);
    year(shown);
  } else {
    const { first, last } = weekRange(cal, shown);
    if (first.year !== last.year) {
      el.appendText(`${formatDaysOfYear(cal, first, first)} `);
      year(first);
      el.appendText(` – ${formatDaysOfYear(cal, last, last)} `);
      year(last);
    } else {
      el.appendText(`${formatDaysOfYear(cal, first, last)} `);
      year(first);
    }
  }
}

/** Is `date` in the same week, month or year as `shown`? */
function isVisible(cal: CalendarDef, period: Period, shown: CalDate, date: CalDate): boolean {
  if (period === "year") return date.year === shown.year;
  if (period === "month") return date.year === shown.year && date.month === shown.month;
  const { first, last } = weekRange(cal, shown);
  return compareDates(first, date) <= 0 && compareDates(date, last) <= 0;
}
