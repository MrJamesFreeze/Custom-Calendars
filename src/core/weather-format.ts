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

/** A temperature in a unit = degrees Celsius * scale + zero. */
export const UNITS: Record<TemperatureUnit, { name: string; symbol: string; scale: number; zero: number }> = {
  celsius: { name: "Celsius", symbol: "°C", scale: 1, zero: 0 },
  fahrenheit: { name: "Fahrenheit", symbol: "°F", scale: 9 / 5, zero: 32 },
  kelvin: { name: "Kelvin", symbol: "K", scale: 1, zero: 273.15 },
};

export const isTemperatureUnit = (value: unknown): value is TemperatureUnit => typeof value === "string" && Object.hasOwn(UNITS, value);

/** The nearest whole number in the given unit. */
export function toUnit(celsius: number, unit: TemperatureUnit): number {
  const { scale, zero } = UNITS[unit];
  const rounded = Math.round(celsius * scale + zero);
  return rounded === 0 ? 0 : rounded; // JavaScript also has -0, which would be written with a minus
}

export function toCelsius(value: number, unit: TemperatureUnit): number {
  const { scale, zero } = UNITS[unit];
  return (value - zero) / scale;
}

/** A difference of two temperatures, such as "10 degrees warmer". It has the same size in degrees Celsius and in kelvins. */
export const differenceToUnit = (celsius: number, unit: TemperatureUnit): number => Math.round(celsius * UNITS[unit].scale);
export const differenceToCelsius = (value: number, unit: TemperatureUnit): number => value / UNITS[unit].scale;

const wholeNumber = (celsius: number, unit: TemperatureUnit): string => String(toUnit(celsius, unit)).replace("-", "\u2212");

/** "−14 °C" */
export function formatTemperature(celsius: number, unit: TemperatureUnit): string {
  return `${wholeNumber(celsius, unit)}\u00a0${UNITS[unit].symbol}`;
}

/** "−14°", for places with little space. Kelvins are not degrees, so they keep their symbol: "259 K". */
export function formatDegrees(celsius: number, unit: TemperatureUnit): string {
  return unit === "kelvin" ? formatTemperature(celsius, unit) : `${wholeNumber(celsius, unit)}°`;
}

/** "−14 °C, blizzard" */
export function formatWeather({ temperature, sky }: Pick<Weather, "temperature" | "sky">, unit: TemperatureUnit): string {
  return `${formatTemperature(temperature, unit)}, ${SKY_NAMES[sky].toLowerCase()}`;
}
