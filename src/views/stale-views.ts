import type { App } from "obsidian";

// Obsidian při vypnutí (a tedy i při aktualizaci) pluginu nechá otevřené pohledy v Bases běžet dál.
// Takový pohled by patřil už vypnutému pluginu: neviděl by nová nastavení a mohl by je přepsat starými.
// Proto se při vypnutí označí jako zastaralý a přestane reagovat, a po zapnutí se jeho okno otevře znovu.

export const STALE_CLASS = "mod-stale";

export async function reopenStaleViews(app: App): Promise<void> {
	for (const leaf of app.workspace.getLeavesOfType("bases")) {
		if (leaf.view.containerEl.querySelector(`.custom-calendars-view.${STALE_CLASS}`) === null) continue;
		const state = leaf.getViewState();
		// Stejný typ pohledu by Obsidian nechal být, oklika přes prázdné okno ho přinutí vytvořit nový.
		await leaf.setViewState({ type: "empty" });
		await leaf.setViewState(state);
	}
}
