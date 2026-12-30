import { Component, type HoverParent, type HoverPopover, ItemView, Menu, type WorkspaceLeaf, setIcon } from "obsidian";
import { addDays, compareDates, dayOfYear, monthName, weekdayIndex } from "../core/calendar";
import { dayOfEvent, eventsByDay } from "../core/events";
import { type GroupKind, UNKNOWN_GROUP, NO_CAMPAIGN, byCampaign, isSession, isUnknownGroup, usableGroups } from "../core/groups";
import { moonPhases } from "../core/moons";
import { capitalize, moonName, sameName, seasonName, weekdayName } from "../core/names";
import { seasonAt } from "../core/seasons";
import type { CalDate, Trip } from "../core/types";
import { type Place, currentCampaign, placeText, setCurrentCampaign } from "../core/trips";
import { removeOverride, setOverride, unchangedWeather, weatherOn } from "../core/weather";
import { WIND_NAMES, formatWeather } from "../core/weather-format";
import { formatYear } from "../core/years";
import type CustomCalendarsPlugin from "../main";
import type { CalendarEntry } from "../settings/data";
import { DateModal } from "../ui/date-modal";
import { fitText } from "../ui/fit-text";
import { drawIcon } from "../ui/icons";
import { moonIcon } from "../ui/moon-icon";
import { weatherIcon } from "../ui/weather-icon";
import type { CalendarEvent } from "../events/collect-events";
import { addEventMenuItems, openAddEvent, openEditEvent } from "../events/event-actions";
import { sessionDay, sessionIcon } from "./session-marks";
import { openTrip } from "./trip-modal";
import { DAY_VIEW_TYPE } from "./view-types";
import { WeatherModal } from "./weather-modal";
import { calendarSwitch, iconButton, isUsable, linkToNote, menuButton, redraw } from "./shared";

