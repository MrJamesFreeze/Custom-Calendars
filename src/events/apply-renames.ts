import type { App } from "obsidian";
import type { CustomCalendarsSettings } from "../settings/data";
import { type NameSnapshot, findRenames, hasRenames, renamedEntries } from "../settings/renames";
import { ConfirmModal } from "../ui/confirm-modal";
import { readEventProperty, replaceEvents } from "./note-events";
import { updateNotes } from "./update-notes";

/** After the settings close: when a calendar or a category was renamed, offers to update the notes. */
export function offerRenames(app: App, settings: CustomCalendarsSettings, before: NameSnapshot): void {
  const renames = findRenames(before, settings);
  if (!hasRenames(renames)) return;
  const { eventProperty } = settings;
  const files = app.vault
    .getMarkdownFiles()
    .filter((file) => renamedEntries(settings, renames, readEventProperty(app, file, eventProperty)).length > 0);
  if (files.length === 0) return;

  const all = [...renames.calendars, ...[...renames.categories.values()].flat()];
  const list = all.map(({ from, to }) => `"${from}" is now "${to}".`).join(" ");
  const notes = files.length === 1 ? "1 note still uses" : `${files.length} notes still use`;
  const names = all.length === 1 ? "the old name" : "the old names";
  new ConfirmModal(
    app,
    "Update event notes",
    `${list} ${notes} ${names}. Without an update, those events lose their calendar or category.`,
    "Update notes",
    () => void updateNotes(app, files, (file) =>
      replaceEvents(app, file, eventProperty, (raw) => renamedEntries(settings, renames, raw)),
    ),
    false,
  ).open();
}
