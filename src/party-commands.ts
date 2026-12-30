import { formatDate } from "./core/calendar";
import { NO_CAMPAIGN, usableGroups } from "./core/groups";
import { usableLandscapes } from "./core/landscapes";
import { DEFAULT_WEATHER, moveParty, placeOn, setCurrentCampaign } from "./core/trips";
import type CustomCalendarsPlugin from "./main";
import type { CalendarEntry } from "./settings/data";
import { ChoiceModal } from "./ui/choice-modal";
import { displayName } from "./ui/fields";
import { openTrip } from "./views/trip-modal";

type Action = (entry: CalendarEntry) => void;

/** What commands do with the current campaign and with the place where its party is. They are added in current-date.ts. */
export function partyActions(plugin: CustomCalendarsPlugin, announce: (text: string) => void): Record<"changeCampaign" | "changeLandscape" | "planTrip", Action> {
  const { app } = plugin;
  const nameOf = ({ calendar }: CalendarEntry): string => displayName(calendar.name);

  /** Trips change only the weather, so without it they would do nothing that the user could see. */
  const needsWeather =
    (action: Action): Action =>
    (entry) => {
      if (entry.calendar.weather?.enabled === true) action(entry);
      else announce(`Turn on the weather of ${nameOf(entry)} in the settings first`);
    };

  return {
    changeCampaign: (entry) => {
      const { calendar } = entry;
      const campaigns = usableGroups(calendar.campaigns);
      if (campaigns.length === 0) return announce(`${nameOf(entry)} has no campaigns yet`);
      const choices = [...campaigns, undefined].map((campaign) => ({ text: campaign?.name ?? NO_CAMPAIGN, value: campaign }));
      new ChoiceModal(app, "Change current campaign to…", choices, (campaign) => {
        setCurrentCampaign(calendar, campaign);
        plugin.requestSave();
        announce(`${nameOf(entry)}: ${campaign?.name ?? NO_CAMPAIGN}`);
      }).open();
    },

    changeLandscape: needsWeather((entry) => {
      const { calendar } = entry;
      const names = usableLandscapes(calendar.weather?.landscapes ?? []).map(({ name }) => name);
      const choices = [undefined, ...names].map((name) => ({ text: name ?? DEFAULT_WEATHER, value: name }));
      new ChoiceModal(app, `Landscape from ${formatDate(calendar, calendar.current)}…`, choices, (landscape) => {
        moveParty(calendar, calendar.current, landscape);
        plugin.requestSave({ entry, date: calendar.current }); // open views show the day that has changed
        announce(`${nameOf(entry)}: ${landscape ?? DEFAULT_WEATHER} from ${formatDate(calendar, calendar.current)}`);
      }).open();
    }),

    planTrip: needsWeather((entry) => {
      const { calendar } = entry;
      openTrip(plugin, calendar, calendar.current, placeOn(calendar, calendar.current)?.trip);
    }),
  };
}
