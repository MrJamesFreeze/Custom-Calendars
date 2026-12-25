import { type MoonPhase, moonLitPath } from "../core/moons";
import type { MoonDef } from "../core/types";

const RADIUS = 10;

/** Draws a moon in the given phase with its own colors. */
export function moonIcon(parent: HTMLElement, moon: MoonDef, phase: MoonPhase): void {
  const size = RADIUS + 1; // a margin around the disc, so that the outline is not cut off
  const svg = parent.createSvg("svg", {
    cls: "custom-calendars-moon-icon",
    attr: { viewBox: `${-size} ${-size} ${2 * size} ${2 * size}`, "aria-hidden": "true" },
  });
  svg.createSvg("circle", { attr: { r: RADIUS, fill: moon.shadowColor } });
  svg.createSvg("path", { attr: { d: moonLitPath(phase.fraction, RADIUS), fill: moon.faceColor } });
  svg.createSvg("circle", { cls: "custom-calendars-moon-outline", attr: { r: RADIUS } });
}
