import type { Component } from "obsidian";

const SMALLEST = 0.6;

/**
 * Keeps text on one line: when it does not fit, makes the font smaller (down to 60 %). Two such lines are as tall as the
 * original one, so only then the text wraps, and what does not fit in two lines is cut off with an ellipsis.
 * The size is computed again when the width of the window changes. Returns a function to call after the text changes.
 */
export function fitText(owner: Component, el: HTMLElement): () => void {
  el.addClass("custom-calendars-fit");
  const fit = (): void => {
    el.setCssProps({ "--custom-calendars-fit": "1" });
    el.removeClass("mod-two-lines");
    if (el.clientWidth === 0 || el.scrollWidth <= el.clientWidth) return;
    const scale = Math.max(SMALLEST, Math.floor((el.clientWidth / el.scrollWidth) * 100) / 100);
    el.setCssProps({ "--custom-calendars-fit": String(scale) });
    el.toggleClass("mod-two-lines", el.scrollWidth > el.clientWidth);
  };
  const observer = new ResizeObserver(fit);
  observer.observe(el);
  owner.register(() => observer.disconnect());
  return fit;
}
