import { Component, type HoverParent, type HoverPopover, ItemView, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import { openAddEvent } from "../events/event-actions";
import type CustomCalendarsPlugin from "../main";
import { type Period, PeriodCalendar, type YearLayout, isPeriod, isYearLayout } from "./period-calendar";
import { calendarSwitch, isUsable, redraw } from "./shared";
import { CALENDAR_VIEW_TYPE, openDayView } from "./view-types";

/**
 * The calendar in a tab of its own, usually in the sidebar: a week, a month or a year with events from the whole vault.
 *
 * Which day is selected, and in which calendar, is in the shared state (src/state.ts), the same as for the day view.
 * How much time it shows is remembered by Obsidian with the layout of the window.
 */
export class CalendarView extends ItemView implements HoverParent {
  hoverPopover: HoverPopover | null = null;
  override icon = "calendar-days";
  override navigation = false; // a sidebar panel does not belong to the Back/Forward history

  private period: Period = "month";
  private yearLayout: YearLayout = "overview";
  private readonly calendar: PeriodCalendar;
  /** Lifetime of one drawing: whatever is registered on it is cleaned up at the next redraw. */
  private rendered = new Component();

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: CustomCalendarsPlugin,
  ) {
    super(leaf);
    this.calendar = new PeriodCalendar(plugin, this, this.contentEl);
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
        this.calendar.followSelected();
        this.render();
      }),
    );
    this.registerEvent(
      state.onCalendarsChanged((isNewSelection) => {
        if (isNewSelection) this.calendar.followSelected();
        this.render();
      }),
    );
    this.registerEvent(eventIndex.onChange(() => this.render()));
    this.render();
  }

  override getState(): Record<string, unknown> {
    return { ...super.getState(), period: this.period, yearLayout: this.yearLayout };
  }

  override async setState(state: unknown, result: ViewStateResult): Promise<void> {
    const { period, yearLayout } = (state ?? {}) as Record<string, unknown>;
    if (isPeriod(period)) this.period = period;
    if (isYearLayout(yearLayout)) this.yearLayout = yearLayout;
    await super.setState(state, result);
    this.render();
  }

  private render(): void {
    redraw(this.contentEl, () => this.draw(), () => this.contentEl.querySelector<HTMLElement>(".custom-calendars-grid"));
    this.calendar.settle();
  }

  private draw(): void {
    const { contentEl, plugin } = this;
    const { settings, state, eventIndex } = plugin;
    contentEl.empty();
    this.removeChild(this.rendered);
    this.rendered = this.addChild(new Component());

    const root = contentEl.createDiv({ cls: "custom-calendars-view" });
    const entry = state.getActiveCalendar(settings);
    if (!isUsable(root, settings, entry)) return;

    this.calendar.draw(root, this.rendered, {
      entry,
      events: eventIndex.get(entry),
      period: this.period,
      setPeriod: (period) => {
        this.period = period;
        void this.app.workspace.requestSaveLayout();
      },
      yearLayout: this.yearLayout,
      setYearLayout: (layout) => {
        this.yearLayout = layout;
        void this.app.workspace.requestSaveLayout();
      },
      actions: {
        selected: state.getSelected(entry),
        select: (date) => state.select(entry, date),
        openDay: (date) => {
          state.select(entry, date);
          void openDayView(this.app);
        },
        addEvent: (date) => openAddEvent(plugin, { calendar: entry, date }),
      },
      eventsPerDay: settings.calendarView.eventsPerDay,
      showNames: true,
      showSeasons: true,
      drawTop: (parent) => calendarSwitch(parent, plugin, entry),
      redraw: () => this.render(),
    });
  }
}
