import { describe, expect, it } from "vitest";
import { dayOfEvent } from "../src/core/events";
import { buildMonth, buildWeek } from "../src/core/month";
import type { CalendarDef, EventEntry } from "../src/core/types";
import { layoutWeek, limitLines } from "../src/core/week-layout";
import { greyhawk } from "../src/fixtures/greyhawk";
import { gregorian } from "../src/presets/gregorian";

const d = (year: number, month: number, day: number) => ({ year, month, day });
const event = (id: string, entry: EventEntry) => ({ id, entry });
type TestEvent = ReturnType<typeof event>;

/**
 * Draws a week as text, one string for every line: a letter with the number of days where a bar starts, "-" where
 * a bar covers the day, "." where the line is empty. "<" = from before, ">" = continues.
 */
function draw(cal: CalendarDef, week: Parameters<typeof layoutWeek<TestEvent>>[1]): string[] {
  const layout = layoutWeek(cal, week);
  const count = Math.max(0, ...layout.map((lines) => lines.length));
  return Array.from({ length: count }, (_, line) =>
    layout
      .map((lines) => {
        const slot = lines[line];
        if (!slot) return ".";
        return slot.span === 0 ? "-" : `${slot.fromBefore ? "<" : ""}${slot.event.id}${slot.span}${slot.continues ? ">" : ""}`;
      })
      .join(" "),
  );
}

const month = (cal: CalendarDef, events: TestEvent[], year: number, m: number): string[][] =>
  buildMonth(cal, events, year, m).map((week) => draw(cal, week));

describe("layoutWeek", () => {
  it("joins the days of an event and starts a new bar in the next week", () => {
    const trip = event("T", { date: d(996, 2, 13), end: d(996, 2, 17) });
    expect(month(greyhawk, [trip], 996, 2)).toEqual([[], [". . . . . T2> -"], ["<T3 - - . . . ."], []]);
  });

  it("breaks at the end of a month and goes on in the next one", () => {
    const siege = event("S", { date: d(996, 2, 27), end: d(996, 3, 9) });
    expect(month(greyhawk, [siege], 996, 2).at(-1)).toEqual([". . . . . S2> -"]);
    expect(month(greyhawk, [siege], 996, 3).slice(0, 2)).toEqual([["<S7> - - - - - -"], ["<S2 - . . . . ."]]);
  });

  it("ends the bar with the month even in the middle of a week, but not in a week across two months", () => {
    // December 31, 2026 is a Thursday, the fifth day of the week.
    const party = event("P", { date: d(2026, 12, 30), end: d(2027, 1, 2) });
    expect(month(gregorian, [party], 2026, 12).at(-1)).toEqual([". . . P2> - . ."]);
    expect(month(gregorian, [party], 2027, 1)[0]).toEqual([". . . . . <P2 -"]);
    expect(draw(gregorian, buildWeek(gregorian, [party], d(2026, 12, 31)))).toEqual([". . . P4 - - -"]);
  });

  it("keeps an event in the same line and puts others around it", () => {
    const long = event("L", { date: d(996, 2, 9), end: d(996, 2, 12) });
    const early = event("E", { date: d(996, 2, 8), end: d(996, 2, 9) });
    const single = event("S", { date: d(996, 2, 9) });
    const late = event("N", { date: d(996, 2, 11) });
    expect(month(greyhawk, [single, late, early, long], 996, 2)[1]).toEqual([
      "E2 - . N1 . . .",
      ". L4 - - - . .",
      ". S1 . . . . .",
    ]);
  });

  it("does not join separate occurrences", () => {
    const daily = event("D", { date: d(996, 2, 1), repeat: { every: 1, unit: "day" } });
    const weekly = event("W", { date: d(996, 2, 3), end: d(996, 2, 9), repeat: { every: 1, unit: "week" } });
    expect(month(greyhawk, [daily], 996, 2)[0]).toEqual(["D1 D1 D1 D1 D1 D1 D1"]);
    expect(month(greyhawk, [weekly], 996, 2)[1]).toEqual(["<W2 - W5> - - - -"]);
  });

  it("covers every day of every event exactly once", () => {
    const events = Array.from({ length: 40 }, (_, i) =>
      event(`e${i}`, {
        date: d(996, 1 + (i % 4), 1 + ((i * 5) % 7)),
        end: d(996, 2 + (i % 4), 1 + ((i * 3) % 7)),
        ...(i % 3 === 0 ? { repeat: { every: 1, unit: "year" as const } } : {}),
      }),
    );
    for (let m = 1; m <= 8; m++) {
      for (const week of buildMonth(greyhawk, events, 996, m)) {
        const layout = layoutWeek(greyhawk, week);
        week.forEach((cell, i) => {
          const drawn = (layout[i] ?? []).flatMap((slot) => (slot === null ? [] : [slot.event.id]));
          expect(drawn.sort()).toEqual((cell?.events ?? []).map((e) => e.id).sort());
        });
        layout.forEach((lines, i) =>
          lines.forEach((slot, line) => {
            for (let k = 1; k < (slot?.span ?? 0); k++) expect(layout[i + k]?.[line]).toMatchObject({ event: slot?.event, span: 0 });
          }),
        );
      }
    }
  });
});

