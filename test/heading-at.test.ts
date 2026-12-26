import { describe, expect, it } from "vitest";
import { headingAt } from "../src/core/heading-at";

describe("heading at a line of a note", () => {
  const lines = [
    "---", // 0
    "# a comment in the properties",
    "---",
    "Before the first heading.", // 3
    "# Session",
    "text", // 5
    "## Bridge ##",
    "text",
    "```yaml", // 8
    "# a comment in the code",
    "~~~",
    "```",
    "still at the bridge #tag", // 12
    "#tag at the beginning",
    "### Inn: the [[Soud]] #2", // 14
    "##",
    "text",
  ];
  const at = (line: number): string | undefined => headingAt(lines, line);

  it("is the nearest one above", () => {
    expect([4, 5, 7, 14, 16].map(at)).toEqual(["Session", "Session", "Bridge", "Inn: the [[Soud]] #2", "Inn: the [[Soud]] #2"]);
  });

  it("ignores # in properties, in code and in tags", () => {
    expect([1, 3].map(at)).toEqual([undefined, undefined]);
    expect([9, 12, 13].map(at)).toEqual(["Bridge", "Bridge", "Bridge"]);
  });

  it("copes with notes that are empty or unfinished", () => {
    expect(headingAt([], 0)).toBeUndefined();
    expect(headingAt([""], 0)).toBeUndefined();
    expect(headingAt(["---", "# Not closed"], 1)).toBe("Not closed");
    expect(headingAt(["# One", "```", "# code"], 2)).toBe("One");
  });
});
