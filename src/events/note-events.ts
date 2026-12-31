import { type App, TFile, normalizePath, parseFrontMatterEntry } from "obsidian";
import { eventToYaml } from "../core/event-format";
import { parseEntry, rawEvents } from "../core/event-parsing";
import { convertOldEvent } from "../core/old-events";
import type { EventEntry } from "../core/types";
import type { CustomCalendarsSettings } from "../settings/data";

// Writes events to notes. Everything goes through processFrontMatter: Obsidian reads the note, hands over the frontmatter
// to be changed and writes it, so the note cannot change in the meantime.

type Frontmatter = Record<string, unknown>;

/** The property may be written with different letter case in the note ("Event"). The key that is already there is used. */
function propertyKey(frontmatter: Frontmatter, property: string): string {
  return Object.keys(frontmatter).find((key) => key.toLowerCase() === property.toLowerCase()) ?? property;
}

async function editEvents(app: App, file: TFile, property: string, edit: (events: unknown[]) => void): Promise<void> {
  await app.fileManager.processFrontMatter(file, (frontmatter: Frontmatter) => {
    const key = propertyKey(frontmatter, property);
    const events = [...rawEvents(frontmatter[key])];
    edit(events);
    if (events.length > 0) frontmatter[key] = events;
    else delete frontmatter[key];
  });
}

/**
 * Checks that the entry at the given position is still the one the user saw. The note may have changed between opening
 * the form and saving it (sync, manual edit), and a different event would be overwritten.
 */
function assertUnchanged(events: unknown[], index: number, expected: EventEntry): void {
  const current = parseEntry(events[index]);
  if (JSON.stringify(current) !== JSON.stringify(expected)) {
    throw new Error("The event was changed in the note in the meantime. Nothing was saved.");
  }
}

export async function addEvent(app: App, file: TFile, property: string, entry: EventEntry): Promise<void> {
  await editEvents(app, file, property, (events) => events.push(eventToYaml(entry)));
}

export async function updateEvent(
  app: App,
  file: TFile,
  property: string,
  index: number,
  before: EventEntry,
  after: EventEntry,
): Promise<void> {
  await editEvents(app, file, property, (events) => {
    assertUnchanged(events, index, before);
    events[index] = eventToYaml(after, events[index]);
  });
}

export async function removeEvent(app: App, file: TFile, property: string, index: number, before: EventEntry): Promise<void> {
  await editEvents(app, file, property, (events) => {
    assertUnchanged(events, index, before);
    events.splice(index, 1);
  });
}

/** Rewrites several entries of one note at once (after a calendar is renamed). */
export async function replaceEvents(
  app: App,
  file: TFile,
  property: string,
  find: (raw: unknown) => { index: number; entry: EventEntry }[],
): Promise<void> {
  await editEvents(app, file, property, (events) => {
    for (const { index, entry } of find(events)) events[index] = eventToYaml(entry, events[index]);
  });
}

/** Converts events written by an older version of the plugin. */
export async function convertOldEvents(app: App, file: TFile, property: string): Promise<void> {
  await editEvents(app, file, property, (events) => {
    events.forEach((raw, index) => {
      events[index] = convertOldEvent(raw) ?? raw;
    });
  });
}

export function readEventProperty(app: App, file: TFile, property: string): unknown {
  const frontmatter: unknown = app.metadataCache.getFileCache(file)?.frontmatter;
  return frontmatter === undefined ? undefined : parseFrontMatterEntry(frontmatter, property);
}

// ---------- New notes ----------

/** Characters that cannot be used in the name of a note or that break links. */
const FORBIDDEN = /[\\/:*?"<>|#^[\]]/;

/** Returns a problem with the name of a new note, or undefined. */
export function noteNameProblem(name: string): string | undefined {
  if (name.trim() === "") return "Enter a note name.";
  if (FORBIDDEN.test(name)) return 'A note name cannot contain \\ / : * ? " < > | # ^ [ ]';
  if (name.trim().startsWith(".")) return "A note name cannot start with a dot.";
  return undefined;
}

/** Creates a note in the folder from the plugin settings; when a note of that name already exists there, returns it. */
export async function createEventNote(app: App, settings: CustomCalendarsSettings, name: string): Promise<TFile> {
  let folder = settings.eventFolder.trim() === "" ? app.fileManager.getNewFileParent("").path : settings.eventFolder;
  folder = normalizePath(folder);
  if (folder !== "/" && app.vault.getFolderByPath(folder) === null) await app.vault.createFolder(folder);
  const path = normalizePath(`${folder}/${name.trim()}.md`);
  const existing = app.vault.getAbstractFileByPath(path);
  return existing instanceof TFile ? existing : app.vault.create(path, "");
}
