import { type App, Notice, type TFile } from "obsidian";

/** Changes several notes one after another and tells the user how it went. A note that cannot be changed does not stop the rest. */
export async function updateNotes(app: App, files: TFile[], update: (file: TFile) => Promise<void>): Promise<void> {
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
