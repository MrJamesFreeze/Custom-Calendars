import { type App, Component, type EventRef, Events, debounce } from "obsidian";
import type { CalendarEntry, CustomCalendarsSettings } from "../settings/data";
import { type CalendarEvent, collectEvents } from "./collect-events";

/**
 * Události ze všech poznámek ve vaultu, pro denní pohled. (Měsíční pohled bere poznámky z base.)
 *
 * Poznámky se procházejí až ve chvíli, kdy se někdo zeptá, a výsledek se pamatuje, dokud se něco nezmění.
 * Přepínání dnů je tak okamžité i ve velkém vaultu.
 */
export class EventIndex extends Component {
	private readonly events = new Events();
	private readonly cache = new Map<string, CalendarEvent[]>();

	/** Při hromadných změnách (synchronizace, start aplikace) se pohledy překreslí jednou, ne po každé poznámce. */
	private readonly announce = debounce(() => this.events.trigger("change"), 200, true);

	constructor(
		private readonly app: App,
		private readonly settings: () => CustomCalendarsSettings,
	) {
		super();
	}

	override onload(): void {
		const invalidate = (): void => {
			this.cache.clear();
			this.announce();
		};
		this.registerEvent(this.app.metadataCache.on("changed", invalidate));
		this.registerEvent(this.app.metadataCache.on("deleted", invalidate));
		this.registerEvent(this.app.metadataCache.on("resolved", invalidate));
		this.registerEvent(this.app.vault.on("rename", invalidate));
	}

	override onunload(): void {
		this.announce.cancel();
	}

	/** Zapomene výsledky bez oznámení. Volá se po změně kalendářů, na kterou pohledy reagují samy. */
	reset(): void {
		this.cache.clear();
	}

	get(calendar: CalendarEntry): CalendarEvent[] {
		const cached = this.cache.get(calendar.id);
		if (cached !== undefined) return cached;
		const { events } = collectEvents(this.app, this.settings(), calendar, this.app.vault.getMarkdownFiles());
		events.sort((a, b) => a.name.localeCompare(b.name));
		this.cache.set(calendar.id, events);
		return events;
	}

	onChange(callback: () => void): EventRef {
		return this.events.on("change", callback);
	}
}
