import type { App, Setting, SettingDefinition, SettingDefinitionItem, SettingDefinitionPage } from "obsidian";
import { formatDate, isValidDate, monthName } from "../core/calendar";
import {
	addMonth,
	addWeekday,
	moveItem,
	moveMonth,
	moveWeekday,
	removeMonth,
	removeWeekday,
	shortName,
} from "../core/editing";
import type { CalendarDef, MonthDef } from "../core/types";
import type { CalendarEntry } from "./data";
import { dateFields } from "../ui/date-fields";
import {
	colorField,
	displayName,
	numberField,
	optionalNumberField,
	prepareRow,
	selectField,
	textField,
	unit,
} from "../ui/fields";
import { LeapModal } from "./leap-modal";
import { PhasesModal } from "./phases-modal";

// Stránka jednoho kalendáře v nastavení a její podstránky (dny týdne, měsíce, éry...).
//
// Nic se tu nevykresluje přímo. Funkce jen vracejí popis ("stránka s tímto seznamem, seznam má tyto řádky")
// a okno podle něj sestaví Obsidian. Díky tomu funguje i vyhledávání v nastavení, přetahování řádků a mazání.

/** Co stránka potřebuje od záložky nastavení. */
export interface CalendarEditor {
	app: App;
	entry: CalendarEntry;
	/** Seznam problémů kalendáře (prázdný = v pořádku). */
	problems(): string[];
	/** Změnila se hodnota: uložit a zkontrolovat. Okno se nepřekresluje. */
	changed(): void;
	/** Změnil se počet nebo pořadí řádků: uložit a sestavit okno znovu. `focus` je nová položka, na kterou má skočit kurzor. */
	replace(calendar: CalendarDef, focus?: object): void;
	/** Když je `item` právě přidaná položka, přesune kurzor do jejího políčka. */
	focusIfNew(item: object, input: HTMLInputElement): void;
	/** Zaregistruje funkci, která se zavolá po každé změně (pro texty, které se mění podle dat). Vrací odhlášení. */
	onChanged(callback: () => void): () => void;
}

/** Klíče hodnot, které Obsidian čte a zapisuje sám přes getControlValue a setControlValue v záložce. */
export type CalendarField = "name" | "weekRestartsEachMonth";
export function controlKey(entry: CalendarEntry, field: CalendarField): string {
	return `${entry.id}/${field}`;
}

export function calendarPage(editor: CalendarEditor, validateName: (name: string) => string | undefined): SettingDefinitionPage {
	const { entry } = editor;
	const cal = entry.calendar;
	return {
		type: "page",
		id: entry.id,
		name: displayName(cal.name),
		// Getter, aby se datum zjistilo až při vykreslení řádku. Po návratu ze stránky kalendáře už může být jiné.
		get desc() {
			return isValidDate(cal, cal.current) ? formatDate(cal, cal.current) : "";
		},
		status: () => (editor.problems().length > 0 ? "warning" : null),
		items: [
			problemsRow(editor),
			{
				name: "Name",
				desc: "Shown above the calendar and written into events. After renaming, you can update your notes when you close the settings.",
				control: { type: "text", key: controlKey(entry, "name"), validate: validateName },
			},
			currentDateRow(editor),
			weekdaysPage(editor),
			monthsPage(editor),
			erasPage(editor),
			seasonsPage(editor),
			moonsPage(editor),
			categoriesPage(editor),
		],
	};
}

// ---------- Společné části ----------

/** Řádek s výpisem problémů. Je na začátku každé stránky a ukáže se, jen když je co ukázat. */
function problemsRow(editor: CalendarEditor): SettingDefinition {
	return {
		name: "This calendar needs attention",
		id: "problems",
		searchable: false,
		visible: () => editor.problems().length > 0,
		render: (setting) => {
			setting.settingEl.addClass("custom-calendars-problems");
			const refresh = (): void => {
				setting.descEl.empty();
				for (const problem of editor.problems()) setting.descEl.createDiv({ text: problem });
			};
			refresh();
			return editor.onChanged(refresh);
		},
	};
}

function subpage(
	editor: CalendarEditor,
	name: string,
	desc: string,
	count: () => number,
	items: SettingDefinitionItem[],
): SettingDefinitionPage {
	return { type: "page", name, desc, displayValue: () => String(count()), items: [problemsRow(editor), ...items] };
}

/** Třída pro seznamy s více sloupci. Záhlaví sloupců ukazuje podle ní styles.css. */
const TABLE = "custom-calendars-table";

