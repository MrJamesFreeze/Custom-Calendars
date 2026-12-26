import { AbstractInputSuggest, type App } from "obsidian";

/** Suggests texts in a field where anything else can be typed too. An empty field offers all of them as soon as it gets the cursor. */
export class TextSuggest extends AbstractInputSuggest<string> {
  /** The form puts the cursor into a field by itself. A text that is already filled in needs suggestions only when it is edited. */
  private isEdited = false;

  constructor(
    app: App,
    inputEl: HTMLInputElement,
    /** Asked again every time, because the note that they come from may change while the form is open. */
    private readonly texts: () => string[],
    private readonly onChoose: (text: string) => void,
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
    const typed = query.trim().toLowerCase();
    if (typed !== "" && !this.isEdited) return [];
    return this.texts().filter((text) => text.toLowerCase().includes(typed) && text !== query);
  }

  override renderSuggestion(text: string, el: HTMLElement): void {
    el.setText(text);
  }

  override selectSuggestion(text: string): void {
    this.setValue(text);
    this.onChoose(text);
    this.close();
  }
}
