import { type App, type FuzzyMatch, FuzzySuggestModal } from "obsidian";
import { formatDate, isValidDate } from "../core/calendar";
import type { CalendarEntry, CustomCalendarsSettings } from "../settings/data";
import { displayName } from "./fields";

/** A window with a list of calendars and their current dates. Typing filters it, Enter chooses. */
export class CalendarModal extends FuzzySuggestModal<CalendarEntry> {
  constructor(
    app: App,
    private readonly settings: CustomCalendarsSettings,
    placeholder: string,
    private readonly onChoose: (entry: CalendarEntry) => void,
  ) {
    super(app);
    this.setPlaceholder(placeholder);
  }

  override getItems(): CalendarEntry[] {
    return this.settings.calendars;
  }

  override getItemText({ calendar }: CalendarEntry): string {
    return displayName(calendar.name);
  }

  override renderSuggestion(match: FuzzyMatch<CalendarEntry>, el: HTMLElement): void {
    const { id, calendar } = match.item;
    // Classes of Obsidian for a suggestion with a smaller line below it.
    el.addClass("mod-complex");
    const content = el.createDiv({ cls: "suggestion-content" });
    super.renderSuggestion(match, content.createDiv({ cls: "suggestion-title" }));
    const notes = isValidDate(calendar, calendar.current) ? [formatDate(calendar, calendar.current)] : [];
    if (id === this.settings.defaultCalendarId) notes.push("Default calendar");
    content.createDiv({ cls: "suggestion-note", text: notes.join(" · ") });
  }

  override onChooseItem(entry: CalendarEntry): void {
    this.onChoose(entry);
  }
}
