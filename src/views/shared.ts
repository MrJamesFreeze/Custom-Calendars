import { type App, type HoverParent, Keymap, Menu, type TFile, setIcon } from "obsidian";
import type CustomCalendarsPlugin from "../main";
import { type CalendarEntry, type CustomCalendarsSettings, calendarProblems } from "../settings/data";
import { displayName } from "../ui/fields";

// Small things shared by the views.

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

export function iconButton(parent: HTMLElement, icon: string, label: string, onClick: () => void): HTMLElement {
  const el = parent.createEl("button", { cls: "clickable-icon", attr: { "aria-label": label } });
  setIcon(el, icon);
  el.addEventListener("click", onClick);
  return el;
}

/** Name of the calendar at the top of a view. Shown only when there are several calendars; a click offers the others. */
export function calendarSwitch(parent: HTMLElement, { settings, state }: CustomCalendarsPlugin, entry: CalendarEntry): void {
  if (settings.calendars.length <= 1) return;
  const el = parent.createEl("button", {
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

/**
 * Redraws the content of a view so that the user does not notice: it stays scrolled where it was and the focus returns
 * to the same button, so pressing Enter repeatedly keeps turning days. When that button is gone, `fallback` gets the focus.
 */
export function redraw(el: HTMLElement, draw: () => void, fallback: () => HTMLElement | null): void {
  const focused = el.ownerDocument.activeElement;
  const hadFocus = el.contains(focused);
  const label = hadFocus ? focused?.getAttribute("aria-label") : null;
  const scroller = scrollParent(el);
  const scroll = scroller?.scrollTop ?? 0;
  draw();
  if (scroller !== null) scroller.scrollTop = scroll;
  if (!hadFocus) return;
  const buttons = Array.from(el.querySelectorAll<HTMLElement>("button"));
  const same = label === null ? undefined : buttons.find((button) => button.getAttribute("aria-label") === label);
  (same ?? fallback() ?? el).focus({ preventScroll: true });
}

/** The element that scrolls the given one, or the element itself. In Bases it is a part of the window around the calendar. */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let parent: HTMLElement | null = el; parent !== null; parent = parent.parentElement) {
    if (parent.scrollHeight > parent.clientHeight && /auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent;
  }
  return null;
}
