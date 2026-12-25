// Minimální náhrada modulu "obsidian" pro testy v jsdom. Neumí nic navíc: jen to, co záložka nastavení potřebuje,
// a zaznamenává vytvořené řádky a ovládací prvky, aby je test mohl najít a "kliknout" na ně.
// Je to jen kouzlo pro rychlou kontrolu, že se záložka vykreslí a že úpravy mění data. Skutečné vzhled a chování ověří až Obsidian.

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
  proto.addClass = function (this: HTMLElement, ...classes: string[]) {
    this.classList.add(...classes);
  };
  proto.toggleClass = function (this: HTMLElement, cls: string, on: boolean) {
    this.classList.toggle(cls, on);
  };
  proto.scrollIntoView = () => {}; // jsdom ho nemá
  proto.setAttr = function (this: HTMLElement, name: string, value: string) {
    this.setAttribute(name, String(value));
  };
}
installDomHelpers();

export class App {}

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
  private handler: ((value: boolean) => void) | undefined;
  constructor(_parent: HTMLElement) {}
  setValue(value: boolean): this {
    this.value = value;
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

/** Všechny řádky nastavení, které kdy vznikly (test si z nich vybere ty, které jsou právě na obrazovce). */
export const created: Setting[] = [];

type Callback<T> = (component: T) => unknown;

export class Setting {
  settingEl: HTMLElement;
  controlEl: HTMLElement;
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

/** Popis nastavení, jak ho vrací getSettingDefinitions (jen to, co testy používají). */
export interface Definition {
  type?: string;
  name?: string;
  heading?: string;
  items?: Definition[];
  visible?: boolean | (() => boolean);
  desc?: string;
  render?: (setting: Setting, group: { listEl: HTMLElement }) => unknown;
  control?: { type: string; key: string; validate?: (value: unknown) => string | undefined; options?: Record<string, string> };
  addItem?: { name: string; action: (el: HTMLElement) => void };
  extraButtons?: ((button: ExtraButtonComponent) => unknown)[];
  onDelete?: (index: number) => void;
  onReorder?: (from: number, to: number) => void;
  displayValue?: () => string;
  status?: () => string | null;
}

/** Skutečný Obsidian záložku vykresluje sám. Tady update() jen znovu načte popis, řádky si vykreslí až test. */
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

export class MenuItem {
  title = "";
  private handler: (() => void) | undefined;
  setTitle(title: string): this {
    this.title = title;
    return this;
  }
  setIcon(_icon: string): this {
    return this;
  }
  setWarning(_on: boolean): this {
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

export const openedMenus: Menu[] = [];

export class Menu {
  items: MenuItem[] = [];
  addItem(callback: (item: MenuItem) => unknown): this {
    const item = new MenuItem();
    callback(item);
    this.items.push(item);
    return this;
  }
  addSeparator(): this {
    return this;
  }
  showAtPosition(_position: { x: number; y: number }, _doc?: Document): this {
    openedMenus.push(this);
    return this;
  }
}

export const openedModals: Modal[] = [];

export class Modal {
  app: App;
  contentEl = document.createElement("div");
  title = "";
  closed = false;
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
