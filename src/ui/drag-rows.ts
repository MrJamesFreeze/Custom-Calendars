/** Rows of one list that can be moved. Every row is a child of `list`, and its handle has this class. */
const HANDLE = "custom-calendars-drag";

/**
 * Lets the user move a row by its handle: with a mouse or a finger, or with the up and down arrow. Obsidian does this only
 * for lists on the pages of settings, not in windows. `onMove` is expected to draw the rows again.
 */
export function dragHandle(handle: HTMLElement, list: HTMLElement, index: number, onMove: (from: number, to: number) => void): void {
  handle.addClass(HANDLE);
  handle.setAttr("tabindex", "0");
  const rows = (): HTMLElement[] => Array.from(list.children) as HTMLElement[];

  handle.addEventListener("pointerdown", (down) => {
    if (down.button !== 0) return;
    down.preventDefault(); // otherwise the text around would be selected
    handle.focus();
    const row = rows()[index];
    const others = rows().filter((other) => other !== row);
    let target = index;

    const mark = (): void => {
      others.forEach((other, i) => {
        other.toggleClass("mod-drop-before", target !== index && i === target);
        other.toggleClass("mod-drop-after", target !== index && target === others.length && i === target - 1);
      });
    };
    const move = (event: PointerEvent): void => {
      target = others.filter((other) => {
        const { top, height } = other.getBoundingClientRect();
        return top + height / 2 < event.clientY;
      }).length;
      mark();
    };
    const doc = handle.ownerDocument;
    const finish = (event: PointerEvent): void => {
      doc.removeEventListener("pointermove", move);
      doc.removeEventListener("pointerup", finish);
      doc.removeEventListener("pointercancel", finish);
      const isMoved = event.type === "pointerup" && target !== index;
      const to = target;
      target = index;
      mark();
      row?.removeClass("is-dragged");
      if (isMoved) onMove(index, to);
    };
    row?.addClass("is-dragged");
    doc.addEventListener("pointermove", move);
    doc.addEventListener("pointerup", finish);
    doc.addEventListener("pointercancel", finish);
  });

  handle.addEventListener("keydown", (event) => {
    const to = index + (event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0);
    if (to === index || to < 0 || to >= rows().length) return;
    event.preventDefault();
    onMove(index, to);
    rows()[to]?.querySelector<HTMLElement>(`.${HANDLE}`)?.focus();
  });
}
