import { type HoverParent, Menu } from "obsidian";
import { compareDates, isOutsideWeek } from "../core/calendar";
import { shortName } from "../core/editing";
import { dayOfEvent, occurrenceOn } from "../core/events";
import type { DayCell } from "../core/month";
import { weekdayName } from "../core/names";
import { placeText } from "../core/trips";
import type { CalDate, CalendarDef, TemperatureUnit } from "../core/types";
import { weatherOn } from "../core/weather";
import { WIND_NAMES, formatDegrees, formatWeather } from "../core/weather-format";
import { type DayLines, layoutWeek, limitLines } from "../core/week-layout";
import type { CalendarEvent } from "../events/collect-events";
import { addEventMenuItems } from "../events/event-actions";
import { openNote } from "../events/event-link";
import type CustomCalendarsPlugin from "../main";
import type { CalendarEntry } from "../settings/data";
import { drawIcon } from "../ui/icons";
import { weatherIcon } from "../ui/weather-icon";
import { SessionMarks } from "./session-marks";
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
  /** Everything drawn for one occurrence of an event: its bars in all weeks, or its days in a narrow week. */
  private readonly parts = new Map<string, HTMLElement[]>();
  private readonly sessions: SessionMarks;

  constructor(
    private readonly plugin: CustomCalendarsPlugin,
    private readonly hoverParent: HoverParent,
    private readonly entry: CalendarEntry,
    private readonly actions: DayActions,
  ) {
    this.sessions = new SessionMarks(plugin, hoverParent, entry);
  }

  /** The element that holds the weeks. It can get the focus, so that the keyboard works. */
  createGrid(parent: HTMLElement, cls = ""): HTMLElement {
    const { calendar } = this.entry;
    const grid = parent.createDiv({ cls: `custom-calendars-grid ${cls}`.trim(), attr: { tabindex: "0", role: "grid" } });
    grid.setCssProps({ "--custom-calendars-columns": String(calendar.weekdays.length) });
    grid.toggleClass("mod-seasons", calendar.seasons.length > 0);
    return grid;
  }

  /** Above days outside the week, the names are only invisible, so that the days do not move when the user turns to them. */
  drawWeekdays(grid: HTMLElement, isVisible: boolean): void {
    const head = grid.createDiv({ cls: "custom-calendars-week mod-head", attr: { role: "row" } });
    head.toggleClass("mod-invisible", !isVisible);
    const { calendar } = this.entry;
    calendar.weekdays.forEach((_, i) => {
      const el = head.createDiv({ cls: "custom-calendars-weekday", attr: { role: "columnheader" } });
      // Short or full name: styles.css chooses by the width of the window, and fitDays by the width of the names.
      el.createSpan({ cls: "mod-short", text: shortWeekday(calendar, i) });
      el.createSpan({ cls: "mod-long", text: weekdayName(calendar, i) });
    });
  }

  /** `eventsPerDay` is the height of the days. The events above it are only counted. */
  drawWeek(
    grid: HTMLElement,
    week: readonly (DayCell<CalendarEvent> | null)[],
    eventsPerDay: number,
    { isOnlyWeek = false } = {},
  ): void {
    const row = grid.createDiv({ cls: "custom-calendars-week", attr: { role: "row" } });
    row.setCssProps({ "--custom-calendars-lines": String(eventsPerDay) });
    const days = limitLines(layoutWeek(this.entry.calendar, week), eventsPerDay);
    week.forEach((cell, i) => {
      if (cell === null) row.createDiv({ cls: "custom-calendars-day mod-empty" });
      else {
        const { calendar } = this.entry;
        const day = this.drawDay(row, cell, isOutsideWeek(calendar, cell.date) ? "" : shortWeekday(calendar, i));
        this.sessions.drawIcons(day, cell.sessions, cell.date);
        this.drawWeather(day, cell.date);
        this.drawEvents(day, cell, days[i], isOnlyWeek);
      }
    });
    const firstDay = row.querySelector<HTMLElement>(".custom-calendars-day:not(.mod-empty)");
    if (isOnlyWeek && firstDay !== null) this.drawWidest(firstDay);
  }

  /**
   * Invisible texts that keep the column with days equally wide in all weeks of the calendar, so that nothing moves when
   * the user turns to another week: every weekday with the longest number, and the longest temperature.
   */
  private drawWidest(day: HTMLElement): void {
    const { calendar } = this.entry;
    const el = day.createDiv({ cls: "custom-calendars-widest", attr: { "aria-hidden": "true" } });
    const longestMonth = Math.max(...calendar.months.map((month) => month.length + (month.leap?.extraDays ?? 0)));
    const longestNumber = "0".repeat(String(longestMonth).length);
    calendar.weekdays.forEach((_, i) => {
      const line = el.createDiv({ cls: "custom-calendars-day-number" });
      line.createSpan({ cls: "custom-calendars-day-weekday", text: shortWeekday(calendar, i) });
      line.createSpan({ text: longestNumber });
    });
    if (calendar.weather?.enabled !== true) return;
    const line = el.createDiv({ cls: "custom-calendars-day-weather" });
    weatherIcon(line, "clear");
    line.createSpan({ text: LONGEST_DEGREES[this.plugin.settings.temperatureUnit] });
  }

  /** A week of the small months in a year. It has no room for events and sessions, a day with some only has a different color. */
  drawSmallWeek(grid: HTMLElement, week: readonly (DayCell<CalendarEvent> | null)[]): void {
    const row = grid.createDiv({ cls: "custom-calendars-week", attr: { role: "row" } });
    for (const cell of week) {
      if (cell === null) row.createDiv({ cls: "custom-calendars-day mod-empty" });
      else {
        const day = this.drawDay(row, cell, undefined);
        day.setAttrs(tooltip(cell));
        if (cell.sessions.length > 0) day.addClass("has-events");
      }
    }
  }

  private drawDay(row: HTMLElement, cell: DayCell<CalendarEvent>, weekday: string | undefined): HTMLElement {
    const { actions } = this;
    const isSelected = compareDates(cell.date, actions.selected) === 0;
    const el = row.createDiv({ cls: "custom-calendars-day", attr: { role: "gridcell" } });
    el.toggleClass("is-current", cell.isCurrent);
    el.toggleClass("is-selected", isSelected);
    el.toggleClass("has-events", cell.events.length > 0);
    el.setAttr("aria-selected", String(isSelected));
    if (cell.season !== undefined) el.setCssProps({ "--custom-calendars-season": cell.season.color });

    const number = el.createDiv({ cls: "custom-calendars-day-number" });
    // Visible only in a narrow week, which has its days below each other and no header.
    if (weekday !== undefined) number.createSpan({ cls: "custom-calendars-day-weekday", text: weekday });
    number.createSpan({ text: String(cell.date.day) });

    el.addEventListener("click", (evt) => {
      // The grid is redrawn after the first click, so a dblclick event would never arrive. The browser does know the number of clicks, though.
      if (evt.detail === 2) actions.openDay(cell.date);
      else actions.select(cell.date);
    });
    el.addEventListener("contextmenu", (evt) => this.openDayMenu(evt, cell));
    return el;
  }

  private drawWeather(day: HTMLElement, date: CalDate): void {
    const weather = weatherOn(this.entry.calendar, date);
    if (weather === undefined) return;
    const unit = this.plugin.settings.temperatureUnit;
    const el = day.createDiv({ cls: "custom-calendars-day-weather" });
    const place = weather.place === undefined ? "" : `\n${placeText(weather.place)}`;
    el.setAttrs({ role: "img", "aria-label": `${formatWeather(weather, unit)}\n${WIND_NAMES[weather.wind]}${place}` });
    weatherIcon(el, weather.sky);
    el.createSpan({ text: formatDegrees(weather.temperature, unit) });
  }

  /**
   * Events of one day. An event lasting several days is one bar, stretched from its first day over the others
   * (styles.css). Those have the event too, but invisible: it keeps the line free and a narrow week shows it.
   */
  private drawEvents(
    day: HTMLElement,
    cell: DayCell<CalendarEvent>,
    content: DayLines<CalendarEvent> | undefined,
    isOnlyWeek: boolean,
  ): void {
    const { lines, hidden } = content ?? { lines: [], hidden: [] };
    const list = day.createDiv({ cls: "custom-calendars-day-events" });
    // A narrow month does not show the names of events, a tooltip has to do. It is set on pointerover, because Obsidian
    // already looks for it on mouseover, which comes right after.
    day.addEventListener("pointerover", () => {
      if (list.offsetParent === null) day.setAttrs(tooltip(cell));
      else day.removeAttribute("aria-label");
    });
    if (isOnlyWeek) this.sessions.drawLines(list, cell.sessions, cell.date);
    for (const slot of lines) {
      if (slot === null) {
        list.createDiv({ cls: "custom-calendars-event mod-gap", text: "\u00a0" });
        continue;
      }
      const el = this.drawEvent(list, slot.event, cell.date, slot.span);
      el.toggleClass("mod-covered", slot.span === 0);
      el.toggleClass("mod-from-before", slot.fromBefore);
      el.toggleClass("mod-continues", slot.continues);
      if (slot.span > 1) el.setCssProps({ "--custom-calendars-span": String(slot.span) });
    }
    if (hidden.length === 0) return;
    // A narrow week has its days below each other and room for everything, so it shows these instead of their number.
    // A month never does. There may be hundreds of them, so it does not even create them.
    if (isOnlyWeek) for (const event of hidden) this.drawEvent(list, event, cell.date, 0).addClass("mod-over-limit");
    this.drawMore(list, cell, hidden);
  }

  /**
   * With the mouse over one part of an event, all its parts light up, even in other weeks. The day under it must not:
   * a bar belongs to its first day, but the mouse may be over another one.
   */
  private hoverTogether(el: HTMLElement, occurrence: string): void {
    const parts = this.parts.get(occurrence) ?? [];
    parts.push(el);
    this.parts.set(occurrence, parts);
    const light = (on: boolean) => (): void => {
      for (const part of parts) part.toggleClass("is-hovered", on);
      el.closest<HTMLElement>(".custom-calendars-day")?.toggleClass("is-under-event", on);
    };
    el.addEventListener("mouseenter", light(true));
    el.addEventListener("mouseleave", light(false));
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

  private drawEvent(parent: HTMLElement, event: CalendarEvent, date: CalDate, span: number): HTMLElement {
    const { calendar } = this.entry;
    const el = parent.createDiv({ cls: "custom-calendars-event" });
    drawIcon(el, event.icon);
    el.createSpan({ cls: "custom-calendars-event-name", text: event.name });
    const position = dayOfEvent(calendar, event.entry, date);
    if (position !== undefined) {
      // Only a week shows these: the first one where every day has its own line, the second one in a bar over several days.
      const { day, days } = position;
      const last = day + Math.max(span, 1) - 1;
      el.createSpan({ cls: "custom-calendars-event-day", text: `Day ${day} of ${days}` });
      const covered = last - day + 1 === days ? `${days} days` : day === last ? `Day ${day} of ${days}` : `Days ${day} – ${last} of ${days}`;
      el.createSpan({ cls: "custom-calendars-event-days", text: covered });
    }
    this.hoverTogether(el, `${event.file.path}/${event.index}/${occurrenceOn(calendar, event.entry, date)?.start ?? ""}`);
    if (event.color !== undefined) el.setCssProps({ "--custom-calendars-event": event.color });
    linkToNote(this.plugin.app, this.hoverParent, el, event.file, event.entry.heading);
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
        .setIcon("flag")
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
    const events = [...cell.sessions, ...cell.events];
    if (events.length > 0) menu.addSeparator();
    for (const event of events) {
      menu.addItem((item) =>
        item
          .setTitle(`Open ${event.name}`)
          .setIcon("file-text")
          .onClick((e) => openNote(plugin.app, e, event.file, event.entry.heading)),
      );
    }
    menu.showAtMouseEvent(evt);
  }
}

/** Obsidian shows the text of aria-label as a tooltip. */
function tooltip(cell: DayCell<CalendarEvent>): Record<string, string> {
  const events = [...cell.sessions, ...cell.events];
  return events.length === 0 ? {} : { "aria-label": [cell.label, ...events.map((event) => event.name)].join("\n") };
}

/** Temperatures beyond these are possible only by hand. The column gets wider in such a week. */
const LONGEST_DEGREES: Record<TemperatureUnit, string> = { celsius: "\u221200°", fahrenheit: "\u221200°", kelvin: "000\u00a0K" };

/** The short name is optional, a missing one is derived from the name. */
const shortWeekday = (cal: CalendarDef, index: number): string =>
  cal.weekdays[index]?.abbr?.trim() || shortName(weekdayName(cal, index));
