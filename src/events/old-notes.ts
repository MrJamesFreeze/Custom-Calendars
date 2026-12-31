import { type App, Notice, type TFile } from "obsidian";
import { convertOldEvent } from "../core/old-events";
import { rawEvents } from "../core/event-parsing";
import type CustomCalendarsPlugin from "../main";
import { ConfirmModal } from "../ui/confirm-modal";
import { convertOldEvents, readEventProperty } from "./note-events";
import { updateNotes } from "./update-notes";

// Notes with events written by an older version of the plugin. They belong to the user, so nothing changes without asking.

const isOld = (app: App, file: TFile, property: string): boolean =>
  rawEvents(readEventProperty(app, file, property)).some((raw) => convertOldEvent(raw) !== undefined);

/**
 * After an update of the plugin, offers to convert the notes. When the user refuses, it asks again the next time Obsidian
 * starts, because the plugin does not understand the old events. Once there are none, it stops looking for them.
 */
export function offerAfterUpdate(plugin: CustomCalendarsPlugin): void {
  const { metadataCache } = plugin.app;
  if (!plugin.settings.oldNotes || offer(plugin)) return;
  // When Obsidian starts, it may not know yet about notes that have changed while it was closed. So finding nothing counts
  // only after it has read all of them.
  const read = metadataCache.on("resolved", () => {
    metadataCache.offref(read);
    if (offer(plugin)) return;
    plugin.settings.oldNotes = false;
    plugin.requestSave();
  });
  plugin.registerEvent(read);
}

/** For notes that come later, for example from a backup or from another vault. */
export function addOldNotesCommand(plugin: CustomCalendarsPlugin): void {
  plugin.addCommand({
    id: "update-old-events",
    name: "Update events from older versions",
    callback: () => {
      if (!offer(plugin)) new Notice("All events in your notes are up to date.");
    },
  });
}

/** Returns false when there is nothing to convert. */
function offer({ app, settings }: CustomCalendarsPlugin): boolean {
  const { eventProperty } = settings;
  const find = (): TFile[] => app.vault.getMarkdownFiles().filter((file) => isOld(app, file, eventProperty));
  const count = find().length;
  if (count === 0) return false;
  const notes = count === 1 ? "1 note has" : `${count} notes have`;
  new ConfirmModal(
    app,
    "Update event notes",
    `Campaigns are now called stories, and events in notes have "story" in place of "campaign". ${notes} events from an older version. Without an update, those events are not sessions of any story.`,
    "Update notes",
    // Looks again, because Obsidian may have read more notes since the window opened.
    () => void updateNotes(app, find(), (file) => convertOldEvents(app, file, eventProperty)),
    false,
    true,
  ).open();
  return true;
}
