import {
  BasesView,
  type BasesAllOptions,
  type BasesViewConfig,
  Component,
  type HoverParent,
  type HoverPopover,
  type QueryController,
} from "obsidian";
import { addDays, isValidDate, monthName } from "../core/calendar";
import { buildMonth, shiftMonth } from "../core/month";
import type { CalDate } from "../core/types";
import { formatYear } from "../core/years";
import type CustomCalendarsPlugin from "../main";
import { type CalendarEntry, EVENTS_PER_DAY, findEntry, toEventsPerDay } from "../settings/data";
import { displayName } from "../ui/fields";
import { fitText } from "../ui/fit-text";
import { eventToYaml } from "../core/event-format";
import { openAddEvent } from "../events/event-actions";
import { type CalendarEvent, type EventIssue, collectEvents } from "../events/collect-events";
import { CalendarGrid } from "./calendar-grid";
import { GoToDateModal } from "./go-to-date-modal";
import { iconButton, isUsable, linkToNote, renderMessage } from "./shared";
import { STALE_CLASS } from "./stale-views";
import { openDayView } from "./view-types";

// The calendar in Bases: a month grid with events from the notes that the base selected. The calendar with all events is in calendar-view.ts.
//
// Every calendar in Bases stands on its own, so that several of them can be open, each in a different month. The selected
// day is therefore here and not in the shared state (src/state.ts). The connection goes only one way: a double click
// opens the day in the day view and in the calendar view, but nothing that happens there changes a calendar in Bases.

export const BASES_VIEW_TYPE = "custom-calendars";

const DEFAULT_CALENDAR = "default";

/** Options of the view in the Bases menu. Obsidian saves them to the base file itself. */
export function basesViewOptions(plugin: CustomCalendarsPlugin, config: BasesViewConfig): BasesAllOptions[] {
  const calendars = plugin.settings.calendars.map((c) => [c.id, displayName(c.calendar.name)] as const);
  return [
    {
      type: "dropdown",
      key: "calendar",
      displayName: "Calendar",
      default: DEFAULT_CALENDAR,
      options: { [DEFAULT_CALENDAR]: "Default calendar", ...Object.fromEntries(calendars) },
    },
    { type: "toggle", key: "showNames", displayName: "Show event names", default: true },
    {
      type: "slider",
      key: "eventsPerDay",
      displayName: "Events per day",
      ...EVENTS_PER_DAY,
      step: 1,
      shouldHide: () => config.get("showNames") === false,
    },
    { type: "toggle", key: "showSeasons", displayName: "Show seasons", default: true },
  ];
}

export class CalendarBasesView extends BasesView implements HoverParent {
  readonly type = BASES_VIEW_TYPE;
  hoverPopover: HoverPopover | null = null;

  /** The plugin that the view belongs to is no longer running (see stale-views.ts). */
  private isStale = false;

  private readonly rootEl: HTMLElement;
  /** At first the current date. It stays where it is when the current date of the world moves. */
  private selected: CalDate | undefined;
  /** The visible month. Until the user changes months, it is the month of the selected day. */
  private shown: { year: number; month: number } | undefined;
  private shownCalendarId: string | undefined;
  /** Lifetime of one drawing: whatever is registered on it is cleaned up at the next redraw. */
  private rendered = new Component();

  constructor(
    controller: QueryController,
    containerEl: HTMLElement,
    private readonly plugin: CustomCalendarsPlugin,
  ) {
    super(controller);
    this.rootEl = containerEl.createDiv({ cls: "custom-calendars-view" });
  }

  override onload(): void {
    this.registerEvent(this.plugin.state.onCalendarsChanged(() => this.render()));
    this.registerEvent(
      this.plugin.state.onShutDown(() => {
        this.isStale = true;
        this.rootEl.addClass(STALE_CLASS);
        this.render();
      }),
    );
  }

  /** Called by Bases after a change of notes, of the filter or of the view options. */
  override onDataUpdated(): void {
    this.render();
  }

  /** The calendar chosen in the view options; when it no longer exists, the default one is used. */
  private calendar(): CalendarEntry | undefined {
    const { settings } = this.plugin;
    const id = this.config.get("calendar");
    return (typeof id === "string" ? findEntry(settings, id) : undefined) ?? findEntry(settings, settings.defaultCalendarId);
  }

  // ---------- Drawing ----------

  private render(): void {
    const hadFocus = this.rootEl.contains(this.rootEl.ownerDocument.activeElement);
    this.rootEl.empty();
    this.removeChild(this.rendered);
    this.rendered = this.addChild(new Component());

    if (this.isStale) {
      renderMessage(this.rootEl, "Custom Calendars was turned off or updated", ["Open this view again to refresh it."]);
      return;
    }
    const entry = this.calendar();
    if (!isUsable(this.rootEl, this.plugin.settings, entry)) return;

    const cal = entry.calendar;
    if (entry.id !== this.shownCalendarId) this.selected = this.shown = undefined;
    this.shownCalendarId = entry.id;
    // After the calendar is edited in the settings, the day or the month may no longer exist.
    if (this.selected === undefined || !isValidDate(cal, this.selected)) this.selected = cal.current;
    if (this.shown === undefined || this.shown.month > cal.months.length) {
      this.shown = { year: this.selected.year, month: this.selected.month };
    }

    const files = this.data.data.map((row) => row.file);
    const { events, issues } = collectEvents(this.app, this.plugin.settings, entry, files);

    this.renderHeader(entry, this.shown, this.selected);
    const gridEl = this.renderGrid(entry, this.shown, this.selected, events);
    if (issues.length > 0) this.renderIssues(issues);
    if (hadFocus) gridEl.focus({ preventScroll: true });
  }

