import {
	type App,
	ExtraButtonComponent,
	Menu,
	PluginSettingTab,
	type SettingDefinitionItem,
	type SettingDefinitionRender,
} from "obsidian";
import type { CalendarDef } from "../core/types";
import type CustomCalendarsPlugin from "../main";
import { blankCalendar } from "../presets/blank";
import { presets } from "../presets";
import { type CalendarEditor, calendarPage, controlKey } from "./calendar-page";
import { ConfirmModal } from "../ui/confirm-modal";
import { type CalendarEntry, calendarProblems, isNameTaken, newCalendarId, uniqueCalendarName } from "./data";
import { displayName } from "../ui/fields";

// Záložka nastavení pluginu: seznam kalendářů. Obsah stránky jednoho kalendáře je v calendar-page.ts.
//
// Každá změna se ukládá hned, žádné "Uložit" ani "Zrušit" tu není.
// Rozlišují se dva druhy změn:
//  - změna hodnoty (přepsaný název, jiné číslo): jen se uloží a zkontroluje, okno se nepřekresluje,
//  - změna struktury (přidání, smazání, přesun): navíc se zavolá update() a Obsidian okno sestaví znovu.

const DEFAULT_CALENDAR_KEY = "defaultCalendarId";
const EVENT_PROPERTY_KEY = "eventProperty";
const EVENT_FOLDER_KEY = "eventFolder";

export class CustomCalendarsSettingTab extends PluginSettingTab {
	private readonly listeners = new Set<() => void>();
	/** Právě přidaná položka, do které má po překreslení skočit kurzor. */
	private newItem: object | undefined;

	constructor(
		app: App,
		private readonly customCalendars: CustomCalendarsPlugin,
	) {
		super(app, customCalendars);
	}

	/** Popis celé záložky. Obsidian ho volá při registraci pluginu a po každém update(). */
	override getSettingDefinitions(): SettingDefinitionItem[] {
		const { calendars } = this.customCalendars.settings;
		const options = Object.fromEntries(calendars.map((c) => [c.id, displayName(c.calendar.name)]));

		return [
			{
				name: "Default calendar",
				desc: "Views show this calendar unless you pick another one. Events that do not name a calendar belong here too.",
				visible: calendars.length > 0,
				control: { type: "dropdown", key: DEFAULT_CALENDAR_KEY, options },
			},
			{
				name: "Event property",
				desc: "The property that turns a note into an event. If you change it, the notes you already have keep the old one.",
				control: {
					type: "text",
					key: EVENT_PROPERTY_KEY,
					validate: (name) => (name.trim() === "" ? "The property needs a name." : undefined),
				},
			},
			{
				name: "Folder for new events",
				desc: "Where the event form creates new notes. Leave empty for the same place as other new notes. Events added from a base ignore this and go where the filters of the base expect them.",
				control: { type: "folder", key: EVENT_FOLDER_KEY },
			},
			{
				type: "list",
				heading: "Calendars",
				emptyState: "No calendars yet. Use the plus button to start from scratch, or the button next to it for a ready-made one.",
				extraButtons: [
					(button) =>
						button
							.setIcon("layout-template")
							.setTooltip("Add from preset")
							.onClick(() => this.openPresetMenu(button.extraSettingsEl)),
				],
				addItem: { name: "Add blank calendar", action: () => this.addCalendar(blankCalendar("New calendar")) },
				cls: "custom-calendars-list",
				items: [
					...calendars.map((entry) => calendarPage(this.editorFor(entry), (name) => this.validateName(entry, name))),
					...(calendars.length > 0 ? [this.calendarButtons()] : []),
				],
			},
		];
	}

	override hide(): void {
		super.hide();
		void this.customCalendars.saveNow();
		this.customCalendars.settingsClosed();
	}

	// ---------- Hodnoty, které Obsidian čte a zapisuje sám ----------

	override getControlValue(key: string): unknown {
		const { settings } = this.customCalendars;
		if (key === DEFAULT_CALENDAR_KEY) return settings.defaultCalendarId;
		if (key === EVENT_PROPERTY_KEY) return settings.eventProperty;
		if (key === EVENT_FOLDER_KEY) return settings.eventFolder;
		for (const entry of settings.calendars) {
			if (key === controlKey(entry, "name")) return entry.calendar.name;
			if (key === controlKey(entry, "weekRestartsEachMonth")) return entry.calendar.weekRestartsEachMonth;
		}
		return undefined;
	}

	override setControlValue(key: string, value: unknown): void {
		const { settings } = this.customCalendars;
		if (key === DEFAULT_CALENDAR_KEY && typeof value === "string") {
			settings.defaultCalendarId = value;
			this.changed();
			return;
		}
		if (key === EVENT_PROPERTY_KEY && typeof value === "string") {
			settings.eventProperty = value.trim();
			this.changed();
			return;
		}
		if (key === EVENT_FOLDER_KEY && typeof value === "string") {
			settings.eventFolder = value;
			this.changed();
			return;
		}
		for (const entry of settings.calendars) {
			if (key === controlKey(entry, "name") && typeof value === "string") {
				entry.calendar.name = value;
				this.changed();
				this.update(); // název je i v seznamu kalendářů a ve výběru výchozího
			} else if (key === controlKey(entry, "weekRestartsEachMonth") && typeof value === "boolean") {
				entry.calendar.weekRestartsEachMonth = value;
				this.changed();
			}
		}
	}

	/** Vrací text chyby; Obsidian ho ukáže pod políčkem a neplatný název neuloží. */
	private validateName(entry: CalendarEntry, name: string): string | undefined {
		if (name.trim() === "") return "A calendar needs a name.";
		if (isNameTaken(this.customCalendars.settings, name, entry.id)) return "Another calendar already uses this name.";
		return undefined;
	}

