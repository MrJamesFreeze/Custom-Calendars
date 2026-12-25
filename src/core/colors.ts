// Colors of seasons and event categories. All of them are written as "#rrggbb", the format of the color picker.

/** Calm colors that are easy to tell apart, for color blind people too. The presets and new seasons use them. */
export const SEASON_COLORS = {
  spring: "#7dba84",
  earlySummer: "#e8cf72",
  summer: "#e0894f",
  autumn: "#a65a4e",
  winter: "#6ea6d0",
};

/** How many random colors are tried before the best one is chosen. */
const ATTEMPTS = 30;

/**
 * A random color that differs from the ones already in use: of several random colors, takes the one that is the furthest
 * from its nearest neighbor. Colors that cannot be read are ignored. `random` can be replaced in tests.
 */
export function distinctColor(used: readonly string[], random: () => number = Math.random): string {
  const neighbors = used.map(toLab).filter((lab) => lab !== undefined);
  let best = "";
  let bestDistance = -1;
  for (let i = 0; i < ATTEMPTS; i++) {
    // Any hue, but never too gray, too vivid, too dark or too light.
    const color = hslToHex(random() * 360, 0.45 + random() * 0.25, 0.5 + random() * 0.15);
    const distance = Math.min(...neighbors.map((other) => distanceBetween(toLab(color) ?? other, other)));
    if (distance > bestDistance) {
      best = color;
      bestDistance = distance;
    }
  }
  return best;
}

/** How different two colors look (0 = the same). Undefined when one of them is not written as "#rrggbb". */
export function colorDistance(a: string, b: string): number | undefined {
  const [labA, labB] = [toLab(a), toLab(b)];
  return labA === undefined || labB === undefined ? undefined : distanceBetween(labA, labB);
}

type Lab = readonly [number, number, number];

const distanceBetween = (a: Lab, b: Lab): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * Converts a color to OKLab, where the distance of two points matches how different the colors look to the eye.
 * It does not in RGB: two greens can be far apart there and still look the same. The numbers come from the definition of OKLab.
 */
function toLab(hex: string): Lab | undefined {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (match === null) return undefined;
  const channel = (index: number): number => {
    const value = parseInt(match[index] ?? "0", 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [channel(1), channel(2), channel(3)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Hue in degrees, saturation and lightness from 0 to 1. */
function hslToHex(hue: number, saturation: number, lightness: number): string {
  const strength = saturation * Math.min(lightness, 1 - lightness);
  const channel = (n: number): string => {
    const k = (n + hue / 30) % 12;
    const value = lightness - strength * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255).toString(16).padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}
