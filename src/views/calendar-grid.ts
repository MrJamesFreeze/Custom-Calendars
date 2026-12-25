import { type HoverParent, Keymap, Menu } from "obsidian";
import { compareDates, fromOrdinal } from "../core/calendar";
import { shortName } from "../core/editing";
import { formatRange } from "../core/event-format";
import { occurrenceOn } from "../core/events";
import type { DayCell } from "../core/month";
import type { CalDate, Weekday } from "../core/types";
import { type DayLines, layoutWeek, limitLines } from "../core/week-layout";
import type { CalendarEvent } from "../events/collect-events";
import { addEventMenuItems } from "../events/event-actions";
import type CustomCalendarsPlugin from "../main";
import type { CalendarEntry } from "../settings/data";
import { linkToNote } from "./shared";

/** What differs between the calendars that use the grid: which day is selected and what happens with a day. */
export interface DayActions {
  selected: CalDate;
  /** A click on a day. */
  select: (date: CalDate) => void;
  /** A double click: shows the day in the day view. */
  openDay: (date: CalDate) => void;
  addEvent: (date: CalDate) => void;
}

/**
 * Draws weekdays and days of a calendar. Shared by the calendar in Bases and the calendar view, so that they look
 * and behave the same. It keeps nothing: a new one is created for every drawing.
 */
export class CalendarGrid {
  constructor(
    private readonly plugin: CustomCalendarsPlugin,
    private readonly hoverParent: HoverParent,
    private readonly entry: CalendarEntry,
    private readonly actions: DayActions,
  ) {}

  /** The element that holds the weeks. It can get the focus, so that the keyboard works. */
  createGrid(parent: HTMLElement, cls = ""): HTMLElement {
    const { calendar } = this.entry;
    const grid = parent.createDiv({ cls: `custom-calendars-grid ${cls}`.trim(), attr: { tabindex: "0", role: "grid" } });
    grid.setCssProps({ "--custom-calendars-columns": String(calendar.weekdays.length) });
    grid.toggleClass("mod-seasons", calendar.seasons.length > 0);
    return grid;
  }

  drawWeekdays(grid: HTMLElement): void {
    const head = grid.createDiv({ cls: "custom-calendars-week mod-head", attr: { role: "row" } });
    for (const weekday of this.entry.calendar.weekdays) {
      const el = head.createDiv({ cls: "custom-calendars-weekday", attr: { role: "columnheader" } });
      // Short or full name: styles.css chooses by the width of the window.
      el.createSpan({ cls: "mod-short", text: shortWeekday(weekday) });
      el.createSpan({ cls: "mod-long", text: weekday.name });
    }
  }

  /** `eventsPerDay` is the height of the days; without it, they are as tall as their events need. */
  drawWeek(grid: HTMLElement, week: readonly (DayCell<CalendarEvent> | null)[], eventsPerDay?: number): void {
    const row = grid.createDiv({ cls: "custom-calendars-week", attr: { role: "row" } });
    if (eventsPerDay !== undefined) row.setCssProps({ "--custom-calendars-lines": String(eventsPerDay) });
    const days = limitLines(layoutWeek(this.entry.calendar, week), eventsPerDay ?? Infinity);
    week.forEach((cell, i) => {
      if (cell === null) row.createDiv({ cls: "custom-calendars-day mod-empty" });
      else this.drawEvents(this.drawDay(row, cell, this.entry.calendar.weekdays[i]), cell, days[i]);
    });
  }

  /** A week of the small months in a year. It has no room for events, a day with some only has a different color. */
  drawSmallWeek(grid: HTMLElement, week: readonly (DayCell<CalendarEvent> | null)[]): void {
    const row = grid.createDiv({ cls: "custom-calendars-week", attr: { role: "row" } });
    for (const cell of week) {
      if (cell === null) row.createDiv({ cls: "custom-calendars-day mod-empty" });
      else this.drawDay(row, cell, undefined);
    }
  }

  private drawDay(row: HTMLElement, cell: DayCell<CalendarEvent>, weekday: Weekday | undefined): HTMLElement {
    const { actions } = this;
    const isSelected = compareDates(cell.date, actions.selected) === 0;
    const el = row.createDiv({ cls: "custom-calendars-day", attr: { role: "gridcell" } });
    el.toggleClass("is-current", cell.isCurrent);
    el.toggleClass("is-selected", isSelected);
    el.toggleClass("has-events", cell.events.length > 0);
    el.setAttr("aria-selected", String(isSelected));
    if (cell.season !== undefined) el.setCssProps({ "--custom-calendars-season": cell.season.color });
    if (cell.events.length > 0) {
      // A tooltip with the names of events: in a narrow window they are not shown anywhere else.
      const names = cell.events.map((e) => e.name).join("\n");
      el.setAttr("aria-label", `${cell.label}\n${names}`);
    }

    const number = el.createDiv({ cls: "custom-calendars-day-number" });
    // Visible only in a narrow week, which has its days below each other and no header.
    if (weekday !== undefined) number.createSpan({ cls: "custom-calendars-day-weekday", text: shortWeekday(weekday) });
    number.createSpan({ text: String(cell.date.day) });

    el.addEventListener("click", (evt) => {
      // The grid is redrawn after the first click, so a dblclick event would never arrive. The browser does know the number of clicks, though.
      if (evt.detail === 2) actions.openDay(cell.date);
      else actions.select(cell.date);
    });
    el.addEventListener("contextmenu", (evt) => this.openDayMenu(evt, cell));
    return el;
  }