	// ---------- Propojení se stránkou kalendáře ----------

	private changed(): void {
		this.customCalendars.requestSave();
		for (const listener of this.listeners) listener();
		this.refreshDomState(); // ukáže nebo skryje řádek s problémy
	}

	private editorFor(entry: CalendarEntry): CalendarEditor {
		return {
			app: this.app,
			entry,
			problems: () => calendarProblems(this.customCalendars.settings, entry),
			changed: () => this.changed(),
			replace: (calendar, focus) => {
				entry.calendar = calendar;
				this.newItem = focus;
				this.customCalendars.requestSave();
				this.update();
			},
			focusIfNew: (item, input) => {
				if (item !== this.newItem) return;
				this.newItem = undefined;
				// Řádek v tuhle chvíli ještě není v okně, kurzor do něj jde dát až po dokončení vykreslení.
				window.setTimeout(() => {
					input.focus();
					input.select();
					input.scrollIntoView({ block: "nearest" });
				}, 0);
			},
			onChanged: (callback) => {
				this.listeners.add(callback);
				return () => this.listeners.delete(callback);
			},
		};
	}

	// ---------- Přidání, kopie a smazání kalendáře ----------

	private openPresetMenu(anchor: HTMLElement): void {
		const menu = new Menu();
		for (const { title, create } of presets) {
			menu.addItem((item) => item.setTitle(title).onClick(() => this.addCalendar(create())));
		}
		showBelow(menu, anchor);
	}

	private addCalendar(calendar: CalendarDef): void {
		const { settings } = this.customCalendars;
		const name = uniqueCalendarName(settings, calendar.name);
		const entry: CalendarEntry = { id: newCalendarId(), calendar: { ...calendar, name } };
		settings.calendars.push(entry);
		settings.defaultCalendarId ??= entry.id;
		this.customCalendars.requestSave();
		this.update();
	}

	/**
	 * Tlačítka upravit, kopírovat a smazat u každého kalendáře.
	 *
	 * Řádek, který otevírá stránku, si vykresluje Obsidian sám a vlastní tlačítka do něj přidat neumí. Proto je na konci
	 * seznamu ještě jeden, skrytý řádek, a ten je po vykreslení doplní řádkům nad sebou. Kdyby to v budoucí verzi
	 * Obsidianu přestalo fungovat, zmizí jen tlačítka a kalendář se bude otevírat kliknutím na řádek.
	 */
	private calendarButtons(): SettingDefinitionRender {
		return {
			name: "Calendar buttons",
			searchable: false,
			render: (setting, group) => {
				setting.settingEl.addClass("custom-calendars-hidden"); // hide() by Obsidian po vykreslení zase zrušil
				// Až bude seznam celý hotový: v tuhle chvíli v něm ještě můžou být řádky smazaných kalendářů.
				queueMicrotask(() => {
					const rows = group.listEl.querySelectorAll<HTMLElement>(".mod-navigable > .setting-item-control");
					this.customCalendars.settings.calendars.forEach((entry, i) => {
						const row = rows[i];
						if (row !== undefined) this.addButtons(row, entry);
					});
				});
			},
		};
	}

	private addButtons(row: HTMLElement, entry: CalendarEntry): void {
		row.querySelector(".custom-calendars-buttons")?.remove();
		const el = row.createDiv({ cls: "custom-calendars-buttons" });
		// Obsidian otevírá stránku kliknutím kamkoli do řádku. Tady to má dělat jen tužka.
		row.parentElement?.addEventListener("click", ignoreMouse, { capture: true });

		new ExtraButtonComponent(el)
			.setIcon("pencil")
			.setTooltip("Edit")
			.onClick(() => row.parentElement?.click()); // kliknutí z kódu ignoreMouse propustí
		new ExtraButtonComponent(el)
			.setIcon("copy")
			.setTooltip("Duplicate")
			.onClick(() => {
				const { calendar } = entry;
				this.addCalendar({ ...structuredClone(calendar), name: `${calendar.name} copy` });
			});
		new ExtraButtonComponent(el)
			.setIcon("trash-2")
			.setTooltip("Delete")
			.onClick(() =>
				new ConfirmModal(
					this.app,
					"Delete calendar",
					`Delete "${displayName(entry.calendar.name)}"? Notes with events stay, but their events will no longer appear in any calendar.`,
					"Delete",
					() => this.deleteCalendar(entry),
				).open(),
			);
	}

	private deleteCalendar(entry: CalendarEntry): void {
		const { settings } = this.customCalendars;
		settings.calendars = settings.calendars.filter((c) => c.id !== entry.id);
		if (settings.defaultCalendarId === entry.id) settings.defaultCalendarId = settings.calendars[0]?.id ?? null;
		this.customCalendars.requestSave();
		this.update();
	}
}

/**
 * Zruší kliknutí, které udělal člověk (`isTrusted`), a nechá projít to z kódu. Obsidian zrušené kliknutí na řádek ignoruje.
 * Je to pojmenovaná funkce schválně: stejnou funkci prohlížeč na jeden řádek nepřidá podruhé, ani když se řádek vykreslí znovu.
 */
function ignoreMouse(event: MouseEvent): void {
	if (event.isTrusted) event.preventDefault();
}

/** Otevře nabídku pod tlačítkem. Nastavení může být v samostatném okně, proto se předává i jeho dokument. */
function showBelow(menu: Menu, anchor: HTMLElement): void {
	const rect = anchor.getBoundingClientRect();
	menu.showAtPosition({ x: rect.left, y: rect.bottom }, anchor.ownerDocument);
}
