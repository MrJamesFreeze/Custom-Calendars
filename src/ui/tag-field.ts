import { AbstractInputSuggest, type App, type Setting, getAllTags, setIcon } from "obsidian";
import { parseTags, uniqueTags } from "../core/tags";

// Several tags in one field. It has the classes of Obsidian and works like the property with tags in a note:
// Enter, Tab, a comma or a space finishes a tag, and Backspace in the empty field removes the last one.

const NAME_ID = "custom-calendars-tags-name";
const isSame = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export function tagField(app: App, setting: Setting, value: readonly string[], apply: (tags: string[]) => void): void {
  let tags = [...value];
  setting.settingEl.addClass("custom-calendars-tags");
  setting.nameEl.id = NAME_ID; // not aria-label, Obsidian would make a tooltip of it
  const box = setting.controlEl.createDiv({ cls: "multi-select-container" });
  const input = box.createDiv({
    cls: "multi-select-input",
    attr: { contenteditable: "true", role: "textbox", tabindex: "0", autocapitalize: "none", "aria-labelledby": NAME_ID },
  });

  const draw = (): void => {
    box.querySelectorAll(".multi-select-pill").forEach((pill) => pill.remove());
    for (const tag of tags) {
      const pill = box.createDiv({ cls: "multi-select-pill" });
      pill.createDiv({ cls: "multi-select-pill-content", text: tag });
      const remove = pill.createDiv({ cls: "multi-select-pill-remove-button", attr: { role: "button", "aria-label": "Remove" } });
      setIcon(remove, "x");
      remove.addEventListener("click", () => change(tags.filter((other) => other !== tag)));
      input.before(pill); // the field itself stays in place, so it does not lose the cursor
    }
  };
  const change = (changed: string[]): void => {
    tags = changed;
    draw();
    apply(tags);
  };
  /** Turns the typed text into tags. The ones that are already there are left out. */
  const finish = (text: string): void => {
    input.empty();
    const added = parseTags(text).filter((tag, i, all) => ![...tags, ...all.slice(0, i)].some((other) => isSame(other, tag)));
    if (added.length > 0) change([...tags, ...added]);
  };

  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault(); // no new line
      finish(input.textContent);
    } else if (event.key === "Tab") {
      finish(input.textContent);
    } else if (event.key === "Backspace" && input.textContent === "" && tags.length > 0) {
      change(tags.slice(0, -1));
    }
  });
  // Not keydown: this works for pasted text and for keyboards on phones too.
  input.addEventListener("input", () => {
    if (/[\s,]/.test(input.textContent)) finish(input.textContent);
  });
  input.addEventListener("blur", () => finish(input.textContent));
  box.addEventListener("click", (event) => {
    if (event.target === box) input.focus();
  });
  new TagSuggest(app, input, () => tags, finish);
  draw();
}

/** Suggests tags from the vault that are not in the field yet. */
class TagSuggest extends AbstractInputSuggest<string> {
  constructor(
    app: App,
    inputEl: HTMLDivElement,
    private readonly chosen: () => string[],
    private readonly onChoose: (tag: string) => void,
  ) {
    super(app, inputEl);
  }

  protected override getSuggestions(query: string): string[] {
    const typed = parseTags(query)[0] ?? "";
    const free = tagsInVault(this.app).filter((tag) => !this.chosen().some((other) => isSame(other, tag)));
    const matching = free.filter((tag) => tag.toLowerCase().includes(typed.toLowerCase()));
    if (typed === "") return matching;
    // Enter takes the first one, so what is typed whole must not be behind a longer tag. A new tag is offered at the end.
    const exact = matching.filter((tag) => isSame(tag, typed));
    return exact.length > 0 ? [...exact, ...matching.filter((tag) => !isSame(tag, typed))] : [...matching, typed];
  }

  override renderSuggestion(tag: string, el: HTMLElement): void {
    el.setText(tag);
  }

  override selectSuggestion(tag: string): void {
    this.onChoose(tag);
    this.close();
  }
}

function tagsInVault({ metadataCache, vault }: App): string[] {
  return uniqueTags(
    vault.getMarkdownFiles().flatMap((file) => {
      const metadata = metadataCache.getFileCache(file);
      return metadata === null ? [] : (getAllTags(metadata) ?? []);
    }),
  );
}
