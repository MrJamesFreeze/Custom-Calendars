// Random numbers for the weather. Nothing is remembered: the same seed and day always give the same number, so any day
// can be computed on its own, in any order. It is like `new Random(seed)` in C#, only without the sequence.

/** A random number from 0 to 1. `channel` separates independent rows of numbers, e.g. temperature and wind. */
function random(seed: number, channel: number, index: number): number {
  // Mixes the bits of the three numbers so that neighbors have nothing in common. The constants only have to be odd and large.
  let h = (seed ^ Math.imul(channel + 1, 0x9e3779b1) ^ Math.imul(index, 0x85ebca6b)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** A random number with the normal distribution: mostly around 0, rarely beyond -2 and 2 (the Box-Muller method). */
function normal(seed: number, channel: number, index: number): number {
  const distance = Math.sqrt(-2 * Math.log(1 - random(seed, channel, 2 * index)));
  return distance * Math.cos(2 * Math.PI * random(seed, channel, 2 * index + 1));
}

/** A new random value every `step` days and a smooth transition between them. */
function wave(seed: number, channel: number, day: number, step: number): number {
  const index = Math.floor(day / step);
  const position = day / step - index;
  const weight = smooth(position);
  const mixed = (1 - weight) * normal(seed, channel, index) + weight * normal(seed, channel, index + 1);
  // An average of two random numbers is closer to 0 than each of them. This returns it to the original range.
  return mixed / Math.hypot(1 - weight, weight);
}

/** Slow changes over several days with small daily ones on top. The result has the normal distribution. */
export function smoothNoise(seed: number, channel: number, day: number, days: number): number {
  const slow = 0.85;
  const daily = Math.sqrt(1 - slow * slow);
  return slow * wave(seed, channel, day, days) + daily * wave(seed, channel + 100, day, 1);
}

/** Converts a number with the normal distribution to one from 0 to 1 where all values are equally likely. */
export function toUniform(value: number): number {
  // An approximation of the distribution function (Abramowitz and Stegun 7.1.26), exact to seven decimal places.
  const t = 1 / (1 + (0.3275911 * Math.abs(value)) / Math.SQRT2);
  const polynomial = (((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592;
  const upper = 1 - (polynomial * t * Math.exp((-value * value) / 2)) / 2;
  return value < 0 ? 1 - upper : upper;
}

/** From 0 to 1 with a slow start and end. */
export const smooth = (x: number): number => x * x * (3 - 2 * x);
