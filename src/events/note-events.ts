import { type App, TFile, normalizePath, parseFrontMatterEntry } from "obsidian";
import { eventToYaml } from "../core/event-format";
import { parseEntry, rawEvents } from "../core/event-parsing";
import type { EventEntry } from "../core/types";
import type { CustomCalendarsSettings } from "../settings/data";

// Zápis událostí do poznámek. Všechno jde přes processFrontMatter: Obsidian poznámku načte, předá frontmatter
// k úpravě a zapíše, aniž by se mezitím mohla změnit pod rukama.

type Frontmatter = Record<string, unknown>;

/** Property může být v poznámce napsaná jinou velikostí písmen ("Event"). Použije se klíč, který tam už je. */
function propertyKey(frontmatter: Frontmatter, property: string): string {
	return Object.keys(frontmatter).find((key) => key.toLowerCase() === property.toLowerCase()) ?? property;
}

async function editEvents(app: App, file: TFile, property: string, edit: (events: unknown[]) => void): Promise<void> {
	await app.fileManager.processFrontMatter(file, (frontmatter: Frontmatter) => {
		const key = propertyKey(frontmatter, property);
		const events = [...rawEvents(frontmatter[key])];
		edit(events);
		if (events.length > 0) frontmatter[key] = events;
		else delete frontmatter[key];
	});
}

/**
 * Ověří, že na daném místě je pořád ten záznam, který uživatel viděl. Mezi otevřením formuláře a uložením
 * se poznámka mohla změnit (synchronizace, ruční úprava) a přepsala by se jiná událost.
 */
function assertUnchanged(events: unknown[], index: number, expected: EventEntry): void {
	const current = parseEntry(events[index]);
	if (JSON.stringify(current) !== JSON.stringify(expected)) {
		throw new Error("The event was changed in the note in the meantime. Nothing was saved.");
	}
}

export async function addEvent(app: App, file: TFile, property: string, entry: EventEntry): Promise<void> {
	await editEvents(app, file, property, (events) => events.push(eventToYaml(entry)));
}

export async function updateEvent(
	app: App,
	file: TFile,
	property: string,
	index: number,
	before: EventEntry,
	after: EventEntry,
): Promise<void> {
	await editEvents(app, file, property, (events) => {
		assertUnchanged(events, index, before);
		events[index] = eventToYaml(after, events[index]);
	});
}

export async function removeEvent(app: App, file: TFile, property: string, index: number, before: EventEntry): Promise<void> {
	await editEvents(app, file, property, (events) => {
		assertUnchanged(events, index, before);
		events.splice(index, 1);
	});
}

/** Přepíše víc záznamů v jedné poznámce najednou (po přejmenování kalendáře). */
export async function replaceEvents(
	app: App,
	file: TFile,
	property: string,
	find: (raw: unknown) => { index: number; entry: EventEntry }[],
): Promise<void> {
	await editEvents(app, file, property, (events) => {
		for (const { index, entry } of find(events)) events[index] = eventToYaml(entry, events[index]);
	});
}

export function readEventProperty(app: App, file: TFile, property: string): unknown {
	const frontmatter: unknown = app.metadataCache.getFileCache(file)?.frontmatter;
	return frontmatter === undefined ? undefined : parseFrontMatterEntry(frontmatter, property);
}

// ---------- Nové poznámky ----------

/** Znaky, které v názvu poznámky nejdou použít nebo rozbíjejí odkazy. */
const FORBIDDEN = /[\\/:*?"<>|#^[\]]/;

/** Vrátí problém s názvem nové poznámky, nebo undefined. */
export function noteNameProblem(name: string): string | undefined {
	if (name.trim() === "") return "Enter a note name.";
	if (FORBIDDEN.test(name)) return 'A note name cannot contain \\ / : * ? " < > | # ^ [ ]';
	if (name.trim().startsWith(".")) return "A note name cannot start with a dot.";
	return undefined;
}

/** Založí poznámku ve složce z nastavení pluginu; když už tam poznámka toho jména je, vrátí ji. */
export async function createEventNote(app: App, settings: CustomCalendarsSettings, name: string): Promise<TFile> {
	let folder = settings.eventFolder.trim() === "" ? app.fileManager.getNewFileParent("").path : settings.eventFolder;
	folder = normalizePath(folder);
	if (folder !== "/" && app.vault.getFolderByPath(folder) === null) await app.vault.createFolder(folder);
	const path = normalizePath(`${folder}/${name.trim()}.md`);
	const existing = app.vault.getAbstractFileByPath(path);
	return existing instanceof TFile ? existing : app.vault.create(path, "");
}
