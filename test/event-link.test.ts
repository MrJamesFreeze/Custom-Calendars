// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { hasHeading, headingsOf, noteLink, openNote } from "../src/events/event-link";

describe("opening the note of an event", () => {
  const file = { path: "Sessions/Session 12.md" } as never;
  const appWith = (...headings: string[]) => {
    const openLinkText = vi.fn();
    const getFileCache = () => ({ headings: headings.map((heading) => ({ heading })) });
    return { app: { metadataCache: { getFileCache }, workspace: { openLinkText } } as never, openLinkText };
  };

  it("leads to the heading", () => {
    const { app, openLinkText } = appWith("Bridge", "Inn: the evening");
    expect(noteLink(app, file, "Bridge")).toBe("Sessions/Session 12.md#Bridge");
    expect(noteLink(app, file, "Inn: the evening")).toBe("Sessions/Session 12.md#Inn the evening");
    openNote(app, new MouseEvent("click", { ctrlKey: true }), file, "Bridge");
    expect(openLinkText).toHaveBeenCalledWith("Sessions/Session 12.md#Bridge", "", true);
  });

  it("leads to the beginning without a heading, or when the note does not have it", () => {
    const { app } = appWith("Bridge");
    expect(noteLink(app, file)).toBe("Sessions/Session 12.md");
    expect(noteLink(app, file, "Tavern")).toBe("Sessions/Session 12.md");
    expect(hasHeading(app, file, "Tavern")).toBe(false);
    expect(hasHeading({ metadataCache: { getFileCache: () => null } } as never, file, "Bridge")).toBe(false);
  });

  it("offers every heading once, because a link leads to the first one", () => {
    expect(headingsOf(appWith("Bridge", "Inn", "bridge", "").app, file)).toEqual(["Bridge", "Inn"]);
  });
});
