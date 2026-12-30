import type { Component } from "obsidian";

/** What a week or a month leaves out when its days are too narrow. The classes are described in styles.css. */
const SHORT_NAMES = "mod-short-weekdays";
const NO_DEGREES = "mod-no-degrees";
const NO_WEATHER = "mod-no-weather";

/**
 * Makes the weekdays and the weather fit in narrow days. When one of them does not fit, all of them change, because
 * a mix of short and long ones would look like a mistake. `rendered` is the lifetime of the grid.
 */
export function fitDays(rendered: Component, grid: HTMLElement): void {
  const isTooWide = (selector: string): boolean =>
    Array.from(grid.querySelectorAll(selector)).some((el) => el.scrollWidth > el.clientWidth);

  const fit = (): void => {
    // First everything as if there was enough space, and then only the steps that are needed.
    grid.removeClasses([SHORT_NAMES, NO_DEGREES, NO_WEATHER]);
    if (isTooWide(".custom-calendars-weekday")) grid.addClass(SHORT_NAMES);
    // The weather takes the space it needs, so when there is not enough of it, the number is what does not fit.
    // Sessions are between them. They make the weather shorter too, but do not hide it: some of many may be cut off instead.
    if (isTooWide(".custom-calendars-day-number") || isTooWide(".custom-calendars-day-sessions")) grid.addClass(NO_DEGREES);
    if (isTooWide(".custom-calendars-day-number")) grid.addClass(NO_WEATHER);
  };

  // It is also called right after it starts to observe, before the grid is painted.
  const observer = new ResizeObserver(fit);
  observer.observe(grid);
  rendered.register(() => observer.disconnect());
}
