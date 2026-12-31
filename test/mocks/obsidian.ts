// A minimal replacement of the "obsidian" module for tests in jsdom. It does nothing extra: only what the settings tab needs,
// and it records the rows and controls that were created, so that a test can find them and "click" them.
// It is only a quick check that the tab is drawn and that edits change the data. The real look and behavior can only be verified in Obsidian.

type ElOptions = { text?: string; cls?: string; value?: string };

function installDomHelpers(): void {
  const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
  proto.empty = function (this: HTMLElement) {
    this.replaceChildren();
  };
  proto.createEl = function (this: HTMLElement, tag: string, options: ElOptions = {}) {
    const el = document.createElement(tag);
    if (options.text !== undefined) el.textContent = options.text;
    if (options.cls !== undefined) el.className = options.cls;
    if (options.value !== undefined) (el as HTMLInputElement).value = options.value;
    this.appendChild(el);
    return el;
  };
  proto.createSpan = function (this: HTMLElement, options: ElOptions = {}) {
    return (this as unknown as { createEl: (t: string, o: ElOptions) => HTMLElement }).createEl("span", options);
  };
  proto.setText = function (this: HTMLElement, text: string) {
    this.textContent = text;
  };
  proto.createDiv = function (this: HTMLElement, options: ElOptions = {}) {
    return (this as unknown as { createEl: (t: string, o: ElOptions) => HTMLElement }).createEl("div", options);
  };
  /** Only counts, a drawing cannot be checked in jsdom anyway. The type is broader because an SVG element has it too. */
  (Element.prototype as unknown as Record<string, unknown>).createSvg = function (this: Element, tag: string) {
    return this.appendChild(document.createElementNS("http://www.w3.org/2000/svg", tag));
  };
  proto.addClass = function (this: HTMLElement, ...classes: string[]) {
    this.classList.add(...classes);
  };
  proto.addClasses = function (this: HTMLElement, classes: string[]) {
    this.classList.add(...classes);
  };
  proto.toggle = function (this: HTMLElement, show: boolean) {
    this.style.display = show ? "" : "none";
  };
  proto.toggleClass = function (this: HTMLElement, cls: string, on: boolean) {
    this.classList.toggle(cls, on);
  };
  proto.scrollIntoView = () => {}; // jsdom does not have it
  proto.setAttr = function (this: HTMLElement, name: string, value: string) {
    this.setAttribute(name, String(value));
  };
}
installDomHelpers();

export class App {}

export class MarkdownView {}

export class Component {
  registerEvent(): void {}
}

/** Suggestions need a real window, so a test only types into the field. */
export class AbstractInputSuggest {
  constructor(_app: App, _inputEl: HTMLElement) {}
}

export const setIcon = (): void => {};

/** Two icons of Obsidian and one that another plugin added. */
export const getIconIds = (): string[] => ["lucide-swords", "other-plugin", "lucide-chef-hat"];
export const getIcon = (id: string): Element | null =>
  ["swords", "chef-hat"].includes(id.replace(/^lucide-/, "")) ? document.createElementNS("http://www.w3.org/2000/svg", "svg") : null;

export const getAllTags = ({ tags = [] }: { tags?: { tag: string }[] }): string[] => tags.map(({ tag }) => tag);

/** The real one also ignores letter case. */
export const parseFrontMatterEntry = (frontmatter: Record<string, unknown> | null, key: string): unknown => frontmatter?.[key] ?? null;

/** Messages in the corner that are shown right now. */
export const notices = (): string[] => [...document.querySelectorAll(".notice")].map((el) => el.textContent);

export class Notice {
  messageEl = document.createElement("div");
  constructor(message: string, _duration?: number) {
    this.messageEl.className = "notice";
    document.body.appendChild(this.messageEl);
    this.setMessage(message);
  }
  setMessage(message: string): this {
    this.messageEl.textContent = message;
    return this;
  }
  hide(): void {
    this.messageEl.remove();
  }
}

/** Runs once the calls stop. The real one can also run at regular times, which nothing in the tests needs. */
export function debounce(callback: () => void, timeout: number, _resetTimer?: boolean): () => void {
  let timer: number | undefined;
  return () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(callback, timeout);
  };
}
export class TextComponent {
  inputEl = document.createElement("input");
  private handler: ((value: string) => void) | undefined;
  constructor(parent: HTMLElement) {
    parent.appendChild(this.inputEl);
    this.inputEl.addEventListener("input", () => this.handler?.(this.inputEl.value));
  }
  setValue(value: string): this {
    this.inputEl.value = value;
    return this;
  }
  setPlaceholder(value: string): this {
    this.inputEl.placeholder = value;
    return this;
  }
  onChange(handler: (value: string) => void): this {
    this.handler = handler;
    return this;
  }
}

