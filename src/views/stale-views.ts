import type { App } from "obsidian";

// When a plugin is turned off (which includes updates), Obsidian leaves its open views in Bases running.
// Such a view would belong to a plugin that is already off: it would not see new settings and could overwrite them with old ones.
// That is why it is marked as stale when the plugin turns off and stops reacting, and its window is opened again when the plugin turns on.

export const STALE_CLASS = "mod-stale";

export async function reopenStaleViews(app: App): Promise<void> {
  for (const leaf of app.workspace.getLeavesOfType("bases")) {
    if (leaf.view.containerEl.querySelector(`.custom-calendars-view.${STALE_CLASS}`) === null) continue;
    const state = leaf.getViewState();
    // Obsidian would keep a view of the same type, going through an empty view makes it create a new one.
    await leaf.setViewState({ type: "empty" });
    await leaf.setViewState(state);
  }
}
