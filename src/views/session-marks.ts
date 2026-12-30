import { type HoverParent, Menu, setIcon } from "obsidian";
import { dayOfEvent } from "../core/events";
import { type CampaignSessions, byCampaign } from "../core/groups";
import type { CalDate, CalendarDef } from "../core/types";
import type { CalendarEvent } from "../events/collect-events";
import { addEventMenuItems } from "../events/event-actions";
import { openNote } from "../events/event-link";
import type CustomCalendarsPlugin from "../main";
import type { CalendarEntry } from "../settings/data";
import { SESSION_ICON, isKnownIcon } from "../ui/icons";
import { linkToNote } from "./shared";

// Sessions of campaigns in a day of a calendar. They are not among the events, because they say when something was played
// and not what happened in the world. A campaign has one icon in a day, however many sessions it has there.

type Campaign = CampaignSessions<CalendarEvent>;

/** "Day 2 of 4" for a session over several days. */
export function sessionDay(cal: CalendarDef, session: CalendarEvent, date: CalDate): string | undefined {
  const position = dayOfEvent(cal, session.entry, date);
  return position === undefined ? undefined : `Day ${position.day} of ${position.days}`;
}

/** The icon of the campaign in its color. */
export function sessionIcon(el: HTMLElement, { icon, color }: CalendarEvent): void {
  setIcon(el, isKnownIcon(icon) ? icon : SESSION_ICON);
  if (color !== undefined) el.setCssProps({ "--custom-calendars-event": color });
}

export class SessionMarks {
  constructor(
    private readonly plugin: CustomCalendarsPlugin,
    private readonly hoverParent: HoverParent,
    private readonly entry: CalendarEntry,
  ) {}

  /** Icons between the number of the day and its weather. In a narrow month, styles.css turns them into dots. */
  drawIcons(day: HTMLElement, sessions: readonly CalendarEvent[], date: CalDate): void {
    if (sessions.length === 0) return;
    const list = day.createDiv({ cls: "custom-calendars-day-sessions" });
    for (const campaign of byCampaign(this.entry.calendar, sessions)) {
      const el = list.createDiv({ cls: "custom-calendars-session" });
      const [first] = campaign.sessions;
      if (first !== undefined) sessionIcon(el, first);
      const names = campaign.sessions.map((session) => [session.name, sessionDay(this.entry.calendar, session, date)].filter(Boolean).join(" · "));
      el.setAttrs({ role: "img", "aria-label": [campaign.name, ...names].join("\n") });
      this.link(el, campaign);
    }
  }

  /** In a narrow week, days are below each other and there is room for names, so these lines are shown instead of the icons. */
  drawLines(list: HTMLElement, sessions: readonly CalendarEvent[], date: CalDate): void {
    for (const campaign of byCampaign(this.entry.calendar, sessions)) {
      for (const session of campaign.sessions) {
        const el = list.createDiv({ cls: "custom-calendars-session-line" });
        sessionIcon(el.createSpan({ cls: "custom-calendars-session" }), session);
        el.createSpan({ cls: "custom-calendars-event-name", text: session.name });
        const day = sessionDay(this.entry.calendar, session, date);
        if (day !== undefined) el.createSpan({ cls: "custom-calendars-event-day", text: day });
        this.link(el, { ...campaign, sessions: [session] });
      }
    }
  }

  /** One session opens its note right away. With more of them, a click asks which one. */
  private link(el: HTMLElement, { sessions }: Campaign): void {
    const { app } = this.plugin;
    const [first, ...others] = sessions;
    if (first === undefined) return;
    const showMenu = (evt: MouseEvent, fill: (menu: Menu) => void): void => {
      evt.preventDefault();
      evt.stopPropagation(); // the day has a click and a menu of its own
      const menu = new Menu();
      fill(menu);
      menu.showAtMouseEvent(evt);
    };
    if (others.length === 0) {
      linkToNote(app, this.hoverParent, el, first.file, first.entry.heading);
      el.addEventListener("contextmenu", (evt) => showMenu(evt, (menu) => addEventMenuItems(menu, this.plugin, this.entry, first)));
      return;
    }
    const choose = (evt: MouseEvent): void =>
      showMenu(evt, (menu) => {
        for (const { name, file, entry } of sessions) {
          menu.addItem((item) => item.setTitle(name).setIcon("file-text").onClick((e) => openNote(app, e, file, entry.heading)));
        }
      });
    el.addEventListener("click", choose);
    el.addEventListener("contextmenu", choose);
  }
}
