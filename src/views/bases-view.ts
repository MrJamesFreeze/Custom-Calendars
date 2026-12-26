import {
  BasesView,
  type BasesAllOptions,
  type BasesViewConfig,
  Component,
  type HoverParent,
  type HoverPopover,
  type QueryController,
} from "obsidian";
import { isValidDate } from "../core/calendar";
import { eventToYaml } from "../core/event-format";
import type { CalDate } from "../core/types";
import { type EventIssue, collectEvents } from "../events/collect-events";
import { openAddEvent } from "../events/event-actions";
import type CustomCalendarsPlugin from "../main";
import { type CalendarEntry, EVENTS_PER_DAY, findEntry, toEventsPerDay } from "../settings/data";
import { displayName } from "../ui/fields";
import { PeriodCalendar, isPeriod, isYearLayout } from "./period-calendar";
import { isUsable, linkToNote, redraw, renderMessage } from "./shared";
import { STALE_CLASS } from "./stale-views";
import { openDayView } from "./view-types";

// The calendar in Bases: a week, a month or a year with events from the notes that the base selected. The calendar with all events is in calendar-view.ts.
//
// Every calendar in Bases stands on its own, so that several of them can be open, each somewhere else. The selected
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
  private readonly periodCalendar: PeriodCalendar;
  /** At first the current date. It stays where it is when the current date of the world moves. */
  private selected: CalDate | undefined;
  private shownCalendarId: string | undefined;
  /** What the last drawing was made from, as text (see `source`). */
  private drawnSource: string | undefined;
  /** Lifetime of one drawing: whatever is registered on it is cleaned up at the next redraw. */
  private rendered = new Component();

  constructor(
    controller: QueryController,
    containerEl: HTMLElement,
    private readonly plugin: CustomCalendarsPlugin,
  ) {
    super(controller);
    this.rootEl = containerEl.createDiv({ cls: "custom-calendars-view" });
    this.periodCalendar = new PeriodCalendar(plugin, this, this.rootEl);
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

  /**
   * Called by Bases after a change of notes, of the filter or of the view options. That includes every change of the text
   * of any note in the base, so it draws only when there is something else to show.
   */
  override onDataUpdated(): void {
    const entry = this.calendar();
    if (entry === undefined || this.drawnSource === undefined || this.source(entry, this.collect(entry)) !== this.drawnSource) this.render();
  }

  /** The calendar chosen in the view options; when it no longer exists, the default one is used. */
  private calendar(): CalendarEntry | undefined {
    const { settings } = this.plugin;
    const id = this.config.get("calendar");
    return (typeof id === "string" ? findEntry(settings, id) : undefined) ?? findEntry(settings, settings.defaultCalendarId);
  }

  private collect(entry: CalendarEntry): ReturnType<typeof collectEvents> {
    return collectEvents(this.app, this.plugin.settings, entry, this.data.data.map((row) => row.file));
  }

  /** Everything that Bases can change in the drawing: the options of the view and the events. */
  private source(entry: CalendarEntry, { events, issues }: ReturnType<typeof collectEvents>): string {
    return JSON.stringify([
      entry.id,
      ["period", "yearLayout", "showNames", "eventsPerDay", "showSeasons"].map((key) => this.config.get(key)),
      events.map((event) => ({ ...event, file: event.file.path })),
      issues.map(({ file, problem }) => [file.path, problem]),
    ]);
  }

  private render(): void {
    redraw(this.rootEl, () => this.draw(), () => this.rootEl.querySelector<HTMLElement>(".custom-calendars-grid"));
    this.periodCalendar.settle();
  }

  private draw(): void {
    const { rootEl, plugin, config } = this;
    rootEl.empty();
    this.drawnSource = undefined;
    this.removeChild(this.rendered);
    this.rendered = this.addChild(new Component());

    if (this.isStale) {
      renderMessage(rootEl, "Custom Calendars was turned off or updated", ["Open this view again to refresh it."]);
      return;
    }
    const entry = this.calendar();
    if (!isUsable(rootEl, plugin.settings, entry)) return;

    if (entry.id !== this.shownCalendarId) this.selected = undefined;
    this.shownCalendarId = entry.id;
    // After the calendar is edited in the settings, the day may no longer exist.
    if (this.selected === undefined || !isValidDate(entry.calendar, this.selected)) this.selected = entry.calendar.current;

    const collected = this.collect(entry);
    const { events, issues } = collected;
    this.drawnSource = this.source(entry, collected);
    const period = config.get("period");
    const yearLayout = config.get("yearLayout");

    this.periodCalendar.draw(rootEl, this.rendered, {
      entry,
      events,
      period: isPeriod(period) ? period : "month",
      setPeriod: (chosen) => config.set("period", chosen), // saved in the base file, like the other options of the view
      yearLayout: isYearLayout(yearLayout) ? yearLayout : "overview",
      setYearLayout: (chosen) => config.set("yearLayout", chosen),
      actions: {
        selected: this.selected,
        select: (date) => this.select(date),
        openDay: (date) => {
          this.select(date);
          plugin.state.select(entry, date);
          void openDayView(this.app);
        },
        addEvent: (date) => this.addEvent(entry, date),
      },
      eventsPerDay: toEventsPerDay(config.get("eventsPerDay")),
      showNames: config.get("showNames") !== false,
      showSeasons: config.get("showSeasons") !== false,
      redraw: () => this.render(),
    });
    if (issues.length > 0) this.renderIssues(issues);
  }

  private select(date: CalDate): void {
    this.selected = date;
    this.periodCalendar.followSelected();
    this.render();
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
}
