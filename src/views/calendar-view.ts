import {
	BasesView,
	type BasesAllOptions,
	Component,
	type HoverParent,
	type HoverPopover,
	Keymap,
	Menu,
	type QueryController,
	setIcon,
} from "obsidian";
import { addDays, compareDates, monthName } from "../core/calendar";
import { type DayCell, buildMonth, shiftMonth } from "../core/month";
import type { CalDate } from "../core/types";
import { shortName } from "../core/editing";
import { formatYear } from "../core/years";
import type CustomCalendarsPlugin from "../main";
import { type CalendarEntry, findEntry } from "../settings/data";
import { displayName } from "../ui/fields";
import { fitText } from "../ui/fit-text";
import { eventToYaml } from "../core/event-format";
import { addEventMenuItems, openAddEvent } from "../events/event-actions";
import { type CalendarEvent, type EventIssue, collectEvents } from "../events/collect-events";
import { openDayView } from "./day-view-type";
import { GoToDateModal } from "./go-to-date-modal";
import { isUsable, linkToNote, renderMessage } from "./shared";
import { STALE_CLASS } from "./stale-views";

// Pohled "Calendar" v Bases: měsíční mřížka s událostmi z poznámek, které base vybrala.
//
// Vybraný den si pohled nedrží sám, je ve společném stavu pluginu (src/state.ts).
// Tady je jen to, co patří tomuto oknu: který měsíc je právě vidět.

export const CALENDAR_VIEW_TYPE = "custom-calendars";

const DEFAULT_CALENDAR = "default";

/** Nastavení pohledu v nabídce Bases. Ukládá ho sám Obsidian do souboru base. */
export function calendarViewOptions(plugin: CustomCalendarsPlugin): BasesAllOptions[] {
	const calendars = plugin.settings.calendars.map((c) => [c.id, displayName(c.calendar.name)] as const);
	return [
		{
			type: "dropdown",
			key: "calendar",
			displayName: "Calendar",
			default: DEFAULT_CALENDAR,
			options: { [DEFAULT_CALENDAR]: "Default calendar", ...Object.fromEntries(calendars) },
		},
		{ type: "toggle", key: "showNames", displayName: "Show event names", default: true },
		{ type: "toggle", key: "showSeasons", displayName: "Show seasons", default: true },
	];
}

export class CalendarBasesView extends BasesView implements HoverParent {
	readonly type = CALENDAR_VIEW_TYPE;
	hoverPopover: HoverPopover | null = null;

	/** Plugin, ke kterému pohled patří, už neběží (viz stale-views.ts). */
	private isStale = false;

	private readonly rootEl: HTMLElement;
	/** Měsíc, který je vidět. Dokud uživatel nelistuje, je to měsíc vybraného dne. */
	private shown: { year: number; month: number } | undefined;
	private shownCalendarId: string | undefined;
	/** Životnost jednoho vykreslení: co se na něj zaregistruje, uklidí se při dalším překreslení. */
	private rendered = new Component();

	constructor(
		controller: QueryController,
		containerEl: HTMLElement,
		private readonly plugin: CustomCalendarsPlugin,
	) {
		super(controller);
		this.rootEl = containerEl.createDiv({ cls: "custom-calendars-view" });
	}

	override onload(): void {
		this.registerEvent(
			this.plugin.state.onSelect((id) => {
				if (id !== this.calendar()?.id) return;
				this.shown = undefined; // přeskočí na měsíc vybraného dne
				this.render();
			}),
		);
		this.registerEvent(this.plugin.state.onCalendarsChanged(() => this.render()));
		this.registerEvent(
			this.plugin.state.onShutDown(() => {
				this.isStale = true;
				this.rootEl.addClass(STALE_CLASS);
				this.render();
			}),
		);
	}

	/** Bases volají po změně poznámek, filtru nebo nastavení pohledu. */
	override onDataUpdated(): void {
		this.render();
	}

	/** Kalendář zvolený v nastavení pohledu; když už neexistuje, použije se výchozí. */
	private calendar(): CalendarEntry | undefined {
		const { settings } = this.plugin;
		const id = this.config.get("calendar");
		return (typeof id === "string" ? findEntry(settings, id) : undefined) ?? findEntry(settings, settings.defaultCalendarId);
	}

	// ---------- Vykreslení ----------

