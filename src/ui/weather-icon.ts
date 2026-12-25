import { setIcon } from "obsidian";
import type { Sky } from "../core/types";

const ICONS: Record<Sky, string> = {
  clear: "sun",
  partlyCloudy: "cloud-sun",
  overcast: "cloud",
  fog: "cloud-fog",
  lightRain: "cloud-drizzle",
  heavyRain: "cloud-rain-wind",
  thunderstorm: "cloud-lightning",
  lightSnow: "cloud-snow",
  heavySnow: "snowflake",
  blizzard: "snowflake",
};

export function weatherIcon(parent: HTMLElement, sky: Sky): void {
  setIcon(parent.createSpan({ cls: "custom-calendars-weather-icon", attr: { "aria-hidden": "true" } }), ICONS[sky]);
}
