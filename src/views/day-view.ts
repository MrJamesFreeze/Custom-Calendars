import { Component, type HoverParent, type HoverPopover, ItemView, Menu, type WorkspaceLeaf, setIcon } from "obsidian";
import { addDays, compareDates, dayOfYear, monthName, weekdayIndex } from "../core/calendar";
import { eventsByDay } from "../core/events";
import { moonPhases } from "../core/moons";
import { seasonAt } from "../core/seasons";
import type { CalDate } from "../core/types";
import { formatYear } from "../core/years";
import type CustomCalendarsPlugin from "../main";
import type { CalendarEntry } from "../settings/data";
import { displayName } from "../ui/fields";
import { fitText } from "../ui/fit-text";
import { moonIcon } from "../ui/moon-icon";
import type { CalendarEvent } from "../events/collect-events";
import { addEventMenuItems, openAddEvent, openEditEvent } from "../events/event-actions";
import { DAY_VIEW_TYPE } from "./day-view-type";
import { GoToDateModal } from "./go-to-date-modal";
import { isUsable, linkToNote } from "./shared";

/**
 * The day view in the sidebar: date, season, moon phases and events of the day.
 *
 * It remembers nothing itself. It always asks the shared state (src/state.ts) which day to show,
 * so it cannot get out of step with the calendar, not even after it is closed and opened again.
 */
export class DayView extends ItemView implements HoverParent {
  hoverPopover: HoverPopover | null = null;
  override icon = "calendar-1";
  override navigation = false; // a sidebar panel does not belong to the Back/Forward history