	private render(): void {
		const hadFocus = this.rootEl.contains(this.rootEl.ownerDocument.activeElement);
		this.rootEl.empty();
		this.removeChild(this.rendered);
		this.rendered = this.addChild(new Component());

		if (this.isStale) {
			renderMessage(this.rootEl, "Custom Calendars was turned off or updated", ["Open this view again to refresh it."]);
			return;
		}
		const entry = this.calendar();
		if (!isUsable(this.rootEl, this.plugin.settings, entry)) return;

		if (entry.id !== this.shownCalendarId) this.shown = undefined;
		this.shownCalendarId = entry.id;
		const cal = entry.calendar;
		const selected = this.plugin.state.getSelected(entry);
		if (this.shown === undefined || this.shown.month > cal.months.length) {
			this.shown = { year: selected.year, month: selected.month };
		}

		const files = this.data.data.map((row) => row.file);
		const { events, issues } = collectEvents(this.app, this.plugin.settings, entry, files);

		this.renderHeader(entry, this.shown);
		const gridEl = this.renderGrid(entry, this.shown, events, selected);
		if (issues.length > 0) this.renderIssues(issues);
		if (hadFocus) gridEl.focus({ preventScroll: true });
	}

	private renderHeader(entry: CalendarEntry, shown: { year: number; month: number }): void {
		const cal = entry.calendar;
		const header = this.rootEl.createDiv({ cls: "custom-calendars-header" });

		const title = header.createEl("button", { cls: "custom-calendars-title clickable-icon" });
		title.setAttr("aria-label", "Go to date");
		const text = title.createSpan();
		text.createSpan({ text: monthName(cal, shown.month) });
		text.createSpan({ cls: "custom-calendars-year", text: ` ${formatYear(cal, shown.year)}` });
		title.addEventListener("click", () => {
			const selected = this.plugin.state.getSelected(entry);
			const start = selected.year === shown.year && selected.month === shown.month ? selected : { ...shown, day: 1 };
			new GoToDateModal(this.app, cal, start, (date) => this.plugin.state.select(entry, date)).open();
		});
		fitText(this.rendered, text)();

		const button = (icon: string, label: string, onClick: () => void): void => {
			const el = header.createEl("button", { cls: "clickable-icon", attr: { "aria-label": label } });
			setIcon(el, icon);
			el.addEventListener("click", onClick);
		};
		button("chevron-left", "Previous month", () => this.turnMonth(entry, -1));
		button("calendar-check", "Go to current date", () => this.plugin.state.select(entry, cal.current));
		button("chevron-right", "Next month", () => this.turnMonth(entry, 1));
		button("plus", "Add event", () => this.addEvent(entry, this.plugin.state.getSelected(entry)));
	}

	/** Novou poznámku založí Bases, takže splní filtr base (třeba složku) a událost se v kalendáři hned ukáže. */
	private addEvent(calendar: CalendarEntry, date: CalDate): void {
		openAddEvent(this.plugin, {
			calendar,
			date,
			createNote: (name, event) =>
				this.createFileForView(name, (frontmatter: Record<string, unknown>) => {
					frontmatter[this.plugin.settings.eventProperty] = [eventToYaml(event)];
				}),
		});
	}

	private turnMonth(entry: CalendarEntry, delta: number): void {
		if (this.shown === undefined) return;
		this.shown = shiftMonth(entry.calendar, this.shown.year, this.shown.month, delta);
		this.render();
	}

	private renderGrid(
		entry: CalendarEntry,
		shown: { year: number; month: number },
		events: CalendarEvent[],
		selected: CalDate,
	): HTMLElement {
		const cal = entry.calendar;
		const grid = this.rootEl.createDiv({
			cls: "custom-calendars-grid",
			attr: { tabindex: "0", role: "grid" },
		});
		grid.setCssProps({ "--custom-calendars-columns": String(cal.weekdays.length) });
		grid.toggleClass("mod-names", this.config.get("showNames") !== false);
		grid.toggleClass("mod-seasons", this.config.get("showSeasons") !== false && cal.seasons.length > 0);

		const head = grid.createDiv({ cls: "custom-calendars-week mod-head", attr: { role: "row" } });
		for (const weekday of cal.weekdays) {
			const el = head.createDiv({ cls: "custom-calendars-weekday", attr: { role: "columnheader" } });
			// Zkratka, nebo celý název: podle šířky okna vybírá styles.css. Zkratka není povinná, chybějící se odvodí.
			el.createSpan({ cls: "mod-short", text: weekday.abbr.trim() || shortName(weekday.name) });
			el.createSpan({ cls: "mod-long", text: weekday.name });
		}
		for (const week of buildMonth(cal, events, shown.year, shown.month)) {
			const row = grid.createDiv({ cls: "custom-calendars-week", attr: { role: "row" } });
			for (const cell of week) {
				if (cell === null) row.createDiv({ cls: "custom-calendars-day mod-empty" });
				else this.renderDay(row, entry, cell, compareDates(cell.date, selected) === 0);
			}
		}
		grid.addEventListener("keydown", (event) => this.onKeyDown(event, entry));
		return grid;
	}

