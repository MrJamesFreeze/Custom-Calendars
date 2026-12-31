import { type Editor, Notice, debounce } from "obsidian";
import { addDays, formatDate } from "./core/calendar";
import type { CalDate } from "./core/types";
import type CustomCalendarsPlugin from "./main";
import { partyActions } from "./party-commands";
import { type CalendarEntry, findEntry } from "./settings/data";
import { CalendarModal } from "./ui/calendar-modal";
import { DateModal } from "./ui/date-modal";
import { DaysModal } from "./ui/days-modal";
import { displayName } from "./ui/fields";
import { usableCalendar } from "./usable-calendar";

/** How long the new date stays on the screen, in milliseconds. */
const NOTICE_TIME = 4000;

/**
 * Commands for the current date, and for the current story and its trips. With more calendars, each of them exists twice:
 * for the default calendar it runs right away, the other one asks for a calendar first. None of them depends on the calendar
 * that happens to be open, so it is always clear what will change.
 *
 * They have no hotkeys on purpose: the user chooses them in the settings of Obsidian, so they cannot clash with others.
 */
export function addCurrentDateCommands(plugin: CustomCalendarsPlugin): void {
  const { app, state } = plugin;
  const announce = changingNotice();
  const hasMoreCalendars = (): boolean => plugin.settings.calendars.length > 1;

  const setCurrent = (entry: CalendarEntry, date: CalDate): void => {
    const cal = entry.calendar;
    cal.current = date;
    plugin.requestSave({ entry, date }); // open views show the new day
    announce(`${displayName(cal.name)}: ${formatDate(cal, date)}`); // no view has to be open
  };
  const move = (entry: CalendarEntry, days: number): void =>
    setCurrent(entry, addDays(entry.calendar, entry.calendar.current, days));
  const askForDate = (entry: CalendarEntry): void => {
    const cal = entry.calendar;
    const texts = { title: `Set current date of ${displayName(cal.name)}`, button: "Set" };
    new DateModal(app, cal, cal.current, (date) => setCurrent(entry, date), texts).open();
  };
  const askForDays = (entry: CalendarEntry): void => {
    const cal = entry.calendar;
    const target = (days: number): CalDate => addDays(cal, cal.current, days);
    const describe = (days: number): string => `To ${formatDate(cal, target(days))}. A negative number goes back.`;
    new DaysModal(app, `Move current date of ${displayName(cal.name)}`, describe, (days) => move(entry, days)).open();
  };
  /** Only shows the day. Calendars in bases have a day of their own, so they stay where they are. */
  const goTo = (entry: CalendarEntry): void => {
    const cal = entry.calendar;
    state.select(entry, cal.current);
    announce(`${displayName(cal.name)}: ${formatDate(cal, cal.current)}`);
  };
  const { changeStory, openLastSession, changeLandscape, planTrip, setWeather, insertWeather } = partyActions(plugin, announce);
  const insert = ({ calendar }: CalendarEntry, editor: Editor): void =>
    editor.replaceSelection(formatDate(calendar, calendar.current));

  /** Finds the default calendar, or lets the user choose one, and continues with it. */
  type Find = (action: string, use: (entry: CalendarEntry) => void) => void;
  const useDefault: Find = (_action, use) => {
    const { settings } = plugin;
    const entry = usableCalendar(settings, findEntry(settings, settings.defaultCalendarId));
    if (entry !== undefined) use(entry);
  };
  const useChosen: Find = (action, use) => {
    const { settings } = plugin;
    new CalendarModal(app, settings, `${action} in…`, (chosen) => {
      const entry = usableCalendar(settings, chosen);
      if (entry !== undefined) use(entry);
    }).open();
  };

  const actions: { id: string; name: string; use: (entry: CalendarEntry) => void }[] = [
    { id: "go-to-current-date", name: "Go to current date", use: goTo },
    { id: "next-day", name: "Move current date to the next day", use: (entry) => move(entry, 1) },
    { id: "previous-day", name: "Move current date to the previous day", use: (entry) => move(entry, -1) },
    { id: "move-current-date", name: "Move current date by several days", use: askForDays },
    { id: "set-current-date", name: "Set current date", use: askForDate },
    { id: "set-weather", name: "Set weather on the current date", use: setWeather },
    { id: "change-landscape", name: "Change landscape on the current date", use: changeLandscape },
    { id: "plan-trip", name: "Plan or edit trip on the current date", use: planTrip },
    { id: "change-current-story", name: "Change current story", use: changeStory },
    { id: "open-last-session", name: "Open last session", use: openLastSession },
  ];
  /** Obsidian offers these only when the cursor is in a note. */
  const inserts: { id: string; name: string; write: (entry: CalendarEntry, editor: Editor) => void }[] = [
    { id: "insert-current-date", name: "Insert current date", write: insert },
    { id: "insert-weather", name: "Insert weather of the current date", write: insertWeather },
  ];
  const kinds = [
    { suffix: "default-calendar", label: "default calendar", find: useDefault, isForMore: false },
    { suffix: "chosen-calendar", label: "choose calendar", find: useChosen, isForMore: true },
  ];

  /**
   * With a single calendar, there is nothing to choose from and nothing to tell apart in the names. The ids stay the same, so
   * hotkeys keep working, and those of the removed commands return with them.
   */
  let hadMore: boolean | undefined;
  const update = (): void => {
    const hasMore = hasMoreCalendars();
    if (hasMore === hadMore) return;
    hadMore = hasMore;
    for (const { suffix, label, find, isForMore } of kinds) {
      for (const { id } of [...actions, ...inserts]) plugin.removeCommand(`${id}-${suffix}`);
      if (isForMore && !hasMore) continue;
      const nameOf = (name: string): string => (hasMore ? `${name} (${label})` : name);
      for (const { id, name, use } of actions) {
        plugin.addCommand({ id: `${id}-${suffix}`, name: nameOf(name), callback: () => find(name, use) });
      }
      for (const { id, name, write } of inserts) {
        plugin.addCommand({
          id: `${id}-${suffix}`,
          name: nameOf(name),
          editorCallback: (editor) => find(name, (entry) => write(entry, editor)),
        });
      }
    }
  };
  update();
  plugin.registerEvent(state.onCalendarsChanged(update));

  plugin.addCommand({
    id: "toggle-other-stories",
    name: "Show or hide sessions of other stories in the day view",
    checkCallback: (checking) => {
      const { dayView, calendars } = plugin.settings;
      if (!calendars.some(({ calendar }) => calendar.stories.length > 0)) return false;
      if (!checking) {
        dayView.sessions = dayView.sessions === "all" ? "current" : "all";
        plugin.requestSave();
        announce(`Day view: ${dayView.sessions === "all" ? "sessions of all stories" : "only sessions of the current story"}`);
      }
      return true;
    },
  });

  plugin.addCommand({
    id: "change-default-calendar",
    name: "Change default calendar",
    checkCallback: (checking) => {
      if (!hasMoreCalendars()) return false;
      if (!checking) {
        const { settings } = plugin;
        new CalendarModal(app, settings, "Change default calendar to…", (entry) => {
          settings.defaultCalendarId = entry.id;
          plugin.requestSave({ entry, date: state.getSelected(entry) }); // open views turn to it
          announce(`Default calendar: ${displayName(entry.calendar.name)}`);
        }).open();
      }
      return true;
    },
  });
}

/** One message whose text changes, so that moving by several days does not fill the screen with messages. */
function changingNotice(): (text: string) => void {
  let notice: Notice | undefined;
  const hideLater = debounce(() => notice?.hide(), NOTICE_TIME, true);
  return (text) => {
    // It is gone when its time is up or when the user has clicked it.
    if (notice?.messageEl.isConnected === true) notice.setMessage(text);
    else notice = new Notice(text, 0);
    hideLater();
  };
}
