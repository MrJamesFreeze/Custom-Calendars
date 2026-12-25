import { Component, type HoverParent, type HoverPopover, ItemView, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import { addDays, compareDates, isValidDate, monthName } from "../core/calendar";
import { formatDaysOfYear, formatRange } from "../core/event-format";
import { buildMonth, buildWeek, shiftMonth, shiftWeek, weekRange } from "../core/month";
import type { CalDate, CalendarDef } from "../core/types";
import { formatYear } from "../core/years";
import { openAddEvent } from "../events/event-actions";
import type CustomCalendarsPlugin from "../main";
import type { CalendarEntry } from "../settings/data";
import { fitText } from "../ui/fit-text";
import { CalendarGrid } from "./calendar-grid";
import { GoToDateModal } from "./go-to-date-modal";
import { calendarSwitch, iconButton, isUsable, redraw } from "./shared";
import { CALENDAR_VIEW_TYPE, openDayView } from "./view-types";

const PERIODS = { week: "Week", month: "Month", year: "Year" };
type Period = keyof typeof PERIODS;
const isPeriod = (value: unknown): value is Period => typeof value === "string" && value in PERIODS;

/**
 * The calendar in a tab of its own, usually in the sidebar: a week, a month or a year with events from the whole vault.
 *
 * Which day is selected, and in which calendar, is in the shared state (src/state.ts), the same as for the day view.
 * Only what belongs to this window is here: how much time it shows and where the user has turned to.
 */
export class CalendarView extends ItemView implements HoverParent {
  hoverPopover: HoverPopover | null = null;
  override icon = "calendar-days";
  override navigation = false; // a sidebar panel does not belong to the Back/Forward history

  private period: Period = "month";
  /** A day in the visible week, month or year. Until the user turns elsewhere, it is the selected day. */
  private turnedTo: CalDate | undefined;
  private shownCalendarId: string | undefined;
  /** Lifetime of one drawing: whatever is registered on it is cleaned up at the next redraw. */
  private rendered = new Component();

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: CustomCalendarsPlugin,
  ) {
    super(leaf);
  }

  override getViewType(): string {
    return CALENDAR_VIEW_TYPE;
  }

  override getDisplayText(): string {
    return "Calendar view";
  }

  protected override async onOpen(): Promise<void> {
    const { state, eventIndex } = this.plugin;
    this.contentEl.addClass("custom-calendars-calendar-view");
    this.registerEvent(
      state.onSelect(() => {
        this.turnedTo = undefined; // jumps to the selected day
        this.render();
      }),
    );
    this.registerEvent(state.onCalendarsChanged(() => this.render()));
    this.registerEvent(eventIndex.onChange(() => this.render()));
    this.render();
  }

  // ---------- What Obsidian remembers with the layout of the window ----------

  override getState(): Record<string, unknown> {
    return { ...super.getState(), period: this.period };
  }

  override async setState(state: unknown, result: ViewStateResult): Promise<void> {
    const period = typeof state === "object" && state !== null && "period" in state ? state.period : undefined;
    if (isPeriod(period)) this.period = period;
    await super.setState(state, result);
    this.render();
  }

  // ---------- Drawing ----------

  private render(): void {
    redraw(this.contentEl, () => this.draw(), () => this.contentEl.querySelector<HTMLElement>(".custom-calendars-grid"));
  }

  private draw(): void {
    const { contentEl, plugin } = this;
    contentEl.empty();
    this.removeChild(this.rendered);
    this.rendered = this.addChild(new Component());

    const root = contentEl.createDiv({ cls: "custom-calendars-view" });
    const entry = plugin.state.getActiveCalendar(plugin.settings);
    if (!isUsable(root, plugin.settings, entry)) return;

    if (entry.id !== this.shownCalendarId) this.turnedTo = undefined;
    this.shownCalendarId = entry.id;
    // After the calendar is edited in the settings, the day may no longer exist.
    if (this.turnedTo !== undefined && !isValidDate(entry.calendar, this.turnedTo)) this.turnedTo = undefined;
    const shown = this.turnedTo ?? plugin.state.getSelected(entry);

    this.drawTop(root, entry);
    this.drawHeader(root, entry, shown);
    const grid = this.drawPeriod(root, entry, shown);
    grid.addEventListener("keydown", (event) => this.onKeyDown(event, entry, shown));
  }

  /** The line above the date: which calendar, and how much of it. */
  private drawTop(root: HTMLElement, entry: CalendarEntry): void {
    const top = root.createDiv({ cls: "custom-calendars-top" });
    calendarSwitch(top, this.plugin, entry);
    const periods = top.createDiv({ cls: "custom-calendars-periods", attr: { role: "group", "aria-label": "Show" } });
    for (const [period, name] of Object.entries(PERIODS)) {
      const el = periods.createEl("button", { cls: "clickable-icon", text: name });
      el.toggleClass("is-active", period === this.period);
      el.setAttr("aria-pressed", String(period === this.period));
      el.addEventListener("click", () => {
        if (isPeriod(period)) this.show(period);
      });
    }
  }

  private drawHeader(root: HTMLElement, entry: CalendarEntry, shown: CalDate): void {
    const { state } = this.plugin;
    const cal = entry.calendar;
    const header = root.createDiv({ cls: "custom-calendars-header" });
    const title = header.createEl("button", { cls: "custom-calendars-title clickable-icon", attr: { "aria-label": "Go to date" } });
    const text = title.createSpan();
    this.drawTitle(text, cal, shown);
    title.addEventListener("click", () =>
      new GoToDateModal(this.app, cal, shown, (date) => state.select(entry, date)).open(),
    );
    fitText(this.rendered, text)();

    iconButton(header, "chevron-left", `Previous ${this.period}`, () => this.turn(entry, shown, -1));
    iconButton(header, "calendar-check", "Go to current date", () => state.select(entry, cal.current));
    iconButton(header, "chevron-right", `Next ${this.period}`, () => this.turn(entry, shown, 1));
    iconButton(header, "plus", "Add event", () => openAddEvent(this.plugin, { calendar: entry, date: state.getSelected(entry) }));
  }

  private drawTitle(el: HTMLElement, cal: CalendarDef, shown: CalDate): void {
    const year = (prefix = ""): void => {
      el.createSpan({ cls: "custom-calendars-year", text: `${prefix}${formatYear(cal, shown.year)}` });
    };
    if (this.period === "year") {
      year();
    } else if (this.period === "month") {
      el.createSpan({ text: monthName(cal, shown.month) });
      year(" ");
    } else {
      const { first, last } = weekRange(cal, shown);
      if (first.year !== last.year) {
        el.createSpan({ text: formatRange(cal, first, last) });
      } else {
        el.createSpan({ text: formatDaysOfYear(cal, first, last) });
        year(" ");
      }
    }
  }

  private drawPeriod(root: HTMLElement, entry: CalendarEntry, shown: CalDate): HTMLElement {
    const cal = entry.calendar;
    const events = this.plugin.eventIndex.get(entry);
    const { state } = this.plugin;
    const drawing = new CalendarGrid(this.plugin, this, entry, {
      selected: state.getSelected(entry),
      select: (date) => state.select(entry, date),
      openDay: (date) => {
        state.select(entry, date);
        void openDayView(this.app);
      },
      addEvent: (date) => openAddEvent(this.plugin, { calendar: entry, date }),
    });

    if (this.period === "week") {
      const grid = drawing.createGrid(root, "mod-names mod-week");
      drawing.drawWeekdays(grid);
      drawing.drawWeek(grid, buildWeek(cal, events, shown));
      return grid;
    }
    if (this.period === "month") {
      const grid = drawing.createGrid(root, "mod-names");
      drawing.drawWeekdays(grid);
      const { eventsPerDay } = this.plugin.settings.calendarView;
      for (const week of buildMonth(cal, events, shown.year, shown.month)) drawing.drawWeek(grid, week, eventsPerDay);
      return grid;
    }
    const grid = drawing.createGrid(root, "mod-year");
    cal.months.forEach((_, i) => {
      const month = i + 1;
      const el = grid.createDiv({ cls: "custom-calendars-year-month" });
      const title = el.createEl("button", { cls: "clickable-icon", text: monthName(cal, month) });
      title.addEventListener("click", () => {
        this.turnedTo = { year: shown.year, month, day: 1 };
        this.show("month");
      });
      for (const week of buildMonth(cal, events, shown.year, month)) drawing.drawSmallWeek(el, week);
    });
    return grid;
  }

  // ---------- Moving around ----------

  private show(period: Period): void {
    this.period = period;
    this.render();
    this.revealSelected();
    void this.app.workspace.requestSaveLayout();
  }

  private turn(entry: CalendarEntry, shown: CalDate, delta: 1 | -1): void {
    const cal = entry.calendar;
    let target: CalDate;
    if (this.period === "week") target = shiftWeek(cal, shown, delta);
    else if (this.period === "month") target = { ...shiftMonth(cal, shown.year, shown.month, delta), day: 1 };
    else target = { year: shown.year + delta, month: shown.month, day: 1 };
    // Back at the selected day, follow it again. Otherwise a switch from a month to a week would show the first week.
    this.turnedTo = this.isVisible(cal, target, this.plugin.state.getSelected(entry)) ? undefined : target;
    this.render();
  }

  /** Is `date` in the same week, month or year as `shown`? */
  private isVisible(cal: CalendarDef, shown: CalDate, date: CalDate): boolean {
    if (this.period === "year") return date.year === shown.year;
    if (this.period === "month") return date.year === shown.year && date.month === shown.month;
    const { first, last } = weekRange(cal, shown);
    return compareDates(first, date) <= 0 && compareDates(date, last) <= 0;
  }

  /** A year in a narrow sidebar is long, the selected day may be outside the window. */
  private revealSelected(): void {
    this.contentEl.querySelector(".custom-calendars-day.is-selected")?.scrollIntoView({ block: "nearest" });
  }

  /** Arrow keys move the selected day, Page Up and Page Down turn to another week, month or year. */
  private onKeyDown(event: KeyboardEvent, entry: CalendarEntry, shown: CalDate): void {
    const { state } = this.plugin;
    const cal = entry.calendar;
    const week = cal.weekdays.length;
    const days = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -week, ArrowDown: week }[event.key];
    if (days !== undefined) {
      state.select(entry, addDays(cal, state.getSelected(entry), days));
      this.revealSelected();
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      this.turn(entry, shown, event.key === "PageUp" ? -1 : 1);
    } else {
      return;
    }
    event.preventDefault();
  }
}
