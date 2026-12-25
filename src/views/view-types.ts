import type { App } from "obsidian";

export const DAY_VIEW_TYPE = "custom-calendars-day";
export const CALENDAR_VIEW_TYPE = "custom-calendars-calendar";

export const openDayView = (app: App): Promise<void> => openInSidebar(app, DAY_VIEW_TYPE);
export const openCalendarView = (app: App): Promise<void> => openInSidebar(app, CALENDAR_VIEW_TYPE);

/** Opens a view in the right sidebar. When it is already open somewhere, only reveals it and does not create another one. */
async function openInSidebar(app: App, type: string): Promise<void> {
  const existing = app.workspace.getLeavesOfType(type)[0];
  if (existing !== undefined) await app.workspace.revealLeaf(existing);
  else await app.workspace.ensureSideLeaf(type, "right", { active: false, reveal: true });
}
