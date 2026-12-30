import { addDays, compareDates, isValidDate, toOrdinal } from "./calendar";
import { NO_CHANGE, blendChanges, findLandscape } from "./landscapes";
import type { CalDate, CalendarDef, CampaignDef, Trip, TripLeg, WeatherChange } from "./types";

// Where the party is, so that it has the weather of that landscape. Every campaign has trips of its own, and those of the
// current one count. A calendar without a current campaign has its trips in the weather.

export const currentCampaign = (cal: CalendarDef): CampaignDef | undefined => cal.campaigns.find(({ current }) => current === true);

/** Changes the calendar itself. Undefined = no campaign. */
export function setCurrentCampaign(cal: CalendarDef, campaign: CampaignDef | undefined): void {
  for (const other of cal.campaigns) {
    if (other === campaign) other.current = true;
    else delete other.current;
  }
}

/** Trips of the current campaign, sorted by their first day. */
const tripsOf = (cal: CalendarDef): readonly Trip[] => {
  const campaign = currentCampaign(cal);
  return (campaign === undefined ? cal.weather?.trips : campaign.trips) ?? [];
};

/**
 * Replaces a trip of the current campaign with another one. Without `old` it is a new trip, without `trip` the old one is
 * deleted. Two trips cannot start on the same day, the new one wins. Changes the calendar itself.
 */
export function replaceTrip(cal: CalendarDef, old: Trip | undefined, trip: Trip | undefined): void {
  const others = tripsOf(cal).filter((other) => other !== old && (trip === undefined || compareDates(other.start, trip.start) !== 0));
  const trips = [...others, ...(trip === undefined ? [] : [trip])].sort((a, b) => compareDates(a.start, b.start));
  const campaign = currentCampaign(cal);
  if (campaign !== undefined) campaign.trips = trips;
  else if (cal.weather !== undefined) cal.weather.trips = trips;
}

/**
 * From the given day on, the party is in the landscape until its next trip. Undefined returns it to the default weather.
 * Days before it keep their weather. Changes the calendar itself.
 */
export function moveParty(cal: CalendarDef, date: CalDate, landscape: string | undefined): void {
  if (landscape !== undefined) return replaceTrip(cal, undefined, { start: date, legs: [{ landscape, travel: 0 }], back: 0 });
  // A trip in progress cannot be just made shorter, it would change the days on its way. A day of a new trip ends it.
  if (placeOn(cal, date) !== undefined) replaceTrip(cal, undefined, { start: date, legs: [{ travel: 0, stay: 1 }], back: 0 });
}

/** Where the party is on a day of a trip. */
export interface Place {
  trip: Trip;
  /** The landscape, on the way already the one where the party is going. Undefined = the default weather. */
  landscape?: string;
  /** Only on the way: "day 2 of 3". On the last day the party is there. */
  way?: { day: number; days: number };
  change: WeatherChange;
}

/** The way back to the default weather is one more leg, without any stay. */
const allLegs = ({ legs, back }: Trip): TripLeg[] => [...legs, { travel: back, stay: 0 }];

/** Undefined when the party is not on any trip. A trip ends at the latest when the next one starts. */
export function placeOn(cal: CalendarDef, date: CalDate): Place | undefined {
  const trip = tripsOf(cal).filter(({ start }) => compareDates(start, date) <= 0 && isValidDate(cal, start)).at(-1);
  if (trip === undefined) return undefined;

  let day = toOrdinal(cal, date) - toOrdinal(cal, trip.start); // from 0, always within the current leg
  let previous: WeatherChange | undefined;
  for (const { landscape, travel, stay = Infinity } of allLegs(trip)) {
    const change = findLandscape(cal, landscape) ?? NO_CHANGE;
    const place: Place = { trip, change, ...(landscape === undefined ? {} : { landscape }) };
    if (day < travel) {
      // The first way starts where the party was the day before, and that may be another trip.
      const from = previous ?? placeOn(cal, addDays(cal, trip.start, -1))?.change ?? NO_CHANGE;
      return { ...place, way: { day: day + 1, days: travel }, change: blendChanges(from, change, (day + 1) / travel) };
    }
    if (day < travel + stay) return place;
    day -= travel + stay;
    previous = change;
  }
  return undefined;
}

export const DEFAULT_WEATHER = "Default weather";

/** Tells the user where the party is. */
export function placeText({ landscape, way }: Place): string {
  return way === undefined ? (landscape ?? DEFAULT_WEATHER) : `To ${landscape ?? "default weather"}, day ${way.day} of ${way.days}`;
}

/** The number of days, Infinity for a trip without an end. */
export const tripLength = (trip: Trip): number => allLegs(trip).reduce((days, { travel, stay = Infinity }) => days + travel + stay, 0);

/** The first and the last day. Without the last one it has no end. */
export type DaySpan = [first: CalDate, last?: CalDate];

export interface LegDays {
  /** Missing when it takes no days. */
  way?: DaySpan;
  stay?: DaySpan;
}

/** On which days the legs of a trip are, with the way back at the end. A leg after one without an end is empty. */
export function tripDays(cal: CalendarDef, trip: Trip): LegDays[] {
  let next = 0;
  const span = (days: number): DaySpan | undefined => {
    if (days === 0 || next === Infinity) return undefined;
    const first = addDays(cal, trip.start, next);
    next += days;
    return days === Infinity ? [first] : [first, addDays(cal, trip.start, next - 1)];
  };
  return allLegs(trip).map(({ travel, stay = Infinity }) => {
    const [way, there] = [span(travel), span(stay)];
    return { ...(way === undefined ? {} : { way }), ...(there === undefined ? {} : { stay: there }) };
  });
}