/** Řádek seznamu s vlastními políčky. */
function row(name: string, build: (setting: Setting) => void | (() => void)): SettingDefinition {
	return {
		name,
		searchable: false,
		render: (setting) => {
			prepareRow(setting);
			return build(setting);
		},
	};
}

// ---------- Aktuální datum ----------

function currentDateRow(editor: CalendarEditor): SettingDefinition {
	const cal = editor.entry.calendar;
	return {
		name: "Current date",
		aliases: ["today"],
		render: (setting) => {
			const describe = (): void => {
				const today = isValidDate(cal, cal.current) ? formatDate(cal, cal.current) : "this date does not exist";
				setting.setDesc(`Today in your world: ${today}. You can also set it by right-clicking a day in the calendar.`);
			};
			describe();
			dateFields(setting, cal, cal.current, (date) => {
				cal.current = date;
				editor.changed();
			});
			return editor.onChanged(describe);
		},
	};
}

function monthNames(cal: CalendarDef): string[] {
	return cal.months.map((_, i) => monthName(cal, i + 1));
}

// ---------- Dny týdne ----------

function weekdaysPage(editor: CalendarEditor): SettingDefinitionPage {
	const { entry } = editor;
	const cal = entry.calendar;
	return subpage(editor, "Weekdays", "Day names and how weeks run.", () => cal.weekdays.length, [
		{
			name: "How weekdays work",
			searchable: false,
			desc: "A week can have any number of days. The short name is optional and shows in narrow calendars; leave it empty to use the beginning of the name.",
		},
		{
			type: "list",
			cls: TABLE,
			heading: "Days of the week",
			addItem: {
				name: "Add weekday",
				action: () => {
					const next = addWeekday(cal);
					editor.replace(next, next.weekdays.at(-1));
				},
			},
			onReorder: (from, to) => editor.replace(moveWeekday(cal, from, to)),
			// Poslední položku smazat nejde, tak se u ní koš ani neukáže.
			onDelete: cal.weekdays.length > 1 ? (index) => editor.replace(removeWeekday(cal, index)) : undefined,
			items: cal.weekdays.map((day, i) =>
				row(`Weekday ${i + 1}`, (setting) => {
					const name = textField(setting, { label: "Name", placeholder: "Weekday name", wide: true }, day.name, (value) => {
						day.name = value;
						short.placeholder = shortHint();
						editor.changed();
					});
					editor.focusIfNew(day, name);
					// V prázdném políčku je vidět zkratka, která se místo ní použije.
					const shortHint = (): string => shortName(day.name) || "Short";
					const short = textField(setting, { label: "Short name", placeholder: shortHint() }, day.abbr, (value) => {
						day.abbr = value;
						editor.changed();
					});
					short.addClass("custom-calendars-short");
				}),
			),
		},
		{
			type: "group",
			heading: "Weeks",
			items: [
				{
					name: "First weekday",
					desc: "The weekday on which year 1 begins. All other dates are counted from it.",
					render: (setting) => {
						// Možnosti se plní znovu po každé změně, aby seznam ukazoval právě přepsané názvy.
						const fill = (): void => {
							setting.controlEl.empty();
							selectField(setting, { label: "First weekday" }, cal.weekdays.map((d) => d.name), cal.firstWeekday, (i) => {
								cal.firstWeekday = i;
								editor.changed();
							});
						};
						fill();
						return editor.onChanged(fill);
					},
				},
				{
					name: "Restart the week every month",
					desc: "Turn on if every month begins on the first weekday chosen above. Turn off if weeks run on from month to month, as they do in the real world.",
					control: { type: "toggle", key: controlKey(entry, "weekRestartsEachMonth") },
				},
			],
		},
	]);
}

// ---------- Měsíce ----------

function monthsPage(editor: CalendarEditor): SettingDefinitionPage {
	const cal = editor.entry.calendar;
	return subpage(editor, "Months", "Month names, lengths and leap days.", () => cal.months.length, [
		{
			name: "How months work",
			searchable: false,
			desc: "Add a festival that stands between months as a short month of its own. The calendar icon sets leap days. Settle the order before you add events: an event remembers the number of its month, not the name.",
		},
		{
			type: "list",
			cls: TABLE,
			heading: "Months of the year",
			addItem: {
				name: "Add month",
				action: () => {
					const next = addMonth(cal);
					editor.replace(next, next.months.at(-1));
				},
			},
			onReorder: (from, to) => editor.replace(moveMonth(cal, from, to)),
			onDelete: cal.months.length > 1 ? (index) => editor.replace(removeMonth(cal, index)) : undefined,
			items: cal.months.map((month, i) => row(`Month ${i + 1}`, (setting) => monthRow(editor, setting, month))),
		},
	]);
}