	private renderDay(row: HTMLElement, entry: CalendarEntry, cell: DayCell<CalendarEvent>, isSelected: boolean): void {
		const el = row.createDiv({ cls: "custom-calendars-day", attr: { role: "gridcell" } });
		el.toggleClass("is-current", cell.isCurrent);
		el.toggleClass("is-selected", isSelected);
		el.toggleClass("has-events", cell.events.length > 0);
		el.setAttr("aria-selected", String(isSelected));
		if (cell.season !== undefined) el.setCssProps({ "--custom-calendars-season": cell.season.color });
		if (cell.events.length > 0) {
			// Tooltip s názvy událostí: v úzkém okně se jinak nikde neukážou.
			const names = cell.events.map((e) => e.name).join("\n");
			el.setAttr("aria-label", `${cell.label}\n${names}`);
		}

		el.createDiv({ cls: "custom-calendars-day-number", text: String(cell.date.day) });
		const list = el.createDiv({ cls: "custom-calendars-day-events" });
		for (const event of cell.events) this.renderEvent(list, entry, event);

		el.addEventListener("click", (evt) => {
			this.plugin.state.select(entry, cell.date);
			// Po prvním kliku se mřížka překreslí, takže událost dblclick by nepřišla. Počet kliků ale prohlížeč ví.
			if (evt.detail === 2) void openDayView(this.app);
		});
		el.addEventListener("contextmenu", (evt) => this.openDayMenu(evt, entry, cell));
	}

	private renderEvent(parent: HTMLElement, calendar: CalendarEntry, event: CalendarEvent): void {
		const el = parent.createDiv({ cls: "custom-calendars-event", text: event.name });
		if (event.color !== undefined) el.setCssProps({ "--custom-calendars-event": event.color });
		linkToNote(this.app, this, el, event.file);
		el.addEventListener("contextmenu", (evt) => {
			evt.preventDefault();
			evt.stopPropagation(); // jinak by se otevřela i nabídka dne
			const menu = new Menu();
			addEventMenuItems(menu, this.plugin, calendar, event);
			menu.showAtMouseEvent(evt);
		});
	}

	private openDayMenu(evt: MouseEvent, entry: CalendarEntry, cell: DayCell<CalendarEvent>): void {
		evt.preventDefault();
		const menu = new Menu();
		menu.addItem((item) =>
			item
				.setTitle("Add event")
				.setIcon("plus")
				.onClick(() => this.addEvent(entry, cell.date)),
		);
		menu.addItem((item) =>
			item
				.setTitle("Set as current date")
				.setIcon("calendar-check")
				.setDisabled(cell.isCurrent)
				.onClick(() => {
					entry.calendar.current = cell.date;
					this.plugin.requestSave();
				}),
		);
		menu.addItem((item) =>
			item
				.setTitle("Open day view")
				.setIcon("calendar-1")
				.onClick(() => {
					this.plugin.state.select(entry, cell.date);
					void openDayView(this.app);
				}),
		);
		if (cell.events.length > 0) menu.addSeparator();
		for (const event of cell.events) {
			menu.addItem((item) =>
				item
					.setTitle(`Open ${event.name}`)
					.setIcon("file-text")
					.onClick((e) => void this.app.workspace.openLinkText(event.file.path, "", Keymap.isModEvent(e))),
			);
		}
		menu.showAtMouseEvent(evt);
	}

	/** Seznam poznámek, jejichž události nejdou zobrazit. Bez něj by událost s překlepem prostě tiše chyběla. */
	private renderIssues(issues: EventIssue[]): void {
		const el = this.rootEl.createEl("details", { cls: "custom-calendars-issues" });
		const count = issues.length === 1 ? "1 event cannot be shown" : `${issues.length} events cannot be shown`;
		el.createEl("summary", { text: count });
		for (const { file, problem } of issues) {
			const line = el.createDiv();
			const link = line.createEl("a", { cls: "internal-link", text: file.basename });
			linkToNote(this.app, this, link, file);
			line.createSpan({ text: ` ${problem}` });
		}
	}

	// ---------- Klávesnice ----------

	/** Šipky posouvají vybraný den, PageUp a PageDown listují měsíci. */
	private onKeyDown(event: KeyboardEvent, entry: CalendarEntry): void {
		const cal = entry.calendar;
		const days = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cal.weekdays.length, ArrowDown: cal.weekdays.length }[event.key];
		if (days !== undefined) {
			this.plugin.state.select(entry, addDays(cal, this.plugin.state.getSelected(entry), days));
		} else if (event.key === "PageUp" || event.key === "PageDown") {
			this.turnMonth(entry, event.key === "PageUp" ? -1 : 1);
		} else {
			return;
		}
		event.preventDefault();
	}
}
