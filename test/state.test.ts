// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { gregorian } from "../src/presets/gregorian";
import { defaultSettings } from "../src/settings/data";
import { CalendarState } from "../src/state";
import { greyhawk } from "./greyhawk-campaign";

describe("state shared by the views", () => {
  const a = { id: "a", calendar: structuredClone(greyhawk) };
  const b = { id: "b", calendar: structuredClone(gregorian) };
  const settings = { ...defaultSettings(), calendars: [a, b], defaultCalendarId: "a" };

  function watch() {
    const state = new CalendarState();
    const onSelect = vi.fn();
    const onCalendars = vi.fn();
    state.onSelect(onSelect);
    state.onCalendarsChanged(onCalendars);
    return { state, onSelect, onCalendars };
  }

  it("starts with the current date of the default calendar", () => {
    const { state } = watch();
    expect(state.getActiveCalendar(settings)).toBe(a);
    expect(state.getSelected(a)).toBe(a.calendar.current);
  });

  it("selects a day together with a change of calendars in one message", () => {
    const { state, onSelect, onCalendars } = watch();
    const date = { year: 2026, month: 12, day: 24 };
    state.calendarsChanged({ entry: b, date });
    expect(onSelect).not.toHaveBeenCalled(); // the views would be redrawn twice
    expect(onCalendars).toHaveBeenCalledExactlyOnceWith(true);
    expect(state.getActiveCalendar(settings)).toBe(b);
    expect(state.getSelected(b)).toEqual(date);
  });

  it("keeps the selected day when only the calendars change", () => {
    const { state, onCalendars } = watch();
    const date = { year: 2026, month: 12, day: 24 };
    state.select(b, date);
    state.calendarsChanged();
    expect(onCalendars).toHaveBeenCalledExactlyOnceWith(false);
    expect(state.getSelected(b)).toEqual(date);
  });
});
