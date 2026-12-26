import { AbstractInputSuggest, type App } from "obsidian";

export interface TextSuggestion {
  text: string;
  /** A short note at the end of the line. It is not written into the field. */
  detail?: string;
}

/** Suggests texts in a field where anything else can be typed too. An empty field offers all of them as soon as it gets the cursor. */
export class TextSuggest extends AbstractInputSuggest<TextSuggestion> {
  /** The form puts the cursor into a field by itself. A text that is already filled in needs suggestions only when it is edited. */
  private isEdited = false;

  constructor(
    app: App,
    inputEl: HTMLInputElement,
    /**
     * Asked again every time, because the note that they come from may change while the form is open.
     * It must not be called "suggestions": Obsidian has a hidden field of that name in this class.
     */
    private readonly findTexts: () => TextSuggestion[],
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

  protected override getSuggestions(query: string): TextSuggestion[] {
    const typed = query.trim().toLowerCase();
    if (typed !== "" && !this.isEdited) return [];
    return this.findTexts().filter(({ text }) => text.toLowerCase().includes(typed) && text !== query);
  }

  override renderSuggestion({ text, detail }: TextSuggestion, el: HTMLElement): void {
    if (detail === undefined) {
      el.setText(text);
      return;
    }
    // Classes of Obsidian, so that it looks like its own suggestions of headings in a link.
    el.addClass("mod-complex");
    el.createDiv({ cls: "suggestion-content" }).createDiv({ cls: "suggestion-title", text });
    el.createDiv({ cls: "suggestion-aux" }).createSpan({ cls: "suggestion-flair", text: detail });
  }

  override selectSuggestion({ text }: TextSuggestion): void {
    this.setValue(text);
    this.onChoose(text);
    this.close();
  }
}