export class DropdownComponent {
  selectEl = document.createElement("select");
  private handler: ((value: string) => void) | undefined;
  constructor(parent: HTMLElement) {
    parent.appendChild(this.selectEl);
    this.selectEl.addEventListener("change", () => this.handler?.(this.selectEl.value));
  }
  addOption(value: string, label: string): this {
    (this.selectEl as unknown as { createEl: (t: string, o: ElOptions) => void }).createEl("option", { text: label, value });
    return this;
  }
  setValue(value: string): this {
    this.selectEl.value = value;
    return this;
  }
  onChange(handler: (value: string) => void): this {
    this.handler = handler;
    return this;
  }
}

export class ToggleComponent {
  value = false;
  disabled = false;
  private handler: ((value: boolean) => void) | undefined;
  constructor(_parent: HTMLElement) {}
  /** Calls the handler too, like the real one. */
  setValue(value: boolean): this {
    if (value !== this.value) this.flip(value);
    return this;
  }
  setDisabled(disabled: boolean): this {
    this.disabled = disabled;
    return this;
  }
  onChange(handler: (value: boolean) => void): this {
    this.handler = handler;
    return this;
  }
  flip(value: boolean): void {
    this.value = value;
    this.handler?.(value);
  }
}

export class ButtonComponent {
  text = "";
  private handler: (() => void) | undefined;
  constructor(_parent: HTMLElement) {}
  setButtonText(text: string): this {
    this.text = text;
    return this;
  }
  setDestructive(): this {
    return this;
  }
  setCta(): this {
    return this;
  }
  onClick(handler: () => void): this {
    this.handler = handler;
    return this;
  }
  click(): void {
    this.handler?.();
  }
}

export class ExtraButtonComponent {
  extraSettingsEl = document.createElement("div");
  icon = "";
  tooltip = "";
  private handler: (() => void) | undefined;
  constructor(parent: HTMLElement) {
    this.extraSettingsEl.className = "clickable-icon";
    parent.appendChild(this.extraSettingsEl);
    this.extraSettingsEl.addEventListener("click", () => this.handler?.());
  }
  setIcon(icon: string): this {
    this.icon = icon;
    return this;
  }
  setTooltip(tooltip: string): this {
    this.tooltip = tooltip;
    this.extraSettingsEl.setAttribute("aria-label", tooltip);
    return this;
  }
  onClick(handler: () => void): this {
    this.handler = handler;
    return this;
  }
  click(): void {
    this.extraSettingsEl.click();
  }
}

export class ColorComponent {
  inputEl = document.createElement("input");
  value = "";
  private handler: ((value: string) => void) | undefined;
  constructor(parent: HTMLElement) {
    this.inputEl.type = "color";
    parent.appendChild(this.inputEl);
  }
  setValue(value: string): this {
    this.value = value;
    return this;
  }
  onChange(handler: (value: string) => void): this {
    this.handler = handler;
    return this;
  }
}

/** All settings rows ever created (a test picks the ones that are currently on the screen). */
export const created: Setting[] = [];

type Callback<T> = (component: T) => unknown;

export class Setting {
  settingEl: HTMLElement;
  controlEl: HTMLElement;
  nameEl = document.createElement("div");
  descEl: HTMLElement;
  nameText = "";
  descText = "";
  isHeading = false;
  components: unknown[] = [];

