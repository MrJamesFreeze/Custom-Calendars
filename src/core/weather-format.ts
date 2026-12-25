import type { Sky, TemperatureUnit, Wind } from "./types";
import type { Weather } from "./weather";

// Texts of the weather. Temperatures are always kept in degrees Celsius, the unit only changes how they are written.

/** In the order in which the form offers them. */
export const SKY_NAMES: Record<Sky, string> = {
  clear: "Clear",
  partlyCloudy: "Partly cloudy",
  overcast: "Overcast",
  fog: "Fog",
  lightRain: "Light rain",
  heavyRain: "Heavy rain",
  thunderstorm: "Thunderstorm",
  lightSnow: "Light snow",
  heavySnow: "Heavy snow",
  blizzard: "Blizzard",
};

export const WIND_NAMES: Record<Wind, string> = { calm: "Calm", breeze: "Breeze", strong: "Strong wind", gale: "Gale" };

export const UNIT_SYMBOLS: Record<TemperatureUnit, string> = { celsius: "°C", fahrenheit: "°F" };

/** A whole number in the given unit. */
export function toUnit(celsius: number, unit: TemperatureUnit): number {
  const rounded = Math.round(unit === "celsius" ? celsius : (celsius * 9) / 5 + 32);
  return rounded === 0 ? 0 : rounded; // JavaScript also has -0, which would be written with a minus
}

export function toCelsius(value: number, unit: TemperatureUnit): number {
  return unit === "celsius" ? value : ((value - 32) * 5) / 9;
}

/** "−14 °C" */
export function formatTemperature(celsius: number, unit: TemperatureUnit): string {
  return `${formatDegrees(celsius, unit).slice(0, -1)}\u00a0${UNIT_SYMBOLS[unit]}`;
}

/** "−14°", for places with little space */
export function formatDegrees(celsius: number, unit: TemperatureUnit): string {
  return `${String(toUnit(celsius, unit)).replace("-", "\u2212")}°`;
}

/** "−14 °C, blizzard" */
export function formatWeather({ temperature, sky }: Pick<Weather, "temperature" | "sky">, unit: TemperatureUnit): string {
  return `${formatTemperature(temperature, unit)}, ${SKY_NAMES[sky].toLowerCase()}`;
}
