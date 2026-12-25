import { type App, setIcon } from "obsidian";
import { eventToYaml, formatEvent } from "../core/event-format";
import { parseEntry, rawEvents } from "../core/event-parsing";
import { eventProblems } from "../core/events";
import type CustomCalendarsPlugin from "../main";
import { calendarOfEvent, calendarProblems, sameName } from "../settings/data";
import { displayName } from "../ui/fields";
import { EventModal } from "./event-modal";

// Vzhled property `event` v poznámce: štítek pro každou událost, křížek a tlačítko plus.
//
// Obsidian zatím nemá pro vlastní vzhled property veřejné API. Používá se proto stejný vnitřní seznam typů,
// jaký používají i jiné pluginy (například leaflet-bases). Kdyby se v budoucnu změnil, registrace se jen přeskočí:
// property se ukáže jako neznámý typ a zbytek pluginu funguje dál.

export const EVENT_PROPERTY_TYPE = "custom-calendars-event";

interface PropertyContext {
	/** Zapíše novou hodnotu do poznámky. */
	onChange: (value: unknown) => void;
	sourcePath: string;
}

/**
 * Co Obsidian od vykreslené property očekává. Všechny metody volá bez ověření, že existují,
 * a chybějící by zablokovala třeba přechod na jinou poznámku.
 */
interface PropertyComponent {
	type: string;
	containerEl: HTMLElement;
	focus: () => void;
	onFocus: () => void;
	setValue: (value: unknown) => void;
	/** Obsidian volá, když se poznámka zavírá a property by mohla mít otevřené okénko s rozepsanou hodnotou. */
	finishPopoverEdit: () => void;
}

interface PropertyWidget {
	type: string;
	name: () => string;
	icon: string;
	validate: (value: unknown) => boolean;
	render: (el: HTMLElement, value: unknown, context: PropertyContext) => PropertyComponent;
}

function widgetRegistry(app: App): Record<string, PropertyWidget> | undefined {
	const { metadataTypeManager } = app as unknown as {
		metadataTypeManager?: { registeredTypeWidgets?: Record<string, PropertyWidget> };
	};
	return metadataTypeManager?.registeredTypeWidgets;
}

/** Vrátí false, když se vzhled nepodařilo zaregistrovat. */
export function registerEventWidget(plugin: CustomCalendarsPlugin): boolean {
	const registry = widgetRegistry(plugin.app);
	if (registry === undefined) return false;
	registry[EVENT_PROPERTY_TYPE] = {
		type: EVENT_PROPERTY_TYPE,
		name: () => "Calendar event",
		icon: "calendar-days",
		validate: (value) => value === null || value === undefined || typeof value === "object",
		render: (el, value, context) => renderWidget(plugin, el, value, context),
	};
	plugin.register(() => {
		delete registry[EVENT_PROPERTY_TYPE];
	});
	return true;
}

function renderWidget(
	plugin: CustomCalendarsPlugin,
	el: HTMLElement,
	value: unknown,
	context: PropertyContext,
): PropertyComponent {
	const list = el.createDiv({ cls: "custom-calendars-chips" });
	renderChips(plugin, list, rawEvents(value), context);
	const focus = (): void => list.querySelector<HTMLElement>(".custom-calendars-chip-add")?.focus();
	return {
		type: EVENT_PROPERTY_TYPE,
		containerEl: el,
		focus,
		onFocus: focus,
		setValue: (changed) => {
			list.empty();
			renderChips(plugin, list, rawEvents(changed), context);
		},
		finishPopoverEdit: () => undefined, // formulář je samostatné okno, tady není co dokončovat
	};
}

function renderChips(plugin: CustomCalendarsPlugin, list: HTMLElement, events: unknown[], context: PropertyContext): void {
	// Obsidian po zápisu property překreslí jen někdy (ne když je v ní kurzor), proto se štítky obnoví rovnou tady.
	const save = (changed: unknown[]): void => {
		context.onChange(changed);
		list.empty();
		renderChips(plugin, list, changed, context);
	};

	events.forEach((raw, index) => {
		const { text, tooltip, color, invalid } = describe(plugin, raw);
		const chip = list.createDiv({ cls: "custom-calendars-chip" });
		chip.toggleClass("is-invalid", invalid);
		if (color !== undefined) chip.setCssProps({ "--custom-calendars-event": color });

		const main = chip.createEl("button", { cls: "custom-calendars-chip-main", attr: { "aria-label": tooltip } });
		setIcon(main.createSpan(), invalid ? "alert-triangle" : "calendar-days");
		main.createSpan({ cls: "custom-calendars-chip-text", text });
		main.addEventListener("click", () =>
			openForm(plugin, context, raw, (changed) => save(events.map((e, i) => (i === index ? changed : e)))),
		);

		const remove = chip.createEl("button", { cls: "custom-calendars-chip-remove", attr: { "aria-label": "Remove event" } });
		setIcon(remove, "x");
		remove.addEventListener("click", () => save(events.filter((_, i) => i !== index)));
	});

	const add = list.createEl("button", { cls: "custom-calendars-chip-add clickable-icon", attr: { "aria-label": "Add event" } });
	setIcon(add, "plus");
	add.addEventListener("click", () => openForm(plugin, context, undefined, (added) => save([...events, added])));
}

/** Text a barva štítku. Událost s chybou se ukáže s vysvětlením, místo aby zmizela. */
function describe(
	plugin: CustomCalendarsPlugin,
	raw: unknown,
): { text: string; tooltip: string; color: string | undefined; invalid: boolean } {
	const broken = (text: string, tooltip: string) => ({ text, tooltip, color: undefined, invalid: true });
	const entry = parseEntry(raw);
	if (typeof entry === "string") return broken("Invalid event", entry);
	const { settings } = plugin;
	const owner = calendarOfEvent(settings, entry.calendar);
	if (owner === undefined) return broken(entry.calendar ?? "No calendar", "This calendar does not exist.");
	const cal = owner.calendar;
	if (calendarProblems(settings, owner).length > 0) return broken(cal.name, "This calendar needs attention in the settings.");
	const problems = eventProblems(cal, entry);
	if (problems.length > 0) return broken(entry.name ?? cal.name, problems.join(" "));

	const date = formatEvent(cal, entry);
	const details = [entry.name, date, entry.category, displayName(cal.name)];
	return {
		text: `${entry.name ?? displayName(cal.name)}: ${date}`,
		tooltip: details.filter((line) => line !== undefined).join("\n"),
		color: cal.categories.find((c) => sameName(c.name, entry.category ?? ""))?.color,
		invalid: false,
	};
}

function openForm(
	plugin: CustomCalendarsPlugin,
	context: PropertyContext,
	raw: unknown,
	save: (event: Record<string, unknown>) => void,
): void {
	const { app, settings, state } = plugin;
	const parsed = raw === undefined ? undefined : parseEntry(raw);
	const entry = typeof parsed === "string" ? undefined : parsed;
	const owner = entry === undefined ? undefined : calendarOfEvent(settings, entry.calendar);
	const calendar = owner ?? state.getActiveCalendar(settings);
	if (calendar === undefined || calendarProblems(settings, calendar).length > 0) return;
	new EventModal(app, {
		settings,
		calendar,
		date: state.getSelected(calendar),
		dateIn: (other) => state.getSelected(other),
		noteName: app.vault.getFileByPath(context.sourcePath)?.basename ?? "",
		// Datum z neexistujícího kalendáře se nedá převést, formulář začne od vybraného dne.
		...(entry === undefined || owner === undefined ? {} : { entry }),
		onSubmit: (changed) => save(eventToYaml(changed, raw)),
	}).open();
}
