import { type MoonPhase, moonLitPath } from "../core/moons";
import type { MoonDef } from "../core/types";

const RADIUS = 10;

/** Nakreslí měsíc v dané fázi jeho vlastními barvami. */
export function moonIcon(parent: HTMLElement, moon: MoonDef, phase: MoonPhase): void {
	const size = RADIUS + 1; // okraj kolem kotouče, aby se obrys neořízl
	const svg = parent.createSvg("svg", {
		cls: "custom-calendars-moon-icon",
		attr: { viewBox: `${-size} ${-size} ${2 * size} ${2 * size}`, "aria-hidden": "true" },
	});
	svg.createSvg("circle", { attr: { r: RADIUS, fill: moon.shadowColor } });
	svg.createSvg("path", { attr: { d: moonLitPath(phase.fraction, RADIUS), fill: moon.faceColor } });
	svg.createSvg("circle", { cls: "custom-calendars-moon-outline", attr: { r: RADIUS } });
}
