import { type App, setIcon } from "obsidian";
import { eventToYaml, formatEvent } from "../core/event-format";
import { parseEntry, rawEvents } from "../core/event-parsing";
import { eventProblems } from "../core/events";
import { GROUP_KINDS, UNKNOWN_GROUP, isSession, isUnknownGroup, lookOf } from "../core/groups";
import type CustomCalendarsPlugin from "../main";
import { calendarOfEvent, calendarProblems } from "../settings/data";
import { displayName } from "../ui/fields";
import { SESSION_ICON, isKnownIcon } from "../ui/icons";
import { MISSING_HEADING, hasHeading } from "./event-link";
import { EventModal } from "./event-modal";

// Look of the `event` property in a note: a label for every event, a cross and a plus button.
//
// Obsidian has no public API for custom property widgets yet. This uses the same internal list of types
// as other plugins do (for example leaflet-bases). If it changes in the future, the registration is simply skipped:
// the property is shown as an unknown type and the rest of the plugin keeps working.

export const EVENT_PROPERTY_TYPE = "custom-calendars-event";

interface PropertyContext {
  /** Writes a new value to the note. */
  onChange: (value: unknown) => void;
  sourcePath: string;
}

/**
 * What Obsidian expects from a rendered property. It calls all the methods without checking that they exist,
 * and a missing one would block, for example, switching to another note.
 */
interface PropertyComponent {
  type: string;
  containerEl: HTMLElement;
  focus: () => void;
  onFocus: () => void;
  setValue: (value: unknown) => void;
  /** Obsidian calls this when the note is closing and the property might have a popover open with an unfinished value. */
  finishPopoverEdit: () => void;
}

interface PropertyWidget {
  type: string;
  name: () => string;
  icon: string;
  validate: (value: unknown) => boolean;
  render: (el: HTMLElement, value: unknown, context: PropertyContext) => PropertyComponent;
}

function widgetRegistry(app: App): Record<string, PropertyWidget> | undefined {
  const { metadataTypeManager } = app as unknown as {
    metadataTypeManager?: { registeredTypeWidgets?: Record<string, PropertyWidget> };
  };
  return metadataTypeManager?.registeredTypeWidgets;
}

/** Labels in one note. */
interface Chips {
  list: HTMLElement;
  path: string;
  /** Headings that the events name and the note does not have, as they are now. */
  missingHeadings: () => string;
  /** The same at the time of the last drawing. */
  drawnMissing: string;
  /** Draws the same events again, with the current names, colors and warnings. */
  refresh: () => void;
}

/** Returns false when the widget could not be registered. */
export function registerEventWidget(plugin: CustomCalendarsPlugin): boolean {
  const registry = widgetRegistry(plugin.app);
  if (registry === undefined) return false;
  const drawn = new Set<Chips>();
  plugin.registerEvent(
    plugin.state.onCalendarsChanged(() => {
      for (const chips of drawn) {
        // Obsidian does not tell when a note is closed, but its labels are no longer in the window.
        if (chips.list.isConnected) chips.refresh();
        else drawn.delete(chips);
      }
    }),
  );
  // A heading may be renamed in the text below the labels. Other changes of the note do not matter here.
  plugin.registerEvent(
    plugin.app.metadataCache.on("changed", ({ path }) => {
      for (const chips of drawn) {
        if (chips.path === path && chips.list.isConnected && chips.missingHeadings() !== chips.drawnMissing) chips.refresh();
      }
    }),
  );
  registry[EVENT_PROPERTY_TYPE] = {
    type: EVENT_PROPERTY_TYPE,
    name: () => "Calendar event",
    icon: "calendar-days",
    validate: (value) => value === null || value === undefined || typeof value === "object",
    render: (el, value, context) => renderWidget(plugin, el, value, context, drawn),
  };
  plugin.register(() => {
    delete registry[EVENT_PROPERTY_TYPE];
  });
  return true;
}

function renderWidget(
  plugin: CustomCalendarsPlugin,
  el: HTMLElement,
  value: unknown,
  context: PropertyContext,
  drawn: Set<Chips>,
): PropertyComponent {
  const list = el.createDiv({ cls: "custom-calendars-chips" });
  let events = rawEvents(value);
  const missingHeadings = (): string => JSON.stringify(events.map((raw) => missingHeading(plugin, raw, context.sourcePath) ?? null));
  const draw = (): void => {
    list.empty();
    renderChips(plugin, list, events, context, save);
    chips.drawnMissing = missingHeadings();
  };
  const chips: Chips = { list, path: context.sourcePath, missingHeadings, drawnMissing: "", refresh: draw };
  // Obsidian redraws a property after a write only sometimes (not when the cursor is in it), so the labels are redrawn right here.
  const save = (changed: unknown[]): void => {
    events = changed;
    context.onChange(changed);
    draw();
  };
  draw();
  drawn.add(chips);
  const focus = (): void => list.querySelector<HTMLElement>(".custom-calendars-chip-add")?.focus();
  return {
    type: EVENT_PROPERTY_TYPE,
    containerEl: el,
    focus,
    onFocus: focus,
    setValue: (changed) => {
      events = rawEvents(changed);
      draw();
    },
    finishPopoverEdit: () => undefined, // the form is a separate window, there is nothing to finish here
  };
}

