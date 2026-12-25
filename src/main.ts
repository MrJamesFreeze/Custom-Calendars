import { Plugin, debounce } from "obsidian";
import { offerRenames } from "./events/apply-renames";
import { openAddEvent } from "./events/event-actions";
import { EventIndex } from "./events/event-index";
import { EVENT_PROPERTY_TYPE, registerEventWidget } from "./events/property-widget";
import { type CustomCalendarsSettings, defaultSettings, normalizeSettings } from "./settings/data";
import { type NameSnapshot, takeNames } from "./settings/renames";
import { CustomCalendarsSettingTab } from "./settings/tab";
import { CalendarState } from "./state";
import { CALENDAR_VIEW_TYPE, CalendarBasesView, calendarViewOptions } from "./views/calendar-view";
import { DayView } from "./views/day-view";
import { DAY_VIEW_TYPE, openDayView } from "./views/day-view-type";
import { HOVER_SOURCE } from "./views/shared";
import { reopenStaleViews } from "./views/stale-views";

/**
 * Vstupní bod pluginu. Obsidian vytvoří jednu instanci při zapnutí pluginu a zavolá onload.
 * Tady zůstává jen životní cyklus: načtení a ukládání nastavení a registrace záložky nastavení, pohledů a příkazu.
 */
export default class CustomCalendarsPlugin extends Plugin {
	override settings: CustomCalendarsSettings = defaultSettings();

	/** Vybraný den a oznámení o změnách pro všechny otevřené pohledy. */
	readonly state = new CalendarState();

	/** Události ze všech poznámek, pro denní pohled. */
	readonly eventIndex = new EventIndex(this.app, () => this.settings);

	/** Názvy kalendářů a kategorií, na které se teď odkazují poznámky (viz src/settings/renames.ts). */
	private names: NameSnapshot = new Map();

	/** Umí Obsidian ukázat property event jako štítky? */
	private hasWidget = false;
	private typedProperty: string | undefined;

	private settingTab: CustomCalendarsSettingTab | undefined;

	/** Jsou v nastavení změny, které ještě nejsou na disku? */
	private unsaved = false;

	// Zápis na disk se odkládá o půl vteřiny po poslední změně, aby se při psaní nezapisovalo po každém písmenu.
	private readonly debouncedSave = debounce(() => void this.saveNow(), 500, true);

	override async onload(): Promise<void> {
		this.settings = normalizeSettings(await this.loadData());
		this.names = takeNames(this.settings);
		this.hasWidget = registerEventWidget(this);
		this.assignPropertyType();
		this.settingTab = new CustomCalendarsSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);
		this.registerBasesView(CALENDAR_VIEW_TYPE, {
			name: "Custom calendar",
			icon: "calendar-days",
			factory: (controller, containerEl) => new CalendarBasesView(controller, containerEl, this),
			options: () => calendarViewOptions(this),
		});

		this.addChild(this.eventIndex);
		this.registerView(DAY_VIEW_TYPE, (leaf) => new DayView(leaf, this));
		this.registerHoverLinkSource(HOVER_SOURCE, { display: "Custom Calendars", defaultMod: true });
		this.app.workspace.onLayoutReady(() => void reopenStaleViews(this.app));
		this.addRibbonIcon("calendar-1", "Open day view", () => void openDayView(this.app));
		this.addCommand({
			id: "open-day-view",
			name: "Open day view",
			callback: () => void openDayView(this.app),
		});
		this.addCommand({ id: "add-event", name: "Add event", callback: () => openAddEvent(this) });
		this.addCommand({
			id: "add-event-to-note",
			name: "Add event to the current note",
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (file?.extension !== "md") return false;
				if (!checking) openAddEvent(this, { file });
				return true;
			},
		});
	}

	/** Soubor s nastavením změnil někdo jiný, typicky synchronizace z druhého zařízení. */
	override async onExternalSettingsChange(): Promise<void> {
		this.settings = normalizeSettings(await this.loadData());
		this.names = takeNames(this.settings);
		this.assignPropertyType();
		this.settingTab?.update();
		this.eventIndex.reset();
		this.state.calendarsChanged();
	}

	/** Zavřela se záložka nastavení. Až teď je jasné, jak přejmenování dopadla; při psaní by se řešilo každé písmeno. */
	settingsClosed(): void {
		this.assignPropertyType();
		const before = this.names;
		this.names = takeNames(this.settings);
		// Okno nastavení se právě zavírá, dotaz se proto otevře o chvilku později v hlavním okně.
		window.setTimeout(() => offerRenames(this.app, this.settings, before), 100);
	}

	/** Řekne Obsidianu, že property s událostmi má vlastní typ, aby se to nemuselo nastavovat ručně. */
	private assignPropertyType(): void {
		const { eventProperty } = this.settings;
		if (!this.hasWidget || this.typedProperty === eventProperty) return;
		this.typedProperty = eventProperty;
		this.registerPropertyType(eventProperty, EVENT_PROPERTY_TYPE);
	}

	override onunload(): void {
		// Změny, které ještě čekají na zápis, se uloží hned.
		void this.saveNow();
		this.state.shutDown();
	}

	/** Uloží nastavení za chvíli (po dopsání) a překreslí pohledy. Volá se po každé změně kalendářů. */
	requestSave(): void {
		this.unsaved = true;
		this.debouncedSave();
		this.eventIndex.reset();
		this.state.calendarsChanged();
	}

	/** Uloží nastavení okamžitě. Beze změn nezapisuje, aby nepřepsal soubor, který mezitím změnila třeba synchronizace. */
	async saveNow(): Promise<void> {
		this.debouncedSave.cancel();
		if (!this.unsaved) return;
		this.unsaved = false;
		await this.saveData(this.settings);
	}
}
