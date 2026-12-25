import { type App, Notice, type TFile } from "obsidian";
import type { CustomCalendarsSettings } from "../settings/data";
import { type NameSnapshot, findRenames, hasRenames, renamedEntries } from "../settings/renames";
import { ConfirmModal } from "../ui/confirm-modal";
import { readEventProperty, replaceEvents } from "./note-events";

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

async function updateNotes(app: App, files: TFile[], update: (file: TFile) => Promise<void>): Promise<void> {
  const failed: string[] = [];
  for (const file of files) {
    try {
      await update(file);
    } catch {
      failed.push(file.path); // typically a note with broken YAML
    }
  }
  const done = files.length - failed.length;
  const summary = done === 1 ? "Updated 1 note." : `Updated ${done} notes.`;
  new Notice(failed.length === 0 ? summary : `${summary} Could not update: ${failed.join(", ")}`, failed.length === 0 ? 4000 : 0);
}