function monthRow(editor: CalendarEditor, setting: Setting, month: MonthDef): void {
	const name = textField(setting, { label: "Name", placeholder: "Month name", wide: true }, month.name, (value) => {
		month.name = value;
		editor.changed();
	});
	editor.focusIfNew(month, name);
	numberField(setting, { label: "Days", min: 1 }, month.length, (n) => {
		month.length = n;
		editor.changed();
	});
	const extraDays = unit(setting, "");
	extraDays.addClass("custom-calendars-extra-days");
	setting.addExtraButton((button) => {
		const refresh = (): void => {
			const { leap } = month;
			extraDays.setText(leap === undefined ? "" : `+${leap.extraDays}`);
			button.extraSettingsEl.toggleClass("is-active", leap !== undefined);
		};
		refresh();
		button
			.setIcon("calendar-plus")
			.setTooltip("Leap days")
			.onClick(() =>
				new LeapModal(editor.app, month, () => {
					refresh();
					editor.changed();
				}).open(),
			);
	});
}

// ---------- Éry ----------

function erasPage(editor: CalendarEditor): SettingDefinitionPage {
	const cal = editor.entry.calendar;
	return {
		...subpage(
			editor,
			"Eras",
			"How years are counted and written, such as 44 BC.",
			() => cal.eras.length,
			[
				{
					name: "How eras work",
					searchable: false,
					desc: "In the format, {{year}} stands for the number of the year; an empty format shows just the number. The first year says where an era begins, and numbering starts again from 1 there; leave it empty for the oldest era. Count down is for years that run backwards towards the next era, like BC.",
				},
				{
					type: "list",
					cls: TABLE,
					heading: "Eras from oldest to newest",
					addItem: {
						name: "Add era",
						action: () => {
							const era = { name: "", format: "", startYear: nextEraStart(cal) };
							editor.replace({ ...cal, eras: [...cal.eras, era] }, era);
						},
					},
					onReorder: (from, to) => editor.replace({ ...cal, eras: moveItem(cal.eras, from, to) }),
					onDelete:
						cal.eras.length > 1
							? (index) => editor.replace({ ...cal, eras: cal.eras.filter((_, i) => i !== index) })
							: undefined,
					items: cal.eras.map((era, i) =>
						row(`Era ${i + 1}`, (setting) => {
							const name = textField(setting, { label: "Name", placeholder: "Era name", wide: true }, era.name, (value) => {
								era.name = value;
								editor.changed();
							});
							editor.focusIfNew(era, name);
							textField(setting, { label: "Format", placeholder: "{{year}}", wide: true }, era.format, (value) => {
								era.format = value;
								editor.changed();
							});
							optionalNumberField(setting, { label: "First year", placeholder: "None" }, era.startYear, (n) => {
								if (n === undefined) delete era.startYear;
								else era.startYear = n;
								editor.changed();
							});
							selectField(setting, { label: "Years" }, ["Count up", "Count down"], era.reverse === true ? 1 : 0, (choice) => {
								if (choice === 1) era.reverse = true;
								else delete era.reverse;
								editor.changed();
							});
						}),
					),
				},
			],
		),
		// U ér je užitečnější vidět jejich názvy než počet.
		displayValue: () => cal.eras.map((era) => displayName(era.name)).join(", "),
	};
}

/** Nová éra začíná až po poslední existující, aby kalendář nebyl hned po přidání neplatný. */
function nextEraStart(cal: CalendarDef): number {
	const last = cal.eras.at(-1)?.startYear;
	return Math.max(cal.current.year, last === undefined ? 1 : last + 1);
}

// ---------- Roční období ----------

/** Barvy pro nově přidaná období, aby se od sebe hned lišila. */
const SEASON_COLORS = ["#4caf50", "#fbc02d", "#f57c00", "#29b6f6"];

function seasonsPage(editor: CalendarEditor): SettingDefinitionPage {
	const cal = editor.entry.calendar;
	return subpage(editor, "Seasons", "The colored lines above the days.", () => cal.seasons.length, [
		{
			name: "How seasons work",
			searchable: false,
			desc: "A season lasts until the next one begins, even across the end of the year. Add each season once; the order does not matter.",
		},
		{
			type: "list",
			cls: TABLE,
			heading: "Seasons of the year",
			emptyState: "No seasons yet.",
			addItem: {
				name: "Add season",
				action: () => {
					const count = cal.seasons.length;
					const color = SEASON_COLORS[count % SEASON_COLORS.length] ?? "#4caf50";
					const season = { name: "", color, month: 1, day: 1 };
					editor.replace({ ...cal, seasons: [...cal.seasons, season] }, season);
				},
			},
			onDelete: (index) => editor.replace({ ...cal, seasons: cal.seasons.filter((_, i) => i !== index) }),
			items: cal.seasons.map((season, i) =>
				row(`Season ${i + 1}`, (setting) => {
					colorField(setting, { label: "Color" }, season.color, (value) => {
						season.color = value;
						editor.changed();
					});
					const name = textField(setting, { label: "Name", placeholder: "Season name", wide: true }, season.name, (value) => {
						season.name = value;
						editor.changed();
					});
					editor.focusIfNew(season, name);
					selectField(setting, { label: "First month" }, monthNames(cal), season.month - 1, (index) => {
						season.month = index + 1;
						editor.changed();
					});
					numberField(setting, { label: "First day", min: 1 }, season.day, (n) => {
						season.day = n;
						editor.changed();
					});
				}),
			),
		},
	]);
}

