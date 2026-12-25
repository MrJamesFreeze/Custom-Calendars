import { type EventRef, Events } from "obsidian";
import { isValidDate } from "./core/calendar";
import type { CalDate } from "./core/types";
import { type CalendarEntry, type CustomCalendarsSettings, findEntry } from "./settings/data";

/**
 * Společný stav všech otevřených pohledů: který den je v kterém kalendáři vybraný.
 *
 * Je schválně mimo okna. Pohledy se k němu jen přihlásí a odhlásí, takže když se některý zavře a znovu otevře,
 * vybraný den si odtud přečte a žádné okno nezůstane "odpojené".
 */
export class CalendarState extends Events {
	private readonly selected = new Map<string, CalDate>();

	/** Kalendář, ve kterém se naposledy vybíralo. Podle něj se řídí denní pohled. */
	private activeId: string | null = null;

	getActiveCalendar(settings: CustomCalendarsSettings): CalendarEntry | undefined {
		return findEntry(settings, this.activeId) ?? findEntry(settings, settings.defaultCalendarId);
	}

	/** Vybraný den, nebo aktuální datum, když ještě nikdo nic nevybral. */
	getSelected(entry: CalendarEntry): CalDate {
		const date = this.selected.get(entry.id);
		// Po úpravě kalendáře v nastavení nemusí vybraný den existovat.
		return date !== undefined && isValidDate(entry.calendar, date) ? date : entry.calendar.current;
	}

	select(entry: CalendarEntry, date: CalDate): void {
		this.selected.set(entry.id, date);
		this.activeId = entry.id;
		this.trigger("select", entry.id);
	}

	/** Zavolá se po výběru dne; dostane id kalendáře, ve kterém se vybíralo. */
	onSelect(callback: (calendarId: string) => void): EventRef {
		return this.on("select", (id) => callback(String(id)));
	}

	/** Plugin se vypíná. Pohledy v Bases po něm zůstanou otevřené, viz src/views/stale-views.ts. */
	shutDown(): void {
		this.trigger("shutdown");
	}

	onShutDown(callback: () => void): EventRef {
		return this.on("shutdown", callback);
	}

	/** Oznámí, že se změnily kalendáře v nastavení (včetně aktuálního data). */
	calendarsChanged(): void {
		this.trigger("calendars");
	}

	onCalendarsChanged(callback: () => void): EventRef {
		return this.on("calendars", callback);
	}
}
