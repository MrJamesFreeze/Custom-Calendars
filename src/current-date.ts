import { type Editor, Notice, debounce } from "obsidian";
import { addDays, formatDate } from "./core/calendar";
import type { CalDate } from "./core/types";
import type CustomCalendarsPlugin from "./main";
import { partyActions } from "./party-commands";
import { type CalendarEntry, findEntry } from "./settings/data";
import { CalendarModal } from "./ui/calendar-modal";
import { DateModal } from "./ui/date-modal";
import { displayName } from "./ui/fields";
import { usableCalendar } from "./usable-calendar";

/** How long the new date stays on the screen, in milliseconds. */
const NOTICE_TIME = 4000;

/**
 * Commands for the current date, and for the current campaign and its trips. Each of them exists twice: for the default
 * calendar it runs right away, the other one asks for a calendar first. None of them depends on the calendar that happens to be open, so it is always clear what will change.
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
  const { changeCampaign, changeLandscape, planTrip } = partyActions(plugin, announce);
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

  const kinds = [
    { id: "default-calendar", label: "default calendar", find: useDefault, isOffered: () => true },
    { id: "chosen-calendar", label: "choose calendar", find: useChosen, isOffered: hasMoreCalendars },
  ];
  for (const { id, label, find, isOffered } of kinds) {
    const add = (action: string, name: string, use: (entry: CalendarEntry) => void): void => {
      plugin.addCommand({
        id: `${action}-${id}`,
        name: `${name} (${label})`,
        checkCallback: (checking) => {
          if (!isOffered()) return false;
          if (!checking) find(name, use);
          return true;
        },
      });
    };
    add("next-day", "Move current date to the next day", (entry) => move(entry, 1));
    add("previous-day", "Move current date to the previous day", (entry) => move(entry, -1));
    add("set-current-date", "Set current date", askForDate);
    add("change-landscape", "Change landscape on the current date", changeLandscape);
    add("plan-trip", "Plan or edit trip on the current date", planTrip);
    add("change-current-campaign", "Change current campaign", changeCampaign);
    plugin.addCommand({
      id: `insert-current-date-${id}`,
      name: `Insert current date (${label})`,
      editorCheckCallback: (checking, editor) => {
        if (!isOffered()) return false;
        if (!checking) find("Insert current date", (entry) => insert(entry, editor));
        return true;
      },
    });
  }

  plugin.addCommand({
    id: "toggle-other-campaigns",
    name: "Show or hide sessions of other campaigns in the day view",
    checkCallback: (checking) => {
      const { dayView, calendars } = plugin.settings;
      if (!calendars.some(({ calendar }) => calendar.campaigns.length > 0)) return false;
      if (!checking) {
        dayView.sessions = dayView.sessions === "all" ? "current" : "all";
        plugin.requestSave();
        announce(`Day view: ${dayView.sessions === "all" ? "sessions of all campaigns" : "only sessions of the current campaign"}`);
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