  constructor(containerEl: HTMLElement) {
    const el = containerEl as unknown as { createDiv: (o: ElOptions) => HTMLElement };
    this.settingEl = el.createDiv({ cls: "setting-item" });
    const inner = this.settingEl as unknown as { createDiv: (o: ElOptions) => HTMLElement };
    this.descEl = inner.createDiv({ cls: "setting-item-description" });
    this.controlEl = inner.createDiv({ cls: "setting-item-control" });
    created.push(this);
  }
  setName(name: string): this {
    this.nameText = name;
    return this;
  }
  setDesc(desc: string): this {
    this.descText = desc;
    return this;
  }
  setHeading(): this {
    this.isHeading = true;
    return this;
  }
  private add<T>(component: T, callback: Callback<T>): this {
    this.components.push(component);
    callback(component);
    return this;
  }
  addText(callback: Callback<TextComponent>): this {
    return this.add(new TextComponent(this.controlEl), callback);
  }
  addDropdown(callback: Callback<DropdownComponent>): this {
    return this.add(new DropdownComponent(this.controlEl), callback);
  }
  /** Tests do not move it, so it only lets itself be set up. */
  addSlider(callback: (slider: object) => unknown): this {
    const slider = { setLimits: () => slider, setValue: () => slider, setInstant: () => slider, onChange: () => slider };
    callback(slider);
    return this;
  }
  addToggle(callback: Callback<ToggleComponent>): this {
    return this.add(new ToggleComponent(this.controlEl), callback);
  }
  addButton(callback: Callback<ButtonComponent>): this {
    return this.add(new ButtonComponent(this.controlEl), callback);
  }
  addExtraButton(callback: Callback<ExtraButtonComponent>): this {
    return this.add(new ExtraButtonComponent(this.controlEl), callback);
  }
  addColorPicker(callback: Callback<ColorComponent>): this {
    return this.add(new ColorComponent(this.controlEl), callback);
  }
}

/** Description of the settings as returned by getSettingDefinitions (only what the tests use). */
export interface Definition {
  type?: string;
  name?: string;
  heading?: string;
  items?: Definition[];
  visible?: boolean | (() => boolean);
  desc?: string;
  render?: (setting: Setting, group: { listEl: HTMLElement }) => unknown;
  control?: { type: string; key: string; validate?: (value: unknown) => string | undefined; options?: Record<string, string>; disabled?: boolean };
  addItem?: { name: string; action: (el: HTMLElement) => void };
  extraButtons?: ((button: ExtraButtonComponent) => unknown)[];
  onDelete?: (index: number) => void;
  onReorder?: (from: number, to: number) => void;
  displayValue?: () => string;
  status?: () => string | null;
}

/** The real Obsidian draws the tab itself. Here update() only reads the description again, the test draws the rows. */
export abstract class PluginSettingTab {
  app: App;
  settingItems: Definition[] = [];
  domRefreshes = 0;
  constructor(app: App, _plugin: unknown) {
    this.app = app;
  }
  abstract getSettingDefinitions(): Definition[];
  update(): void {
    this.settingItems = this.getSettingDefinitions();
  }
  refreshDomState(): void {
    this.domRefreshes++;
  }
  hide(): void {}
}

export const openedModals: Modal[] = [];

export class Modal {
  app: App;
  modalEl = document.createElement("div");
  contentEl = document.createElement("div");
  titleEl = document.createElement("div");
  title = "";
  closed = false;
  scope = { register: (): void => {} };
  constructor(app: App) {
    this.app = app;
  }
  setTitle(title: string): this {
    this.title = title;
    return this;
  }
  open(): void {
    openedModals.push(this);
    this.onOpen();
  }
  close(): void {
    this.closed = true;
    this.onClose();
  }
  onOpen(): void {}
  onClose(): void {}
}

/** Only the list of what can be chosen; a test calls onChooseItem itself. */
export abstract class FuzzySuggestModal<T> extends Modal {
  placeholder = "";
  setPlaceholder(placeholder: string): void {
    this.placeholder = placeholder;
  }
  abstract getItems(): T[];
  abstract getItemText(item: T): string;
  abstract onChooseItem(item: T): void;
}

export class Events {
  private readonly callbacks: { name: string; callback: (...data: unknown[]) => unknown }[] = [];
  on(name: string, callback: (...data: unknown[]) => unknown): object {
    const ref = { name, callback };
    this.callbacks.push(ref);
    return ref;
  }
  trigger(name: string, ...data: unknown[]): void {
    for (const ref of this.callbacks) if (ref.name === name) ref.callback(...data);
  }
}

/** A test can change it to look like a phone. */
export const Platform = { isMobileApp: false };

// Headings, simplified: the real functions also know blocks, footnotes and headings below other headings.
export const stripHeadingForLink = (heading: string): string => heading.replace(/[:#|^\\]|%%|\[\[|\]\]/g, " ").replace(/\s+/g, " ").trim();
export const stripHeading = (heading: string): string => heading.replace(/[!"#$%&()*+,.:;<=>?@^`{|}~/[\]\\]/g, " ").replace(/\s+/g, " ").trim();
export const resolveSubpath = ({ headings = [] }: { headings?: { heading: string }[] }, subpath: string): object | null =>
  headings.find(({ heading }) => stripHeading(heading).toLowerCase() === stripHeading(subpath).toLowerCase()) ?? null;
export const Keymap = { isModEvent: (event: MouseEvent): boolean => event.ctrlKey };
