import { toOrdinal } from "./calendar";
import { occurrenceOn } from "./events";
import type { DayCell } from "./month";
import type { CalendarDef, EventEntry } from "./types";

/**
 * What is drawn in one line of one day. An event lasting several days is one bar: its first day in the week draws
 * the whole bar with the name, the other days only keep the line free for it.
 */
export interface Slot<T> {
  event: T;
  /** Over how many days of this week the bar stretches. 0 = a day that a bar from an earlier day already covers. */
  span: number;
  /** The event began before this week, or before this month. */
  fromBefore: boolean;
  /** The event continues after this week, or after this month. */
  continues: boolean;
}

/**
 * Divides events of a week into lines, so that an event keeps the same line on all its days. The result has a list of
 * lines for every cell; null is an empty line, left out because of an event below it.
 */
export function layoutWeek<T extends { entry: EventEntry }>(
  cal: CalendarDef,
  week: readonly (DayCell<T> | null)[],
): (Slot<T> | null)[][] {
  /** For every line, the bar that was drawn there last and the day (ordinal) on which it ends. */
  const bars: ({ event: T; start: number; last: number } | undefined)[] = [];

  return week.map((cell, column) => {
    if (cell === null) return [];
    const today = toOrdinal(cal, cell.date);
    const lines: (Slot<T> | null)[] = [];
    const starting: { event: T; start: number; end: number }[] = [];

    for (const event of cell.events) {
      const occurrence = occurrenceOn(cal, event.entry, cell.date);
      if (occurrence === undefined) continue;
      const { start, end } = occurrence;
      // The same event may repeat right the next day. That is a new occurrence and gets a bar of its own.
      const line = bars.findIndex((bar) => bar?.event === event && bar.start === start && bar.last >= today);
      if (line >= 0) lines[line] = { event, span: 0, fromBefore: false, continues: false };
      else starting.push({ event, start, end });
    }

    // Events that began earlier or last longer go to the top, so that long bars are together and short ones below them.
    starting.sort((a, b) => a.start - b.start || b.end - a.end);
    const daysLeft = daysInRow(week, column);
    for (const { event, start, end } of starting) {
      let line = 0;
      while (lines[line] !== undefined) line++;
      const span = Math.min(end - today + 1, daysLeft);
      lines[line] = { event, span, fromBefore: start < today, continues: end > today + span - 1 };
      bars[line] = { event, start, last: today + span - 1 };
    }
    return Array.from(lines, (slot) => slot ?? null);
  });
}

/** How many days follow one another from the given column, including it. The month may end in the middle of a week. */
function daysInRow(week: readonly unknown[], column: number): number {
  const end = week.indexOf(null, column);
  return (end === -1 ? week.length : end) - column;
}

export interface DayLines<T> {
  lines: (Slot<T> | null)[];
  /** Events that did not fit in. The day shows only their number, in the last line. */
  hidden: T[];
}

/**
 * Keeps at most `limit` lines in every day. When there are more, the last line is left for the text "+2 more".
 * A bar that is in the way of that text on any of its days is hidden for the whole week, so that no part of it is left.
 */
export function limitLines<T>(layout: readonly (Slot<T> | null)[][], limit: number): DayLines<T>[] {
  const last = limit - 1;
  const overflows = layout.map((lines) => lines.slice(limit).some((slot) => slot !== null));

  // For every day, the column where the bar in the last line starts, and the bars that have to give way.
  let start = 0;
  const barStarts = layout.map((lines, column) => {
    if ((lines[last]?.span ?? 0) > 0) start = column;
    return start;
  });
  const givingWay = new Set(barStarts.filter((_, column) => overflows[column] === true && (layout[column]?.[last] ?? null) !== null));

  return layout.map((lines, column) => {
    const slot = lines[last] ?? null;
    const gives = slot !== null && givingWay.has(barStarts[column] ?? column);
    if (!gives && !overflows[column]) return { lines: [...lines], hidden: [] };
    const hidden = lines.slice(last).flatMap((s) => (s === null ? [] : [s.event]));
    return { lines: lines.slice(0, last), hidden };
  });
}
