import { AbstractInputSuggest, type App, type TFile, parseFrontMatterAliases } from "obsidian";

/** Suggests aliases of a note in a text field. An empty field offers all of them as soon as it gets the cursor. */
export class AliasSuggest extends AbstractInputSuggest<string> {
  /** The form puts the cursor into the field by itself. A name that is already filled in needs suggestions only when it is edited. */
  private isEdited = false;

  constructor(
    app: App,
    inputEl: HTMLInputElement,
    /** The note may change while the form is open. */
    private readonly note: () => TFile | undefined,
    private readonly onChoose: (alias: string) => void,
  ) {
    super(app, inputEl);
    // Typing, pasting and deleting. This event comes before the one that makes Obsidian ask for suggestions.
    inputEl.addEventListener("beforeinput", () => {
      this.isEdited = true;
    });
    inputEl.addEventListener("click", () => {
      this.isEdited = true;
      inputEl.dispatchEvent(new Event("input")); // makes Obsidian ask for suggestions, otherwise it waits for typing
    });
  }

  protected override getSuggestions(query: string): string[] {
    const note = this.note();
    if (note === undefined || (query.trim() !== "" && !this.isEdited)) return [];
    const aliases = parseFrontMatterAliases(this.app.metadataCache.getFileCache(note)?.frontmatter) ?? [];
    const text = query.trim().toLowerCase();
    return aliases.filter((alias) => alias.toLowerCase().includes(text) && alias !== query);
  }

  override renderSuggestion(alias: string, el: HTMLElement): void {
    el.setText(alias);
  }

  override selectSuggestion(alias: string): void {
    this.setValue(alias);
    this.onChoose(alias);
    this.close();
  }
}