  private select(date: CalDate): void {
    this.selected = date;
    this.shown = undefined; // jumps to the month of the selected day
    this.render();
  }

  private renderHeader(entry: CalendarEntry, shown: { year: number; month: number }, selected: CalDate): void {
    const cal = entry.calendar;
    const header = this.rootEl.createDiv({ cls: "custom-calendars-header" });

    const title = header.createEl("button", { cls: "custom-calendars-title clickable-icon" });
    title.setAttr("aria-label", "Go to date");
    const text = title.createSpan();
    text.createSpan({ text: monthName(cal, shown.month) });
    text.createSpan({ cls: "custom-calendars-year", text: ` ${formatYear(cal, shown.year)}` });
    title.addEventListener("click", () => {
      const start = selected.year === shown.year && selected.month === shown.month ? selected : { ...shown, day: 1 };
      new GoToDateModal(this.app, cal, start, (date) => this.select(date)).open();
    });
    fitText(this.rendered, text)();

    iconButton(header, "chevron-left", "Previous month", () => this.turnMonth(entry, -1));
    iconButton(header, "calendar-check", "Go to current date", () => this.select(cal.current));
    iconButton(header, "chevron-right", "Next month", () => this.turnMonth(entry, 1));
    iconButton(header, "plus", "Add event", () => this.addEvent(entry, selected));
  }

  /** Bases create the new note, so it passes the filter of the base (a folder, for example) and the event shows up in the calendar right away. */
  private addEvent(calendar: CalendarEntry, date: CalDate): void {
    openAddEvent(this.plugin, {
      calendar,
      date,
      createNote: (name, event) =>
        this.createFileForView(name, (frontmatter: Record<string, unknown>) => {
          frontmatter[this.plugin.settings.eventProperty] = [eventToYaml(event)];
        }),
    });
  }

  private turnMonth(entry: CalendarEntry, delta: number): void {
    if (this.shown === undefined) return;
    this.shown = shiftMonth(entry.calendar, this.shown.year, this.shown.month, delta);
    this.render();
  }

  private renderGrid(
    entry: CalendarEntry,
    shown: { year: number; month: number },
    selected: CalDate,
    events: CalendarEvent[],
  ): HTMLElement {
    const drawing = new CalendarGrid(this.plugin, this, entry, {
      selected,
      select: (date) => this.select(date),
      openDay: (date) => {
        this.select(date);
        this.plugin.state.select(entry, date);
        void openDayView(this.app);
      },
      addEvent: (date) => this.addEvent(entry, date),
    });
    const grid = drawing.createGrid(this.rootEl);
    grid.toggleClass("mod-names", this.config.get("showNames") !== false);
    if (this.config.get("showSeasons") === false) grid.removeClass("mod-seasons");
    drawing.drawWeekdays(grid);
    const eventsPerDay = toEventsPerDay(this.config.get("eventsPerDay"));
    for (const week of buildMonth(entry.calendar, events, shown.year, shown.month)) drawing.drawWeek(grid, week, eventsPerDay);
    grid.addEventListener("keydown", (event) => this.onKeyDown(event, entry, selected));
    return grid;
  }
  /** List of notes whose events cannot be displayed. Without it, an event with a typo would just silently be missing. */
  private renderIssues(issues: EventIssue[]): void {
    const el = this.rootEl.createEl("details", { cls: "custom-calendars-issues" });
    const count = issues.length === 1 ? "1 event cannot be shown" : `${issues.length} events cannot be shown`;
    el.createEl("summary", { text: count });
    for (const { file, problem } of issues) {
      const line = el.createDiv();
      const link = line.createEl("a", { cls: "internal-link", text: file.basename });
      linkToNote(this.app, this, link, file);
      line.createSpan({ text: ` ${problem}` });
    }
  }

  // ---------- Keyboard ----------

  /** Arrow keys move the selected day, Page Up and Page Down change months. */
  private onKeyDown(event: KeyboardEvent, entry: CalendarEntry, selected: CalDate): void {
    const cal = entry.calendar;
    const days = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cal.weekdays.length, ArrowDown: cal.weekdays.length }[event.key];
    if (days !== undefined) {
      this.select(addDays(cal, selected, days));
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      this.turnMonth(entry, event.key === "PageUp" ? -1 : 1);
    } else {
      return;
    }
    event.preventDefault();
  }
}
