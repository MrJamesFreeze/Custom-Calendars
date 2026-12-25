import type { Component } from "obsidian";

const SMALLEST = 0.6;

/**
 * Keeps text on one line: when it does not fit, makes the font smaller (down to 60 %) and only then cuts it off with an ellipsis.
 * The size is computed again when the width of the window changes. Returns a function to call after the text changes.
 */
export function fitText(owner: Component, el: HTMLElement): () => void {
  el.addClass("custom-calendars-fit");
  const fit = (): void => {
    el.setCssProps({ "--custom-calendars-fit": "1" });
    if (el.clientWidth === 0 || el.scrollWidth <= el.clientWidth) return;
    const scale = Math.max(SMALLEST, Math.floor((el.clientWidth / el.scrollWidth) * 100) / 100);
    el.setCssProps({ "--custom-calendars-fit": String(scale) });
  };
  const observer = new ResizeObserver(fit);
  observer.observe(el);
  owner.register(() => observer.disconnect());
  return fit;
}
