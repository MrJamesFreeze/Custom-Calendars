import { describe, expect, it } from "vitest";
import { SEASON_COLORS, colorDistance, distinctColor } from "../src/core/colors";
import { eberron } from "../src/presets/eberron";
import { exandria } from "../src/presets/exandria";
import { faerun } from "../src/presets/faerun";
import { gregorian } from "../src/presets/gregorian";
import { greyhawk } from "../src/presets/greyhawk";
import { krynn } from "../src/presets/krynn";
import { tamriel } from "../src/presets/tamriel";

/** Repeatable "random" numbers, so that the test never fails by chance. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

const nearest = (color: string, others: string[]): number => Math.min(...others.map((o) => colorDistance(color, o) ?? Infinity));

describe("distinctColor", () => {
  it("returns a color for the color picker, a different one each time", () => {
    const random = seeded(1);
    const colors = Array.from({ length: 20 }, () => distinctColor([], random));
    for (const color of colors) expect(color).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(colors).size).toBe(20);
  });

  it("keeps away from the colors in use", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const random = seeded(seed);
      const used: string[] = [];
      for (let i = 0; i < 8; i++) {
        const color = distinctColor(used, random);
        // The presets had two seasons at a distance of 0.007, which looked the same.
        if (i > 0) expect(nearest(color, used)).toBeGreaterThan(0.05);
        used.push(color);
      }
    }
  });

  it("ignores colors that it cannot read", () => {
    expect(distinctColor(["red", "", "#fff"], seeded(1))).toBe(distinctColor([], seeded(1)));
  });
});

describe("seasons of the presets", () => {
  it.each([greyhawk, gregorian, faerun, eberron, krynn, exandria, tamriel])("$name has seasons that are easy to tell apart", ({ seasons }) => {
    const colors = seasons.map((s) => s.color);
    colors.forEach((color, i) => expect(nearest(color, colors.filter((_, j) => j !== i))).toBeGreaterThan(0.1));
    for (const color of colors) expect(Object.values(SEASON_COLORS)).toContain(color);
  });
});