/**
 * The day view in the sidebar: date, season, sessions, weather, moon phases and events of the day.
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
    return "Day view";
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
    redraw(this.contentEl, () => this.draw(), () => this.contentEl);
  }

  private draw(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.removeChild(this.rendered);
    this.rendered = this.addChild(new Component());

    const { settings, state } = this.plugin;
    const entry = state.getActiveCalendar(settings);
    if (!isUsable(contentEl, settings, entry)) return;

    const date = state.getSelected(entry);
    // The date stays visible while the user scrolls through many events.
    const pinned = contentEl.createDiv({ cls: "custom-calendars-pinned" });
    calendarSwitch(pinned, this.plugin, entry);
    this.renderHeader(pinned, entry, date);
    const events = eventsByDay(entry.calendar, this.plugin.eventIndex.get(entry), date.year, date.month)[date.day - 1] ?? [];
    this.renderCampaign(entry);
    this.renderSessions(entry, events.filter((event) => this.isShownSession(entry, event)), date);
    this.renderWeather(entry, date);
    this.renderMoons(entry, date);
    this.renderEvents(entry, events.filter((event) => !isSession(event.entry)), date);
  }

  private turnDay(delta: number): void {
    const { settings, state } = this.plugin;
    const entry = state.getActiveCalendar(settings);
    if (entry !== undefined) state.select(entry, addDays(entry.calendar, state.getSelected(entry), delta));
  }

  private renderHeader(parent: HTMLElement, entry: CalendarEntry, date: CalDate): void {
    const { state } = this.plugin;
    const cal = entry.calendar;
    const isCurrent = compareDates(date, cal.current) === 0;
    const header = parent.createDiv({ cls: "custom-calendars-header" });

    const title = header.createEl("button", {
      cls: "custom-calendars-title clickable-icon",
      attr: { "aria-label": "Go to date" },
    });
    // The year is in the line below the heading, so that the narrow panel has room mainly for the number of the day.
    const text = title.createSpan({ text: `${monthName(cal, date.month)} ${date.day}` });
    title.addEventListener("click", () =>
      new DateModal(this.app, cal, date, (chosen) => state.select(entry, chosen)).open(),
    );
    fitText(this.rendered, text)();

    iconButton(header, "chevron-left", "Previous day", () => this.turnDay(-1));
    iconButton(header, "calendar-check", "Go to current date", () => state.select(entry, cal.current));
    iconButton(header, "chevron-right", "Next day", () => this.turnDay(1));
    const flag = iconButton(header, "flag", isCurrent ? "Current date" : "Set as current date", () => {
      if (isCurrent) return;
      cal.current = date;
      this.plugin.requestSave();
    });
    // Not really disabled: a disabled button would not show its tooltip.
    flag.toggleClass("is-active", isCurrent);
    flag.setAttr("aria-disabled", String(isCurrent));

    const details = parent.createDiv({ cls: "custom-calendars-details" });
    details.createSpan({ cls: "custom-calendars-year", text: formatYear(cal, date.year) });
    const weekday = weekdayIndex(cal, date);
    if (weekday !== undefined) details.createSpan({ text: weekdayName(cal, weekday) });
    details.createSpan({ text: `Day ${dayOfYear(cal, date)}` });
    const season = seasonAt(cal, date);
    if (season !== undefined) {
      const el = details.createSpan({ cls: "custom-calendars-season", text: seasonName(cal, season) });
      el.setCssProps({ "--custom-calendars-season": season.color });
    }
  }

  private renderSessions(entry: CalendarEntry, sessions: CalendarEvent[], date: CalDate): void {
    if (sessions.length === 0) return;
    const cal = entry.calendar;
    const list = this.contentEl.createDiv({ cls: "custom-calendars-sessions" });
    for (const session of byCampaign(cal, sessions).flatMap((campaign) => campaign.sessions)) {
      const el = list.createDiv({ cls: "custom-calendars-session-row" });
      sessionIcon(el.createDiv({ cls: "custom-calendars-session" }), session);
      const open = el.createEl("button", { cls: "custom-calendars-event-open" });
      open.createDiv({ text: session.name });
      const details = open.createDiv({ cls: "custom-calendars-event-details" });
      const day = sessionDay(cal, session, date);
      if (day !== undefined) details.createSpan({ text: day });
      this.renderGroup(details, entry, "campaign", session.entry.campaign ?? "");
      this.addActions(el, open, entry, session);
    }
  }

  private renderWeather(entry: CalendarEntry, date: CalDate): void {
    const cal = entry.calendar;
    const weather = weatherOn(cal, date);
    if (weather === undefined) return;
    const unit = this.plugin.settings.temperatureUnit;

    const el = this.contentEl.createDiv({ cls: "custom-calendars-weather" });
    weatherIcon(el, weather.sky);
    const text = el.createDiv({ cls: "custom-calendars-weather-text" });
    text.createDiv({ text: formatWeather(weather, unit) });
    const details = text.createDiv({ cls: "custom-calendars-weather-details" });
    details.createSpan({ text: WIND_NAMES[weather.wind] });
    if (weather.place !== undefined) details.createSpan({ text: placeText(weather.place) });
    const unchanged = unchangedWeather(cal, date, weather);
    if (unchanged !== undefined) {
      text.setAttr("aria-label", `Default weather of this day\n${formatWeather(unchanged, unit)}\n${WIND_NAMES[unchanged.wind]}`);
    }
    this.renderTripButton(el, entry, date, weather.place);

    // The pencil tells where the weather comes from: filled = set by hand, colored = influenced by a day set by hand.
    const source = weather.override?.date;
    const isOwn = source !== undefined && compareDates(source, date) === 0;
    const isInfluenced = source !== undefined && !isOwn;
    const label = isInfluenced ? `Change weather\nInfluenced by ${monthName(cal, source.month)} ${source.day}` : "Change weather";
    const edit = iconButton(el, "pencil", label, () =>
      new WeatherModal(this.app, {
        calendar: cal,
        date,
        weather,
        unit,
        onSubmit: (override) => {
          if (cal.weather === undefined) return;
          const { overrides } = cal.weather;
          const landscape = weather.place?.landscape;
          cal.weather.overrides =
            override === undefined
              ? removeOverride(overrides, date, landscape)
              : setOverride(overrides, { ...override, ...(landscape === undefined ? {} : { landscape }) });
          this.plugin.requestSave();
        },
      }).open(),
    );
    edit.toggleClass("mod-set", isOwn);
    edit.toggleClass("mod-influenced", isInfluenced);
  }

  private isShownSession({ calendar }: CalendarEntry, { entry }: CalendarEvent): boolean {
    if (!isSession(entry)) return false;
    const current = this.plugin.settings.dayView.sessions === "all" ? undefined : currentCampaign(calendar);
    return current === undefined || sameName(current.name, entry.campaign ?? "");
  }

  /** Whose trips the weather follows, and whether sessions of the others are shown too. */
  private renderCampaign(entry: CalendarEntry): void {
    const cal = entry.calendar;
    const campaigns = usableGroups(cal.campaigns);
    if (campaigns.length === 0) return;
    const current = currentCampaign(cal);
    menuButton(
      this.contentEl.createDiv({ cls: "custom-calendars-campaign" }),
      [...campaigns, undefined].map((campaign) => ({
        title: campaign?.name ?? NO_CAMPAIGN,
        isChosen: campaign === current,
        choose: () => {
          setCurrentCampaign(cal, campaign);
          this.plugin.requestSave();
        },
      })),
      (menu) => {
        if (current === undefined) return; // all sessions are shown
        const { dayView } = this.plugin.settings;
        const isAll = dayView.sessions === "all";
        menu.addSeparator();
        menu.addItem((item) =>
          item
            .setTitle("Show sessions of all campaigns")
            .setChecked(isAll)
            .onClick(() => {
              dayView.sessions = isAll ? "current" : "all";
              this.plugin.requestSave();
            }),
        );
      },
    );
  }

  /** Like the pencil next to it, the button is filled on the first day of a trip and colored on the others. */
  private renderTripButton(parent: HTMLElement, entry: CalendarEntry, date: CalDate, place: Place | undefined): void {
    const cal = entry.calendar;
    if (place === undefined && cal.weather?.landscapes.length === 0) return; // there is nowhere to go
    const open = (trip?: Trip): void => openTrip(this.plugin, cal, date, trip);
    const isFirstDay = place !== undefined && compareDates(place.trip.start, date) === 0;
    const button = iconButton(parent, "map", place === undefined ? "Plan a trip" : "Edit trip", () => {
      if (place === undefined || isFirstDay) return open(place?.trip);
      // The party may set out again before this trip ends, above all when it has no end.
      const menu = new Menu();
      menu.addItem((item) => item.setTitle("Edit this trip").setIcon("pencil").onClick(() => open(place.trip)));
      menu.addItem((item) => item.setTitle("Plan a new trip from this day").setIcon("plus").onClick(() => open()));
      const { left, bottom } = button.getBoundingClientRect();
      menu.showAtPosition({ x: left, y: bottom });
    });
    button.toggleClass("mod-set", isFirstDay);
    button.toggleClass("mod-influenced", place !== undefined && !isFirstDay);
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
      const phaseName = capitalize(phase.name);
      if (inTooltip) {
        el.setAttrs({ role: "img", "aria-label": `${moonName(cal, i)}\n${phaseName}` });
        return;
      }
      const text = el.createDiv();
      text.createDiv({ text: moonName(cal, i) });
      text.createDiv({ cls: "custom-calendars-moon-phase", text: phaseName });
    });
  }

  private renderEvents(entry: CalendarEntry, events: CalendarEvent[], date: CalDate): void {
    const list = this.contentEl.createDiv({ cls: "custom-calendars-day-list" });
    for (const event of events) this.renderEvent(list, entry, event, date);
    if (events.length === 0) list.createDiv({ cls: "custom-calendars-empty", text: "No events on this day" });
    const add = list.createEl("button", { cls: "custom-calendars-add clickable-icon" });
    setIcon(add.createSpan(), "plus");
    add.createSpan({ text: "Add event" });
    add.addEventListener("click", () => openAddEvent(this.plugin, { calendar: entry, date }));
  }

  private renderEvent(parent: HTMLElement, calendar: CalendarEntry, event: CalendarEvent, date: CalDate): void {
    const el = parent.createDiv({ cls: "custom-calendars-event" });
    if (event.color !== undefined) el.setCssProps({ "--custom-calendars-event": event.color });

    const open = el.createEl("button", { cls: "custom-calendars-event-open" });
    open.createDiv({ text: event.name });
    const position = dayOfEvent(calendar.calendar, event.entry, date);
    const { category } = event.entry;
    if (position !== undefined || category !== undefined) {
      const details = open.createDiv({ cls: "custom-calendars-event-details" });
      if (position !== undefined) details.createSpan({ text: `Day ${position.day} of ${position.days}` });
      if (category !== undefined) this.renderGroup(details, calendar, "category", category, event.icon);
    }
    this.addActions(el, open, calendar, event);
  }

  /** The name of the category or of the campaign, with a warning when the calendar does not have it. */
  private renderGroup(parent: HTMLElement, calendar: CalendarEntry, kind: GroupKind, name: string, icon?: string): void {
    const label = parent.createSpan({ cls: "custom-calendars-event-category" });
    if (isUnknownGroup(calendar.calendar, kind, name)) {
      setIcon(label.createSpan({ cls: "custom-calendars-warning" }), "alert-triangle");
      label.setAttr("aria-label", UNKNOWN_GROUP(kind, name));
    }
    drawIcon(label, icon);
    label.createSpan({ text: name });
  }

  /** What an event and a session have in common: `open` opens the note, a pencil edits it, and there is a menu. */
  private addActions(el: HTMLElement, open: HTMLElement, calendar: CalendarEntry, event: CalendarEvent): void {
    linkToNote(this.app, this, open, event.file, event.entry.heading);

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
