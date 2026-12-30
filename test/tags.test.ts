import { describe, expect, it } from "vitest";
import { hasTag, parseTags, uniqueTags } from "../src/core/tags";

describe("tags of notes", () => {
  it("reads one or more typed tags, with and without the hash sign", () => {
    expect(["#session", " session ", "#a/b, c", "", "# ,"].map(parseTags)).toEqual([["session"], ["session"], ["a/b", "c"], [], []]);
  });

  it("lists tags of the vault once, with the ones that they are nested in", () => {
    expect(uniqueTags(["#session/one-shot", "#NPC", "#npc", "#Session"])).toEqual(["NPC", "session", "session/one-shot"]);
  });

  it("finds the tag, the ones nested in it and any letter case", () => {
    for (const tag of ["#session", "#Session", "#session/greyhawk"]) expect(hasTag(["#npc", tag], ["secret", "Session"])).toBe(true);
  });

  it("does not take a similar or a parent tag for it", () => {
    expect(hasTag(["#sessions", "#my/session"], ["session"])).toBe(false);
    expect(hasTag(["#session"], ["session/greyhawk"])).toBe(false);
    expect(hasTag(["#session"], [])).toBe(false);
    expect(hasTag([], ["session"])).toBe(false);
  });
});
