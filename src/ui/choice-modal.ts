import { type App, FuzzySuggestModal } from "obsidian";

/** `value` may be undefined, for example for "No campaign". */
export interface Choice<T> {
  text: string;
  value: T;
}

/** A window with a short list. Typing filters it, Enter chooses. */
export class ChoiceModal<T> extends FuzzySuggestModal<Choice<T>> {
  constructor(
    app: App,
    placeholder: string,
    private readonly choices: Choice<T>[],
    private readonly onChoose: (value: T) => void,
  ) {
    super(app);
    this.setPlaceholder(placeholder);
  }

  override getItems(): Choice<T>[] {
    return this.choices;
  }

  override getItemText({ text }: Choice<T>): string {
    return text;
  }

  override onChooseItem({ value }: Choice<T>): void {
    this.onChoose(value);
  }
}