  private rendered = new Component();

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: CustomCalendarsPlugin,
  ) {
    super(leaf);
  }

  override getViewType(): string {
    return DAY_VIEW_TYPE;
  }

  override getDisplayText(): string {
    return "Calendar day";
  }

  protected override async onOpen(): Promise<void> {
    const { state, eventIndex } = this.plugin;
    this.contentEl.addClass("custom-calendars-day-view");
    this.contentEl.tabIndex = -1;
    const render = (): void => this.render();
    this.registerEvent(state.onSelect(render));
    this.registerEvent(state.onCalendarsChanged(render));
    this.registerEvent(eventIndex.onChange(render));
    this.registerDomEvent(this.contentEl, "keydown", (event) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (step === undefined) return;
      event.preventDefault();
      this.turnDay(step);
    });
    this.render();
  }

  private render(): void {
    const { contentEl } = this;
    // After a redraw, returns the focus to the same button, so that pressing Enter repeatedly keeps changing days.
    const focused = contentEl.ownerDocument.activeElement;
    const focusedLabel = contentEl.contains(focused) ? focused?.getAttribute("aria-label") : undefined;

    contentEl.empty();
    this.removeChild(this.rendered);
    this.rendered = this.addChild(new Component());

    const { settings, state } = this.plugin;
    const entry = state.getActiveCalendar(settings);
    if (!isUsable(contentEl, settings, entry)) return;

    const date = state.getSelected(entry);
    if (settings.calendars.length > 1) this.renderCalendarSwitch(entry);
    this.renderHeader(entry, date);
    this.renderMoons(entry, date);
    this.renderEvents(entry, date);

    if (focusedLabel === undefined) return;
    const same = Array.from(contentEl.querySelectorAll<HTMLElement>("button")).find(
      (el) => el.getAttribute("aria-label") === focusedLabel,
    );
    (same ?? contentEl).focus({ preventScroll: true });
  }

  private turnDay(delta: number): void {
    const { settings, state } = this.plugin;
    const entry = state.getActiveCalendar(settings);
    if (entry !== undefined) state.select(entry, addDays(entry.calendar, state.getSelected(entry), delta));
  }

  /** Name of the calendar at the top. Shown only when there are several calendars; a click offers the others. */
  private renderCalendarSwitch(entry: CalendarEntry): void {
    const { settings, state } = this.plugin;
    const el = this.contentEl.createEl("button", {
      cls: "custom-calendars-switch clickable-icon",
      attr: { "aria-label": "Change calendar" },
    });
    el.createSpan({ text: displayName(entry.calendar.name) });
    setIcon(el.createSpan(), "chevrons-up-down");
    el.addEventListener("click", (evt) => {
      const menu = new Menu();
      for (const other of settings.calendars) {
        menu.addItem((item) =>
          item
            .setTitle(displayName(other.calendar.name))
            .setChecked(other.id === entry.id)
            .onClick(() => state.select(other, state.getSelected(other))),
        );
      }
      menu.showAtMouseEvent(evt);
    });
  }

  private renderHeader(entry: CalendarEntry, date: CalDate): void {
    const { state } = this.plugin;
    const cal = entry.calendar;
    const isCurrent = compareDates(date, cal.current) === 0;
    const header = this.contentEl.createDiv({ cls: "custom-calendars-header" });

    const title = header.createEl("button", {
      cls: "custom-calendars-title clickable-icon",
      attr: { "aria-label": "Go to date" },
    });
    // The year is in the line below the heading, so that the narrow panel has room mainly for the number of the day.
    const text = title.createSpan({ text: `${monthName(cal, date.month)} ${date.day}` });
    title.addEventListener("click", () =>
      new GoToDateModal(this.app, cal, date, (chosen) => state.select(entry, chosen)).open(),
    );
    fitText(this.rendered, text)();

    const button = (icon: string, label: string, onClick: () => void): void => {
      const el = header.createEl("button", { cls: "clickable-icon", attr: { "aria-label": label } });
      setIcon(el, icon);
      el.addEventListener("click", onClick);
    };
    button("chevron-left", "Previous day", () => this.turnDay(-1));
    button("calendar-check", "Go to current date", () => state.select(entry, cal.current));
    button("chevron-right", "Next day", () => this.turnDay(1));

    const details = this.contentEl.createDiv({ cls: "custom-calendars-details" });
    details.createSpan({ cls: "custom-calendars-year", text: formatYear(cal, date.year) });
    details.createSpan({ text: displayName(cal.weekdays[weekdayIndex(cal, date)]?.name ?? "") });
    details.createSpan({ text: `Day ${dayOfYear(cal, date)}` });
    const season = seasonAt(cal, date);
    if (season !== undefined) {
      const el = details.createSpan({ cls: "custom-calendars-season", text: displayName(season.name) });
      el.setCssProps({ "--custom-calendars-season": season.color });
    }

    const current = this.contentEl.createDiv({ cls: "custom-calendars-current" });
    if (isCurrent) {
      current.createSpan({ text: "Current date" });
    } else {
      const el = current.createEl("button", { text: "Set as current date" });
      el.addEventListener("click", () => {
        cal.current = date;
        this.plugin.requestSave();
      });
    }
  }

  private renderMoons(entry: CalendarEntry, date: CalDate): void {
    const cal = entry.calendar;
    if (cal.moons.length === 0) return;
    const inTooltip = this.plugin.settings.dayView.moonInfo === "tooltip";
    const list = this.contentEl.createDiv({ cls: "custom-calendars-moons" });
    list.toggleClass("mod-icons", inTooltip);
    moonPhases(cal, date).forEach((phase, i) => {
      const moon = cal.moons[i];
      if (moon === undefined) return;
      const el = list.createDiv({ cls: "custom-calendars-moon" });
      moonIcon(el, moon, phase);
      if (inTooltip) {
        el.setAttrs({ role: "img", "aria-label": `${displayName(moon.name)}\n${capitalize(phase.name)}` });
        return;
      }
      const text = el.createDiv();
      text.createDiv({ text: displayName(moon.name) });
      text.createDiv({ cls: "custom-calendars-moon-phase", text: capitalize(phase.name) });
    });
  }

  private renderEvents(entry: CalendarEntry, date: CalDate): void {
    const list = this.contentEl.createDiv({ cls: "custom-calendars-day-list" });
    const events = eventsByDay(entry.calendar, this.plugin.eventIndex.get(entry), date.year, date.month)[date.day - 1] ?? [];
    for (const event of events) this.renderEvent(list, entry, event);
    if (events.length === 0) list.createDiv({ cls: "custom-calendars-empty", text: "No events on this day" });
    const add = list.createEl("button", { cls: "custom-calendars-add clickable-icon" });
    setIcon(add.createSpan(), "plus");
    add.createSpan({ text: "Add event" });
    add.addEventListener("click", () => openAddEvent(this.plugin, { calendar: entry, date }));
  }

  private renderEvent(parent: HTMLElement, calendar: CalendarEntry, event: CalendarEvent): void {
    const el = parent.createDiv({ cls: "custom-calendars-event" });
    if (event.color !== undefined) el.setCssProps({ "--custom-calendars-event": event.color });

    const open = el.createEl("button", { cls: "custom-calendars-event-open" });
    open.createDiv({ text: event.name });
    if (event.entry.category !== undefined) {
      open.createDiv({ cls: "custom-calendars-event-category", text: event.entry.category });
    }
    linkToNote(this.app, this, open, event.file);

    const edit = el.createEl("button", { cls: "clickable-icon", attr: { "aria-label": "Edit event" } });
    setIcon(edit, "pencil");
    edit.addEventListener("click", () => openEditEvent(this.plugin, calendar, event));

    el.addEventListener("contextmenu", (evt) => {
      evt.preventDefault();
      const menu = new Menu();
      addEventMenuItems(menu, this.plugin, calendar, event);
      menu.showAtMouseEvent(evt);
    });
  }
}

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