  /**
   * Events of one day. An event lasting several days is one bar, stretched from its first day over the others
   * (styles.css). Those have the event too, but invisible: it keeps the line free and a narrow week shows it.
   */
  private drawEvents(day: HTMLElement, cell: DayCell<CalendarEvent>, content: DayLines<CalendarEvent> | undefined): void {
    const { lines, hidden } = content ?? { lines: [], hidden: [] };
    const list = day.createDiv({ cls: "custom-calendars-day-events" });
    for (const slot of lines) {
      if (slot === null) {
        list.createDiv({ cls: "custom-calendars-event mod-gap", text: "\u00a0" });
        continue;
      }
      const el = this.drawEvent(list, slot.event, cell.date);
      el.toggleClass("mod-covered", slot.span === 0);
      el.toggleClass("mod-from-before", slot.fromBefore);
      el.toggleClass("mod-continues", slot.continues);
      if (slot.span > 1) el.setCssProps({ "--custom-calendars-span": String(slot.span) });
    }
    if (hidden.length > 0) this.drawMore(list, cell, hidden);
  }

  /** The number of events that did not fit in the day. A click shows all of them in the day view. */
  private drawMore(parent: HTMLElement, cell: DayCell<CalendarEvent>, hidden: readonly CalendarEvent[]): void {
    const el = parent.createDiv({ cls: "custom-calendars-more", text: `+${hidden.length} more` });
    el.setAttr("aria-label", hidden.map((event) => event.name).join("\n"));
    el.addEventListener("click", (evt) => {
      evt.stopPropagation(); // the day would be selected twice
      this.actions.openDay(cell.date);
    });
  }

  private drawEvent(parent: HTMLElement, event: CalendarEvent, date: CalDate): HTMLElement {
    const el = parent.createDiv({ cls: "custom-calendars-event", text: event.name });
    const { calendar } = this.entry;
    const occurrence = event.entry.end === undefined ? undefined : occurrenceOn(calendar, event.entry, date);
    if (occurrence !== undefined) {
      const range = formatRange(calendar, fromOrdinal(calendar, occurrence.start), fromOrdinal(calendar, occurrence.end));
      el.setAttr("aria-label", `${event.name}\n${range}`);
    }
    if (event.color !== undefined) el.setCssProps({ "--custom-calendars-event": event.color });
    linkToNote(this.plugin.app, this.hoverParent, el, event.file);
    el.addEventListener("contextmenu", (evt) => {
      evt.preventDefault();
      evt.stopPropagation(); // otherwise the menu of the day would open as well
      const menu = new Menu();
      addEventMenuItems(menu, this.plugin, this.entry, event);
      menu.showAtMouseEvent(evt);
    });
    return el;
  }

  private openDayMenu(evt: MouseEvent, cell: DayCell<CalendarEvent>): void {
    const { plugin, entry } = this;
    evt.preventDefault();
    const menu = new Menu();
    menu.addItem((item) =>
      item
        .setTitle("Add event")
        .setIcon("plus")
        .onClick(() => this.actions.addEvent(cell.date)),
    );
    menu.addItem((item) =>
      item
        .setTitle("Set as current date")
        .setIcon("calendar-check")
        .setDisabled(cell.isCurrent)
        .onClick(() => {
          entry.calendar.current = cell.date;
          plugin.requestSave();
        }),
    );
    menu.addItem((item) =>
      item
        .setTitle("Open day view")
        .setIcon("calendar-1")
        .onClick(() => this.actions.openDay(cell.date)),
    );
    if (cell.events.length > 0) menu.addSeparator();
    for (const event of cell.events) {
      menu.addItem((item) =>
        item
          .setTitle(`Open ${event.name}`)
          .setIcon("file-text")
          .onClick((e) => void plugin.app.workspace.openLinkText(event.file.path, "", Keymap.isModEvent(e))),
      );
    }
    menu.showAtMouseEvent(evt);
  }
}

/** The short name is optional, a missing one is derived from the name. */
const shortWeekday = (weekday: Weekday): string => weekday.abbr.trim() || shortName(weekday.name);
