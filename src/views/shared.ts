import { type App, type HoverParent, Keymap, type TFile } from "obsidian";
import { type CalendarEntry, type CustomCalendarsSettings, calendarProblems } from "../settings/data";
import { displayName } from "../ui/fields";

// Drobnosti společné měsíčnímu a dennímu pohledu.

/** Pod tímto názvem je plugin v nastavení náhledů stránek (Page preview). */
export const HOVER_SOURCE = "custom-calendars";

/**
 * Dá se kalendář zobrazit? Když ne (žádný není, nebo je v něm chyba), vypíše do `el` proč
 * a volající už nic dalšího nekreslí.
 */
export function isUsable(
	el: HTMLElement,
	settings: CustomCalendarsSettings,
	entry: CalendarEntry | undefined,
): entry is CalendarEntry {
	if (entry === undefined) {
		renderMessage(el, "No calendar yet", ["Create one in the plugin settings."]);
		return false;
	}
	const problems = calendarProblems(settings, entry);
	if (problems.length === 0) return true;
	renderMessage(el, `${displayName(entry.calendar.name)} needs attention`, problems);
	return false;
}

export function renderMessage(parent: HTMLElement, title: string, lines: string[]): void {
	const el = parent.createDiv({ cls: "custom-calendars-message" });
	el.createDiv({ cls: "custom-calendars-message-title", text: title });
	for (const line of lines) el.createDiv({ text: line });
}

/** Klik otevře poznámku (s Ctrl nebo prostředním tlačítkem v nové záložce), najetí myší ukáže náhled. */
export function linkToNote(app: App, hoverParent: HoverParent, el: HTMLElement, file: TFile): void {
	const open = (evt: MouseEvent): void => {
		if (evt.button !== 0 && evt.button !== 1) return;
		evt.preventDefault();
		evt.stopPropagation(); // v mřížce by klik zároveň vybral den
		void app.workspace.openLinkText(file.path, "", Keymap.isModEvent(evt));
	};
	el.addEventListener("click", open);
	el.addEventListener("auxclick", open);
	el.addEventListener("mouseover", (evt) => {
		app.workspace.trigger("hover-link", {
			event: evt,
			source: HOVER_SOURCE,
			hoverParent,
			targetEl: el,
			linktext: file.path,
		});
	});
}
