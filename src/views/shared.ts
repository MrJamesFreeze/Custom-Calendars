import { type App, type HoverParent, Menu, type TFile, setIcon } from "obsidian";
import { noteLink, openNote } from "../events/event-link";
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

/** A click opens the note (with Ctrl or the middle button in a new tab), hovering shows a preview. Both at the heading, if there is one. */
export function linkToNote(app: App, hoverParent: HoverParent, el: HTMLElement, file: TFile, heading?: string): void {
  const open = (evt: MouseEvent): void => {
    if (evt.button !== 0 && evt.button !== 1) return;
    evt.preventDefault();
    evt.stopPropagation(); // in the grid, the click would also select the day
    openNote(app, evt, file, heading);
  };
  el.addEventListener("click", open);
  el.addEventListener("auxclick", open);
  el.addEventListener("mouseover", (evt) => {
    app.workspace.trigger("hover-link", {
      event: evt,
      source: HOVER_SOURCE,
      hoverParent,
      targetEl: el,
      linktext: noteLink(app, file, heading),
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
  menuButton(
    parent,
    settings.calendars.map((other) => ({
      title: displayName(other.calendar.name),
      isChosen: other.id === entry.id,
      choose: () => state.select(other, state.getSelected(other)),
    })),
  );
}

/**
 * A choice from several things without the background of a dropdown: the chosen one and arrows, a click opens a menu.
 * It has no aria-label, because Obsidian would make a tooltip of it and the text says enough.
 * `addMore` can add other items below the options.
 */
export function menuButton(
  parent: HTMLElement,
  options: { title: string; isChosen: boolean; choose: () => void }[],
  addMore?: (menu: Menu) => void,
): void {
  const el = parent.createEl("button", { cls: "custom-calendars-switch clickable-icon", attr: { "aria-haspopup": "menu" } });
  el.createSpan({ text: options.find(({ isChosen }) => isChosen)?.title ?? "" });
  setIcon(el.createSpan(), "chevrons-up-down");
  el.addEventListener("click", (evt) => {
    const menu = new Menu();
    for (const { title, isChosen, choose } of options) menu.addItem((item) => item.setTitle(title).setChecked(isChosen).onClick(choose));
    addMore?.(menu);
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
export function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let parent: HTMLElement | null = el; parent !== null; parent = parent.parentElement) {
    if (parent.scrollHeight > parent.clientHeight && /auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent;
  }
  return null;
}
