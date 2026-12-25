import type { App } from "obsidian";

export const DAY_VIEW_TYPE = "custom-calendars-day";

/** Opens the day view in the right sidebar. When it is already open somewhere, only reveals it and does not create another one. */
export async function openDayView(app: App): Promise<void> {
  const existing = app.workspace.getLeavesOfType(DAY_VIEW_TYPE)[0];
  if (existing !== undefined) await app.workspace.revealLeaf(existing);
  else await app.workspace.ensureSideLeaf(DAY_VIEW_TYPE, "right", { active: false, reveal: true });
}
