import { type App, Notice, Platform } from "obsidian";

/**
 * Gives the user a text file. A computer saves it the way a browser saves downloads.
 * The mobile app has no downloads, so there the file goes to the main folder of the vault.
 * `parent` is any element of the window that the user is in.
 */
export async function saveFile(app: App, parent: HTMLElement, name: string, text: string): Promise<void> {
  if (Platform.isMobileApp) {
    const path = freePath(app, name);
    await app.vault.create(path, text);
    new Notice(`Saved to your vault as ${path}.`);
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  // Not in the element itself, which could take the click on the link for a click of the user.
  const link = parent.ownerDocument.body.createEl("a", { href: url, attr: { download: name } });
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000); // the saving only starts now
}

/** Asks the user for a JSON file and passes on its text. Nothing happens when they change their mind. */
export function chooseFile(parent: HTMLElement, onText: (text: string) => void): void {
  const input = parent.ownerDocument.body.createEl("input", {
    type: "file",
    cls: "custom-calendars-hidden",
    attr: { accept: ".json,application/json" },
  });
  const read = async (): Promise<void> => {
    const file = input.files?.[0];
    input.remove();
    if (file !== undefined) onText(await file.text());
  };
  input.addEventListener("change", () => void read());
  input.addEventListener("cancel", () => input.remove());
  input.click();
}

/** "Greyhawk.json", or "Greyhawk 2.json" when it already exists. */
function freePath(app: App, name: string): string {
  const dot = name.lastIndexOf(".");
  let path = name;
  for (let n = 2; app.vault.getAbstractFileByPath(path) !== null; n++) path = `${name.slice(0, dot)} ${n}${name.slice(dot)}`;
  return path;
}
