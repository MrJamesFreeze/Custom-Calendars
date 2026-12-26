import { type App, Keymap, type TFile, resolveSubpath, stripHeading, stripHeadingForLink } from "obsidian";

// Opening the note of an event, if it has one, at its heading.

export const MISSING_HEADING = (heading: string): string => `This note has no heading "${heading}"`;

const subpath = (heading: string): string => `#${stripHeadingForLink(heading)}`;

/** Obsidian itself looks for the heading, so it is found exactly when a link to it would work. */
export function hasHeading(app: App, file: TFile, heading: string): boolean {
  const cache = app.metadataCache.getFileCache(file);
  return cache !== null && resolveSubpath(cache, subpath(heading)) !== null;
}

/** Headings of the note, each name only once: a link always leads to the first one. */
export function headingsOf(app: App, file: TFile): string[] {
  const headings = new Map<string, string>();
  for (const { heading } of app.metadataCache.getFileCache(file)?.headings ?? []) {
    const key = stripHeading(heading).toLowerCase();
    if (key.trim() !== "" && !headings.has(key)) headings.set(key, heading);
  }
  return [...headings.values()];
}

/** Text of a link to the note. A heading that is no longer in it is left out, the note then opens at the beginning. */
export function noteLink(app: App, file: TFile, heading?: string): string {
  return heading !== undefined && hasHeading(app, file, heading) ? file.path + subpath(heading) : file.path;
}

/** With Ctrl or the middle button, the note opens in a new tab. */
export function openNote(app: App, evt: MouseEvent | KeyboardEvent, file: TFile, heading?: string): void {
  void app.workspace.openLinkText(noteLink(app, file, heading), "", Keymap.isModEvent(evt));
}
