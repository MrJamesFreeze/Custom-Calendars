import type { Component } from "obsidian";

const SMALLEST = 0.6;

/**
 * Drží text na jednom řádku: když se nevejde, zmenší písmo (nejvýš na 60 %) a teprve potom ho ořízne třemi tečkami.
 * Velikost se přepočítá i při změně šířky okna. Vrací funkci, kterou je potřeba zavolat po změně textu.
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
