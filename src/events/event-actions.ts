import { type Menu, Notice, Keymap, type TFile } from "obsidian";
import type { CalDate, EventEntry } from "../core/types";
import type CustomCalendarsPlugin from "../main";
import { type CalendarEntry, calendarProblems } from "../settings/data";
import { ConfirmModal } from "../ui/confirm-modal";
import type { CalendarEvent } from "./collect-events";
import { EventModal } from "./event-modal";
import { addEvent, createEventNote, removeEvent, updateEvent } from "./note-events";

// What can be done with an event: add, edit, delete. Used by both views, the commands and the property in a note.

export interface AddEventOptions {
  calendar?: CalendarEntry | undefined;
  date?: CalDate;
  /** A note given in advance (the command for the open note). */
  file?: TFile;
  /** Custom way to create the note. The calendar in Bases uses it to make sure that the note passes the filter of the base. */
  createNote?: (name: string, entry: EventEntry) => Promise<void>;
}

export function openAddEvent(plugin: CustomCalendarsPlugin, options: AddEventOptions = {}): void {
  const { app, settings, state } = plugin;
  const calendar = options.calendar ?? state.getActiveCalendar(settings);
  if (calendar === undefined || calendarProblems(settings, calendar).length > 0) {
    new Notice("Create a calendar in the plugin settings first, or fix the one that needs attention.");
    return;
  }
  new EventModal(app, {
    settings,
    calendar,
    date: options.date ?? state.getSelected(calendar),
    dateIn: (other) => state.getSelected(other),
    ...(options.file === undefined ? {} : { noteName: options.file.basename }),
    onSubmit: async (entry, target) => {
      if (options.file !== undefined) {
        await addEvent(app, options.file, settings.eventProperty, entry);
      } else if (target !== undefined && "file" in target) {
        await addEvent(app, target.file, settings.eventProperty, entry);
      } else if (target !== undefined && options.createNote !== undefined) {
        await options.createNote(target.newNote, entry);
      } else if (target !== undefined) {
        await addEvent(app, await createEventNote(app, settings, target.newNote), settings.eventProperty, entry);
      }
    },
  }).open();
}

export function openEditEvent(plugin: CustomCalendarsPlugin, calendar: CalendarEntry, event: CalendarEvent): void {
  const { app, settings, state } = plugin;
  new EventModal(app, {
    settings,
    calendar,
    date: event.entry.date,
    dateIn: (other) => state.getSelected(other),
    entry: event.entry,
    noteName: event.file.basename,
    onSubmit: (entry) => updateEvent(app, event.file, settings.eventProperty, event.index, event.entry, entry),
  }).open();
}

function confirmDelete(plugin: CustomCalendarsPlugin, event: CalendarEvent): void {
  const remove = async (): Promise<void> => {
    try {
      await removeEvent(plugin.app, event.file, plugin.settings.eventProperty, event.index, event.entry);
    } catch (error) {
      new Notice(error instanceof Error ? error.message : String(error));
    }
  };
  new ConfirmModal(
    plugin.app,
    "Delete event",
    `Delete the event "${event.name}"? The note "${event.file.basename}" stays, only the event is removed from it.`,
    "Delete",
    () => void remove(),
  ).open();
}

/** Menu items for one event. */
export function addEventMenuItems(menu: Menu, plugin: CustomCalendarsPlugin, calendar: CalendarEntry, event: CalendarEvent): void {
  menu.addItem((item) =>
    item
      .setTitle("Open note")
      .setIcon("file-text")
      .onClick((evt) => void plugin.app.workspace.openLinkText(event.file.path, "", Keymap.isModEvent(evt))),
  );
  menu.addItem((item) =>
    item
      .setTitle("Edit event")
      .setIcon("pencil")
      .onClick(() => openEditEvent(plugin, calendar, event)),
  );
  menu.addItem((item) =>
    item
      .setTitle("Delete event")
      .setIcon("trash-2")
      .setWarning(true)
      .onClick(() => confirmDelete(plugin, event)),
  );
}
