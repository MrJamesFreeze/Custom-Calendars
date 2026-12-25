import type { App } from "obsidian";
import type { CalendarEntry, CustomCalendarsSettings } from "../settings/data";
import { withoutCategory } from "../settings/renames";
import { ConfirmModal } from "../ui/confirm-modal";
import { readEventProperty, replaceEvents } from "./note-events";
import { updateNotes } from "./update-notes";

/** After a confirmation, removes a category from all events of the calendar in all notes. The events stay. */
export function offerCategoryRemoval(app: App, settings: CustomCalendarsSettings, calendar: CalendarEntry, category: string): void {
  const { eventProperty } = settings;
  const affected = app.vault
    .getMarkdownFiles()
    .map((file) => ({ file, count: withoutCategory(settings, calendar, category, readEventProperty(app, file, eventProperty)).length }))
    .filter(({ count }) => count > 0);
  const events = affected.reduce((sum, { count }) => sum + count, 0);
  if (events === 0) return;

  const what = `${events === 1 ? "1 event" : `${events} events`} in ${affected.length === 1 ? "1 note" : `${affected.length} notes`}`;
  new ConfirmModal(
    app,
    "Remove category from notes",
    `Remove the category "${category}" from ${what}? The events stay, only without a category.`,
    "Remove",
    () =>
      void updateNotes(app, affected.map(({ file }) => file), (file) =>
        replaceEvents(app, file, eventProperty, (raw) => withoutCategory(settings, calendar, category, raw)),
      ),
  ).open();
}
