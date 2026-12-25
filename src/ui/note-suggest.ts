import { AbstractInputSuggest, type App, type TFile, prepareFuzzySearch } from "obsidian";

const LIMIT = 20;

/** Suggests existing notes in a text field. */
export class NoteSuggest extends AbstractInputSuggest<TFile> {
  constructor(
    app: App,
    inputEl: HTMLInputElement,
    private readonly onChoose: (file: TFile) => void,
  ) {
    super(app, inputEl);
  }

  protected override getSuggestions(query: string): TFile[] {
    if (query.trim() === "") return [];
    const search = prepareFuzzySearch(query);
    return this.app.vault
      .getMarkdownFiles()
      .map((file) => ({ file, score: search(file.basename)?.score ?? search(file.path)?.score }))
      .filter((match): match is { file: TFile; score: number } => match.score !== undefined)
      .sort((a, b) => b.score - a.score)
      .slice(0, LIMIT)
      .map((match) => match.file);
  }

  override renderSuggestion(file: TFile, el: HTMLElement): void {
    el.createDiv({ text: file.basename });
    if (file.parent !== null && !file.parent.isRoot()) {
      el.createDiv({ cls: "custom-calendars-suggest-path", text: file.parent.path });
    }
  }

  override selectSuggestion(file: TFile): void {
    this.setValue(file.basename);
    this.onChoose(file);
    this.close();
  }
}
