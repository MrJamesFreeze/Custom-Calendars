// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventIndex } from "../src/events/event-index";
import { defaultSettings } from "../src/settings/data";
import { greyhawk } from "./greyhawk-campaign";
import { Events } from "./mocks/obsidian";

describe("events hidden by a tag", () => {
  const entry = { id: "a", calendar: structuredClone(greyhawk) };
  const note = (name: string, ...tags: string[]) => ({
    frontmatter: { event: { date: { year: 996, month: 2, day: 19 }, name, calendar: "Greyhawk" } },
    tags: tags.map((tag) => ({ tag })),
  });

  function open(hiddenTags: string[]) {
    const settings = { ...defaultSettings(), calendars: [entry], hiddenTags };
    const notes: Record<string, ReturnType<typeof note>> = {
      "Feast.md": note("Feast"),
      "Session 1.md": note("Session 1", "#Session/greyhawk"),
    };
    const files = Object.keys(notes).map((path) => ({ path, basename: path }));
    const metadataCache = Object.assign(new Events(), { getFileCache: ({ path }: { path: string }) => notes[path], offref: vi.fn() });
    const app = { metadataCache, vault: Object.assign(new Events(), { getMarkdownFiles: () => files }) };
    const index = new EventIndex(app as never, () => settings);
    index.onload();
    const redraw = vi.fn();
    index.onChange(redraw);
    const change = (path: string, changed: ReturnType<typeof note>): void => {
      notes[path] = changed;
      metadataCache.trigger("changed", { path }, "", changed);
      vi.runAllTimers();
    };
    return { index, settings, redraw, change, names: () => index.get(entry).map(({ name }) => name) };
  }

  beforeEach(() => void vi.useFakeTimers());

  it("leaves them out of the views, but the settings still know about them", () => {
    const { index, names } = open(["session"]);
    expect(names()).toEqual(["Feast"]);
    expect(index.getAll(entry).map(({ name }) => name)).toEqual(["Feast", "Session 1"]);
  });

  it("shows everything without hidden tags", () => {
    expect(open([]).names()).toEqual(["Feast", "Session 1"]);
  });

  it("follows a change of tags in a note, but only of those that matter", () => {
    const { names, redraw, change } = open(["session"]);
    names();
    change("Feast.md", note("Feast", "#town"));
    expect(redraw).not.toHaveBeenCalled();
    change("Feast.md", note("Feast", "#session"));
    expect(redraw).toHaveBeenCalledOnce();
    expect(names()).toEqual([]);
    change("Session 1.md", note("Session 1"));
    expect(names()).toEqual(["Session 1"]);
  });
});
