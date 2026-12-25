import { type App, type HoverParent, Keymap, type TFile } from "obsidian";
import { type CalendarEntry, type CustomCalendarsSettings, calendarProblems } from "../settings/data";
import { displayName } from "../ui/fields";

// Small things shared by the month view and the day view.

/** The name of the plugin in the settings of the core plugin Page preview. */
export const HOVER_SOURCE = "custom-calendars";

/**
 * Can the calendar be displayed? If not (there is none, or it has an error), writes the reason to `el`
 * and the caller draws nothing else.
 */
export function isUsable(
  el: HTMLElement,
  settings: CustomCalendarsSettings,
  entry: CalendarEntry | undefined,
): entry is CalendarEntry {
  if (entry === undefined) {
    renderMessage(el, "No calendar yet", ["Create one in the plugin settings."]);
    return false;
  }
  const problems = calendarProblems(settings, entry);
  if (problems.length === 0) return true;
  renderMessage(el, `${displayName(entry.calendar.name)} needs attention`, problems);
  return false;
}

export function renderMessage(parent: HTMLElement, title: string, lines: string[]): void {
  const el = parent.createDiv({ cls: "custom-calendars-message" });
  el.createDiv({ cls: "custom-calendars-message-title", text: title });
  for (const line of lines) el.createDiv({ text: line });
}

/** A click opens the note (with Ctrl or the middle button in a new tab), hovering shows a preview. */
export function linkToNote(app: App, hoverParent: HoverParent, el: HTMLElement, file: TFile): void {
  const open = (evt: MouseEvent): void => {
    if (evt.button !== 0 && evt.button !== 1) return;
    evt.preventDefault();
    evt.stopPropagation(); // in the grid, the click would also select the day
    void app.workspace.openLinkText(file.path, "", Keymap.isModEvent(evt));
  };
  el.addEventListener("click", open);
  el.addEventListener("auxclick", open);
  el.addEventListener("mouseover", (evt) => {
    app.workspace.trigger("hover-link", {
      event: evt,
      source: HOVER_SOURCE,
      hoverParent,
      targetEl: el,
      linktext: file.path,
    });
  });
}