describe("limitLines", () => {
  /** Days of the second week of Fireseek: what is drawn in each, and "+" with the names of what is not. */
  const limited = (events: TestEvent[], limit: number): string[] => {
    const week = buildMonth(greyhawk, events, 996, 2)[1] ?? [];
    return limitLines(layoutWeek(greyhawk, week), limit).map(({ lines, hidden }) => {
      const names = lines.map((slot) => slot?.event.id ?? ".").join("");
      return hidden.length === 0 ? names : `${names}+${hidden.map((e) => e.id).join("")}`;
    });
  };
  const single = (id: string, day: number) => event(id, { date: d(996, 2, day) });
  const long = (id: string, from: number, to: number) => event(id, { date: d(996, 2, from), end: d(996, 2, to) });

  it("changes nothing when everything fits in", () => {
    expect(limited([single("A", 8), single("B", 8), long("C", 9, 10)], 2)).toEqual(["AB", "C", "C", "", "", "", ""]);
  });

  it("leaves the last line for the number of the others", () => {
    const events = ["A", "B", "C", "D"].map((id) => single(id, 8));
    expect(limited(events, 3)[0]).toBe("AB+CD");
    expect(limited(events, 1)[0]).toBe("+ABCD");
    expect(limited(events, 4)[0]).toBe("ABCD");
  });

  it("hides a bar in the last line on all its days when one of them has no room", () => {
    const events = [long("L", 8, 12), long("M", 9, 11), single("X", 10)];
    // Without a limit: L in the first line, M in the second, X in the third.
    expect(limited(events, 2)).toEqual(["L", "L+M", "L+MX", "L+M", "L", "", ""]);
    // A bar that is not in the way stays, even right next to a full day.
    expect(limited([...events, long("N", 13, 14), long("O", 13, 14)], 2).slice(5)).toEqual(["NO", "NO"]);
  });

  it("never loses an event", () => {
    const events = Array.from({ length: 30 }, (_, i) => long(`${i} `, 6 + (i % 9), 8 + ((i * 7) % 9) + (i % 9)));
    for (let limit = 1; limit <= 6; limit++) {
      for (const week of buildMonth(greyhawk, events, 996, 2)) {
        limitLines(layoutWeek(greyhawk, week), limit).forEach(({ lines, hidden }, i) => {
          expect(lines.length + (hidden.length > 0 ? 1 : 0)).toBeLessThanOrEqual(limit);
          const shown = lines.flatMap((slot) => (slot === null ? [] : [slot.event]));
          expect([...shown, ...hidden].map((e) => e.id).sort()).toEqual((week[i]?.events ?? []).map((e) => e.id).sort());
        });
      }
    }
  });
});

describe("dayOfEvent", () => {
  it("counts days across months and in every repetition, but not for a single day", () => {
    const siege: EventEntry = { date: d(996, 2, 27), end: d(996, 3, 2) };
    expect(dayOfEvent(greyhawk, siege, d(996, 2, 27))).toEqual({ day: 1, days: 4 });
    expect(dayOfEvent(greyhawk, siege, d(996, 3, 2))).toEqual({ day: 4, days: 4 });
    expect(dayOfEvent(greyhawk, siege, d(996, 3, 3))).toBeUndefined();

    const market: EventEntry = { date: d(996, 2, 1), end: d(996, 2, 3), repeat: { every: 1, unit: "week" } };
    expect(dayOfEvent(greyhawk, market, d(996, 2, 16))).toEqual({ day: 2, days: 3 });
    expect(dayOfEvent(greyhawk, { date: d(996, 2, 1), repeat: { every: 1, unit: "day" } }, d(996, 2, 5))).toBeUndefined();
  });
});
