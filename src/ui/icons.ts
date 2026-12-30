import { type App, ExtraButtonComponent, type FuzzyMatch, FuzzySuggestModal, type Setting, getIcon, getIconIds } from "obsidian";
import { capitalize } from "../core/names";
import { type FieldOptions, createField } from "./fields";

// Icons that the user chooses. Only the ones built into Obsidian are offered: those of other plugins would disappear with them.

/** Obsidian calls its own icons "lucide-swords", but "swords" works everywhere too and reads better in a file. */
const BUILT_IN = "lucide-";

/** For sessions of a campaign without an icon of its own. */
export const SESSION_ICON = "dices";

/** Is it an icon that this version of Obsidian has? A calendar may come from a newer one. */
export const isKnownIcon = (icon: string | undefined): icon is string => icon !== undefined && getIcon(icon) !== null;

/** Draws the icon, or nothing when there is none. */
export function drawIcon(parent: HTMLElement, icon: string | undefined): void {
  const svg = icon === undefined ? null : getIcon(icon);
  if (svg !== null) parent.createSpan({ cls: "custom-calendars-icon" }).append(svg);
}

/** An empty text stands for no icon. */
const NO_ICON = "";

/** A window with a list of icons. Typing filters it, Enter chooses. */
export class IconModal extends FuzzySuggestModal<string> {
  constructor(
    app: App,
    private readonly onChoose: (icon: string | undefined) => void,
  ) {
    super(app);
    this.setPlaceholder("Search for an icon, such as swords or crown");
  }

  override getItems(): string[] {
    const icons = getIconIds().flatMap((id) => (id.startsWith(BUILT_IN) ? [id.slice(BUILT_IN.length)] : []));
    return [NO_ICON, ...icons.sort((a, b) => a.localeCompare(b))];
  }

  override getItemText(icon: string): string {
    return icon === NO_ICON ? "No icon" : capitalize(icon.replaceAll("-", " "));
  }

  override renderSuggestion(match: FuzzyMatch<string>, el: HTMLElement): void {
    el.addClass("custom-calendars-icon-suggestion");
    drawIcon(el, match.item === NO_ICON ? "ban" : match.item);
    super.renderSuggestion(match, el.createSpan());
  }

  override onChooseItem(icon: string): void {
    this.onChoose(icon === NO_ICON ? undefined : icon);
  }
}

/** A button with the chosen icon. It opens the window with all of them. */
export function iconField(
  app: App,
  setting: Setting,
  options: FieldOptions,
  value: string | undefined,
  apply: (icon: string | undefined) => void,
): void {
  const button = new ExtraButtonComponent(createField(setting, options).createDiv({ cls: "custom-calendars-cell" }));
  const show = (icon: string | undefined): void => {
    const isChosen = isKnownIcon(icon);
    button.setIcon(isChosen ? icon : "image-plus").setTooltip(isChosen ? "Change icon" : "Choose icon");
    button.extraSettingsEl.toggleClass("custom-calendars-no-icon", !isChosen);
  };
  show(value);
  button.onClick(() =>
    new IconModal(app, (icon) => {
      show(icon);
      apply(icon);
    }).open(),
  );
}
