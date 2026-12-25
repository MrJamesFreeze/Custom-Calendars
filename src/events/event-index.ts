import { type App, Component, type EventRef, Events, debounce } from "obsidian";
import type { CalendarEntry, CustomCalendarsSettings } from "../settings/data";
import { type CalendarEvent, collectEvents } from "./collect-events";

/**
 * Events from all notes in the vault, for the calendar view and the day view. (The calendar in Bases takes its notes from the base.)
 *
 * The notes are read only when someone asks, and the result is remembered until something changes.
 * Switching between days is therefore instant even in a large vault.
 */
export class EventIndex extends Component {
  private readonly events = new Events();
  private readonly cache = new Map<string, CalendarEvent[]>();

  /** During bulk changes (sync, app start) the views are redrawn once, not after every note. */
  private readonly announce = debounce(() => this.events.trigger("change"), 200, true);

  constructor(
    private readonly app: App,
    private readonly settings: () => CustomCalendarsSettings,
  ) {
    super();
  }

  override onload(): void {
    const invalidate = (): void => {
      this.cache.clear();
      this.announce();
    };
    this.registerEvent(this.app.metadataCache.on("changed", invalidate));
    this.registerEvent(this.app.metadataCache.on("deleted", invalidate));
    this.registerEvent(this.app.metadataCache.on("resolved", invalidate));
    this.registerEvent(this.app.vault.on("rename", invalidate));
  }

  override onunload(): void {
    this.announce.cancel();
  }

  /** Forgets the results without notifying anyone. Called after a change of calendars, which the views react to on their own. */
  reset(): void {
    this.cache.clear();
  }

  get(calendar: CalendarEntry): CalendarEvent[] {
    const cached = this.cache.get(calendar.id);
    if (cached !== undefined) return cached;
    const { events } = collectEvents(this.app, this.settings(), calendar, this.app.vault.getMarkdownFiles());
    events.sort((a, b) => a.name.localeCompare(b.name));
    this.cache.set(calendar.id, events);
    return events;
  }

  onChange(callback: () => void): EventRef {
    return this.events.on("change", callback);
  }
}
