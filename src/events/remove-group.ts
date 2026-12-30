import type { App } from "obsidian";
import type { GroupKind } from "../core/groups";
import type { CalendarEntry, CustomCalendarsSettings } from "../settings/data";
import { withoutGroup } from "../settings/renames";
import { ConfirmModal } from "../ui/confirm-modal";
import { readEventProperty, replaceEvents } from "./note-events";
import { updateNotes } from "./update-notes";

/** After a confirmation, removes a category or a campaign from all events of the calendar in all notes. The events stay. */
export function offerGroupRemoval(
  app: App,
  settings: CustomCalendarsSettings,
  calendar: CalendarEntry,
  kind: GroupKind,
  name: string,
): void {
  const { eventProperty } = settings;
  const affected = app.vault
    .getMarkdownFiles()
    .map((file) => ({ file, count: withoutGroup(settings, calendar, kind, name, readEventProperty(app, file, eventProperty)).length }))
    .filter(({ count }) => count > 0);
  const events = affected.reduce((sum, { count }) => sum + count, 0);
  if (events === 0) return;

  const what = `${events === 1 ? "1 event" : `${events} events`} in ${affected.length === 1 ? "1 note" : `${affected.length} notes`}`;
  new ConfirmModal(
    app,
    `Remove ${kind} from notes`,
    `Remove the ${kind} "${name}" from ${what}? The events stay, only without a ${kind}.`,
    "Remove",
    () =>
      void updateNotes(app, affected.map(({ file }) => file), (file) =>
        replaceEvents(app, file, eventProperty, (raw) => withoutGroup(settings, calendar, kind, name, raw)),
      ),
  ).open();
}
