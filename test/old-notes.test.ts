// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { offerAfterUpdate } from "../src/events/old-notes";
import { Events, openedModals } from "./mocks/obsidian";

/** One note with one event, as Obsidian knows it right now. */
function setUp(event: object, oldNotes = true) {
  const known = { event };
  const metadataCache = Object.assign(new Events(), {
    offref: vi.fn(),
    getFileCache: () => ({ frontmatter: { event: known.event } }),
  });
  const plugin = {
    app: { metadataCache, vault: { getMarkdownFiles: () => [{ path: "Session.md" }] } },
    settings: { eventProperty: "event", oldNotes },
    registerEvent: vi.fn(),
    requestSave: vi.fn(),
  };
  offerAfterUpdate(plugin as never);
  return { known, plugin, finishReading: () => metadataCache.trigger("resolved") };
}

describe("the offer to convert notes after an update", () => {
  beforeEach(() => {
    openedModals.length = 0;
  });

  it("comes right away, and again until the notes are converted", () => {
    const { plugin } = setUp({ campaign: "Shadows" });
    expect(openedModals.map(({ title }) => title)).toEqual(["Update event notes"]);
    expect(plugin.settings.oldNotes).toBe(true);
  });

  it("waits for notes that Obsidian has not read yet", () => {
    const { known, plugin, finishReading } = setUp({ story: "Shadows" });
    expect(openedModals).toHaveLength(0);
    expect(plugin.settings.oldNotes).toBe(true);
    known.event = { campaign: "Shadows" };
    finishReading();
    expect(openedModals).toHaveLength(1);
    expect(plugin.settings.oldNotes).toBe(true);
  });

  it("stops once all notes are read and there is nothing to convert", () => {
    const { plugin, finishReading } = setUp({ story: "Shadows" });
    finishReading();
    expect(openedModals).toHaveLength(0);
    expect(plugin.settings.oldNotes).toBe(false);
    expect(plugin.requestSave).toHaveBeenCalledOnce();
  });

  it("does not come without an update", () => {
    setUp({ campaign: "Shadows" }, false).finishReading();
    expect(openedModals).toHaveLength(0);
  });
});