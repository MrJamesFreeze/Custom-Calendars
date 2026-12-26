import { type App, type HeadingCache, Keymap, MarkdownView, type TFile, resolveSubpath, stripHeading, stripHeadingForLink } from "obsidian";
import { headingAt } from "../core/heading-at";

// Opening the note of an event, if it has one, at its heading.

export const MISSING_HEADING = (heading: string): string => `This note has no heading "${heading}"`;

const subpath = (heading: string): string => `#${stripHeadingForLink(heading)}`;

/** Obsidian itself looks for the heading, so it is found exactly when a link to it would work. */
export function hasHeading(app: App, file: TFile, heading: string): boolean {
  const cache = app.metadataCache.getFileCache(file);
  return cache !== null && resolveSubpath(cache, subpath(heading)) !== null;
}

/** Headings in the order of the note, each name only once: a link always leads to the first one. */
export function headingsOf(app: App, file: TFile): HeadingCache[] {
  const headings = new Map<string, HeadingCache>();
  for (const heading of app.metadataCache.getFileCache(file)?.headings ?? []) {
    const key = stripHeading(heading.heading).toLowerCase();
    if (key.trim() !== "" && !headings.has(key)) headings.set(key, heading);
  }
  return [...headings.values()];
}

/** The heading above the cursor, when the note is just being edited. */
export function headingAtCursor(app: App, file: TFile): string | undefined {
  const view = app.workspace.getActiveViewOfType(MarkdownView);
  // While reading, there is no cursor. The editor would return the place where it was the last time.
  if (view?.file !== file || view.getMode() !== "source") return undefined;
  return headingAt(view.editor.getValue().split("\n"), view.editor.getCursor().line);
}

/** Text of a link to the note. A heading that is no longer in it is left out, the note then opens at the beginning. */
export function noteLink(app: App, file: TFile, heading?: string): string {
  return heading !== undefined && hasHeading(app, file, heading) ? file.path + subpath(heading) : file.path;
}

/** With Ctrl or the middle button, the note opens in a new tab. */
export function openNote(app: App, evt: MouseEvent | KeyboardEvent, file: TFile, heading?: string): void {
  void app.workspace.openLinkText(noteLink(app, file, heading), "", Keymap.isModEvent(evt));
}