// ---------- Měsíce na obloze ----------

function moonsPage(editor: CalendarEditor): SettingDefinitionPage {
	const cal = editor.entry.calendar;
	return subpage(editor, "Moons", "Phases shown in the day view.", () => cal.moons.length, [
		{
			name: "How moons work",
			searchable: false,
			desc: "The cycle is the number of days from one new moon to the next. The offset moves the phases to later days. Both can have decimals. The moon icon is for a moon whose phases are not spread evenly. The day view shows the result for any date.",
		},
		{
			type: "list",
			cls: TABLE,
			heading: "Moons in the sky",
			emptyState: "No moons yet.",
			addItem: {
				name: "Add moon",
				action: () => {
					const moon = {
						name: "",
						cycle: 28,
						offset: 0,
						faceColor: "#ffffff",
						shadowColor: "#000000",
					};
					editor.replace({ ...cal, moons: [...cal.moons, moon] }, moon);
				},
			},
			onReorder: (from, to) => editor.replace({ ...cal, moons: moveItem(cal.moons, from, to) }),
			onDelete: (index) => editor.replace({ ...cal, moons: cal.moons.filter((_, i) => i !== index) }),
			items: cal.moons.map((moon, i) =>
				row(`Moon ${i + 1}`, (setting) => {
					const name = textField(setting, { label: "Name", placeholder: "Moon name", wide: true }, moon.name, (value) => {
						moon.name = value;
						editor.changed();
					});
					editor.focusIfNew(moon, name);
					numberField(setting, { label: "Cycle", integer: false, min: 0 }, moon.cycle, (n) => {
						moon.cycle = n;
						editor.changed();
					});
					numberField(setting, { label: "Offset", integer: false }, moon.offset, (n) => {
						moon.offset = n;
						editor.changed();
					});
					colorField(setting, { label: "Lit" }, moon.faceColor, (value) => {
						moon.faceColor = value;
						editor.changed();
					});
					colorField(setting, { label: "Shadow" }, moon.shadowColor, (value) => {
						moon.shadowColor = value;
						editor.changed();
					});
					setting.addExtraButton((button) => {
						const refresh = (): void => {
							button.extraSettingsEl.toggleClass("is-active", moon.phaseDays !== undefined);
						};
						refresh();
						button
							.setIcon("moon")
							.setTooltip("Uneven phases")
							.onClick(() =>
								new PhasesModal(editor.app, moon, () => {
									refresh();
									editor.changed();
								}).open(),
							);
					});
				}),
			),
		},
	]);
}

// ---------- Kategorie událostí ----------

function categoriesPage(editor: CalendarEditor): SettingDefinitionPage {
	const cal = editor.entry.calendar;
	return subpage(editor, "Categories", "Kinds of events and their colors.", () => cal.categories.length, [
		{
			type: "list",
			cls: TABLE,
			heading: "Event categories",
			emptyState: "No categories yet.",
			addItem: {
				name: "Add category",
				action: () => {
					const category = { name: "", color: "#2196f3" };
					editor.replace({ ...cal, categories: [...cal.categories, category] }, category);
				},
			},
			onReorder: (from, to) => editor.replace({ ...cal, categories: moveItem(cal.categories, from, to) }),
			onDelete: (index) => editor.replace({ ...cal, categories: cal.categories.filter((_, i) => i !== index) }),
			items: cal.categories.map((category, i) =>
				row(`Category ${i + 1}`, (setting) => {
					colorField(setting, { label: "Color" }, category.color, (value) => {
						category.color = value;
						editor.changed();
					});
					const name = textField(setting, { label: "Name", placeholder: "Category name", wide: true }, category.name, (value) => {
						category.name = value;
						editor.changed();
					});
					editor.focusIfNew(category, name);
				}),
			),
		},
	]);
}
