import { type App, type TFile, parseFrontMatterEntry } from "obsidian";
import { parseEvents } from "../core/event-parsing";
import { eventProblems } from "../core/events";
import type { EventEntry } from "../core/types";
import { type CalendarEntry, type CustomCalendarsSettings, calendarOfEvent, sameName } from "../settings/data";

/** Událost připravená k zobrazení. */
export interface CalendarEvent {
	entry: EventEntry;
	name: string;
	/** Barva kategorie, pokud událost nějakou má. */
	color: string | undefined;
	file: TFile;
	/** Kolikátý je záznam v poznámce (od 0). */
	index: number;
}

/** Poznámka, jejíž událost nejde zobrazit, a proč. */
export interface EventIssue {
	file: TFile;
	problem: string;
}

/**
 * Posbírá z poznámek události patřící do daného kalendáře.
 * Čte přímo frontmatter poznámky, protože Bases složené hodnoty (objekt v seznamu) nepředávají v použitelné podobě.
 */
export function collectEvents(
	app: App,
	settings: CustomCalendarsSettings,
	calendar: CalendarEntry,
	files: readonly TFile[],
): { events: CalendarEvent[]; issues: EventIssue[] } {
	const events: CalendarEvent[] = [];
	const issues: EventIssue[] = [];

	for (const file of files) {
		const frontmatter: unknown = app.metadataCache.getFileCache(file)?.frontmatter;
		if (frontmatter === undefined) continue;
		const { entries, problems } = parseEvents(parseFrontMatterEntry(frontmatter, settings.eventProperty));
		for (const problem of problems) issues.push({ file, problem });

		for (const { index, entry } of entries) {
			const owner = calendarOfEvent(settings, entry.calendar);
			if (owner === undefined) {
				issues.push({ file, problem: `There is no calendar named "${entry.calendar ?? ""}".` });
				continue;
			}
			if (owner.id !== calendar.id) continue; // patří do jiného kalendáře, to není chyba

			const invalid = eventProblems(calendar.calendar, entry);
			if (invalid.length > 0) {
				for (const problem of invalid) issues.push({ file, problem });
				continue;
			}
			const category = calendar.calendar.categories.find((c) => sameName(c.name, entry.category ?? ""));
			events.push({ entry, name: entry.name ?? file.basename, color: category?.color, file, index });
		}
	}
	return { events, issues };
}
