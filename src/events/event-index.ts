import { type App, type CachedMetadata, Component, type EventRef, Events, debounce, getAllTags, parseFrontMatterEntry } from "obsidian";
import { hasTag } from "../core/tags";
import type { CalendarEntry, CustomCalendarsSettings } from "../settings/data";
import { type CalendarEvent, collectEvents } from "./collect-events";

/**
 * Events from all notes in the vault, for the calendar view and the day view. (The calendar in Bases takes its notes from the base.)
 *
 * The notes are read only when someone asks, and the result is remembered until some event changes. Switching between days
 * is therefore instant even in a large vault, and writing a text of any note does not redraw anything.
 */
export class EventIndex extends Component {
  private readonly events = new Events();
  private readonly cache = new Map<string, { all: CalendarEvent[]; visible: CalendarEvent[] }>();

  /** What the event property contains in every note that has it, and whether the note is hidden, as text. Undefined until someone asks for events. */
  private contents: Map<string, string> | undefined;

  /** During bulk changes (sync, app start) the views are redrawn once, not after every note. */
  private readonly announce = debounce(() => this.events.trigger("change"), 200, true);

  constructor(
    private readonly app: App,
    private readonly settings: () => CustomCalendarsSettings,
  ) {
    super();
  }

  override onload(): void {
    const { metadataCache, vault } = this.app;
    this.registerEvent(metadataCache.on("changed", (file, _, metadata) => this.noteChanged(file.path, this.contentOf(metadata))));
    this.registerEvent(metadataCache.on("deleted", (file) => this.noteChanged(file.path, undefined)));
    this.registerEvent(
      vault.on("rename", (file, oldPath) => {
        const content = this.contents?.get(oldPath);
        this.noteChanged(oldPath, undefined);
        this.noteChanged(file.path, content);
      }),
    );
    // When Obsidian starts, views may ask for events before all notes are read. This comes once they are, and then
    // after every change of any note, which is already covered above.
    const started = metadataCache.on("resolved", () => {
      metadataCache.offref(started);
      const before = this.contents;
      if (before === undefined) return; // nobody has asked yet
      const now = this.readContents();
      if (now.size === before.size && [...now].every(([path, content]) => before.get(path) === content)) return;
      this.reset();
      this.announce();
    });
    this.registerEvent(started);
  }

  override onunload(): void {
    this.announce.cancel();
  }

  /** Forgets the results without notifying anyone. Called after a change of calendars, which the views react to on their own. */
  reset(): void {
    this.cache.clear();
    this.contents = undefined;
  }

  /** Events for the views, without those from notes with a hidden tag. */
  get(calendar: CalendarEntry): CalendarEvent[] {
    return this.collect(calendar).visible;
  }

  /** The hidden ones too. */
  getAll(calendar: CalendarEntry): CalendarEvent[] {
    return this.collect(calendar).all;
  }

  private collect(calendar: CalendarEntry): { all: CalendarEvent[]; visible: CalendarEvent[] } {
    const cached = this.cache.get(calendar.id);
    if (cached !== undefined) return cached;
    this.contents ??= this.readContents();
    const { events: all } = collectEvents(this.app, this.settings(), calendar, this.app.vault.getMarkdownFiles());
    all.sort((a, b) => a.name.localeCompare(b.name));
    const events = { all, visible: all.filter(({ file }) => !this.isHidden(this.app.metadataCache.getFileCache(file))) };
    this.cache.set(calendar.id, events);
    return events;
  }

  onChange(callback: () => void): EventRef {
    return this.events.on("change", callback);
  }

  private readContents(): Map<string, string> {
    const contents = new Map<string, string>();
    for (const file of this.app.vault.getMarkdownFiles()) {
      const content = this.contentOf(this.app.metadataCache.getFileCache(file));
      if (content !== undefined) contents.set(file.path, content);
    }
    return contents;
  }

  /** `content` is undefined for a note without events. */
  private noteChanged(path: string, content: string | undefined): void {
    if (this.contents === undefined || this.contents.get(path) === content) return;
    if (content === undefined) this.contents.delete(path);
    else this.contents.set(path, content);
    this.cache.clear();
    this.announce();
  }

  private contentOf(metadata: CachedMetadata | null): string | undefined {
    const value: unknown = parseFrontMatterEntry(metadata?.frontmatter, this.settings().eventProperty);
    return value === undefined || value === null ? undefined : JSON.stringify([value, this.isHidden(metadata)]);
  }

  private isHidden(metadata: CachedMetadata | null): boolean {
    const { hiddenTags } = this.settings();
    return metadata !== null && hiddenTags.length > 0 && hasTag(getAllTags(metadata) ?? [], hiddenTags);
  }
}