function renderChips(
  plugin: CustomCalendarsPlugin,
  list: HTMLElement,
  events: unknown[],
  context: PropertyContext,
  save: (changed: unknown[]) => void,
): void {
  events.forEach((raw, index) => {
    const { text, tooltip, color, icon, invalid, warning } = describe(plugin, raw, context.sourcePath);
    const chip = list.createDiv({ cls: "custom-calendars-chip" });
    chip.toggleClass("is-invalid", invalid);
    if (color !== undefined) chip.setCssProps({ "--custom-calendars-event": color });

    const main = chip.createEl("button", { cls: "custom-calendars-chip-main", attr: { "aria-label": tooltip } });
    setIcon(main.createSpan(), invalid || warning ? "alert-triangle" : (icon ?? "calendar-days"));
    main.createSpan({ cls: "custom-calendars-chip-text", text });
    main.addEventListener("click", () =>
      openForm(plugin, context, raw, (changed) => save(events.map((e, i) => (i === index ? changed : e)))),
    );

    const remove = chip.createEl("button", { cls: "custom-calendars-chip-remove", attr: { "aria-label": "Remove event" } });
    setIcon(remove, "x");
    remove.addEventListener("click", () => save(events.filter((_, i) => i !== index)));
  });

  const add = list.createEl("button", { cls: "custom-calendars-chip-add clickable-icon", attr: { "aria-label": "Add event" } });
  setIcon(add, "plus");
  add.addEventListener("click", () => openForm(plugin, context, undefined, (added) => save([...events, added])));
}

/** The heading that the event names, when the note does not have it. */
function missingHeading({ app }: CustomCalendarsPlugin, raw: unknown, path: string): string | undefined {
  const entry = parseEntry(raw);
  const file = app.vault.getFileByPath(path);
  if (typeof entry === "string" || entry.heading === undefined || file === null) return undefined;
  return hasHeading(app, file, entry.heading) ? undefined : entry.heading;
}

/** Text, color and icon of a label. An event with an error is shown with an explanation instead of disappearing. */
function describe(
  plugin: CustomCalendarsPlugin,
  raw: unknown,
  path: string,
): { text: string; tooltip: string; color: string | undefined; icon: string | undefined; invalid: boolean; warning: boolean } {
  const broken = (text: string, tooltip: string) => ({ text, tooltip, color: undefined, icon: undefined, invalid: true, warning: false });
  const entry = parseEntry(raw);
  if (typeof entry === "string") return broken("Invalid event", entry);
  const { settings } = plugin;
  if (entry.calendar === undefined) {
    return broken(entry.name ?? "No calendar", "This event has no calendar, so it is not shown anywhere. Select it to choose one.");
  }
  const owner = calendarOfEvent(settings, entry.calendar);
  if (owner === undefined) return broken(entry.calendar, "This calendar does not exist.");
  const cal = owner.calendar;
  if (calendarProblems(settings, owner).length > 0) return broken(cal.name, "This calendar needs attention in the settings.");
  const problems = eventProblems(cal, entry);
  if (problems.length > 0) return broken(entry.name ?? cal.name, problems.join(" "));

  const date = formatEvent(cal, entry);
  const look = lookOf(cal, entry);
  const isUnknown = GROUP_KINDS.some((kind) => isUnknownGroup(cal, kind, entry[kind]));
  const missing = missingHeading(plugin, raw, path);
  const details = [
    entry.name,
    date,
    ...GROUP_KINDS.map((kind) => (isUnknownGroup(cal, kind, entry[kind]) ? UNKNOWN_GROUP(kind, entry[kind]) : entry[kind])),
    displayName(cal.name),
    missing === undefined ? undefined : MISSING_HEADING(missing),
  ];
  return {
    text: `${entry.name ?? displayName(cal.name)}: ${date}`,
    tooltip: details.filter((line) => line !== undefined).join("\n"),
    color: look?.color,
    icon: isKnownIcon(look?.icon) ? look.icon : isSession(entry) ? SESSION_ICON : undefined,
    invalid: false,
    warning: isUnknown || missing !== undefined,
  };
}

function openForm(
  plugin: CustomCalendarsPlugin,
  context: PropertyContext,
  raw: unknown,
  save: (event: Record<string, unknown>) => void,
): void {
  const { app, settings, state } = plugin;
  const parsed = raw === undefined ? undefined : parseEntry(raw);
  const entry = typeof parsed === "string" ? undefined : parsed;
  const owner = entry === undefined ? undefined : calendarOfEvent(settings, entry.calendar);
  const calendar = owner ?? state.getActiveCalendar(settings);
  if (calendar === undefined || calendarProblems(settings, calendar).length > 0) return;
  new EventModal(app, {
    settings,
    calendar,
    date: state.getSelected(calendar),
    dateIn: (other) => state.getSelected(other),
    note: app.vault.getFileByPath(context.sourcePath),
    // A date from a calendar that does not exist cannot be converted, so the form starts from the selected day.
    // An event without a calendar keeps its date, only the calendar has to be chosen.
    ...(entry === undefined || (owner === undefined && entry.calendar !== undefined) ? {} : { entry }),
    onSubmit: (changed) => save(eventToYaml(changed, raw)),
  }).open();
}
