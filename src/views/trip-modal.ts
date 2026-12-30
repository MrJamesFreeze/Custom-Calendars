import { type App, Modal, Setting } from "obsidian";
import { addDays, compareDates, formatDate, monthName } from "../core/calendar";
import { moveItem } from "../core/editing";
import { usableLandscapes } from "../core/landscapes";
import { sameName } from "../core/names";
import { DEFAULT_WEATHER, type DaySpan, currentCampaign, replaceTrip, tripDays, tripLength } from "../core/trips";
import type { CalDate, CalendarDef, Trip, TripLeg } from "../core/types";
import type CustomCalendarsPlugin from "../main";
import { dateFields } from "../ui/date-fields";
import { dragHandle } from "../ui/drag-rows";
import { FORM_CLASS, invalidField, numberField, optionalNumberField, prepareRow, selectField, setFieldError } from "../ui/fields";

/** How long a new part of a trip is until the user changes it. */
const USUAL_STAY = 3;

export interface TripFormOptions {
  calendar: CalendarDef;
  /** The first day of a new trip. */
  date: CalDate;
  /** The trip being edited. When missing, a new one is planned. */
  trip?: Trip;
  /** Undefined deletes the trip. */
  onSubmit: (trip: Trip | undefined) => void;
}

/**
 * Plans a trip: landscapes one after another and how many days each of them takes. The user enters only numbers of days,
 * dates are computed from them, so a delay in one landscape moves everything after it.
 * Like the event form, it changes something only after the button at the bottom is used.
 */
export class TripModal extends Modal {
  private readonly trip: Trip;
  private readonly landscapes: string[];
  private listEl!: HTMLElement;
  /** For every row, the field with the days there, whether it is wrongly empty, and the text with dates. */
  private rows: { stay: HTMLInputElement; isMissing: boolean; days: HTMLElement }[] = [];
  private back!: Setting;

  constructor(
    app: App,
    private readonly options: TripFormOptions,
  ) {
    super(app);
    const { calendar, trip, date } = options;
    this.landscapes = usableLandscapes(calendar.weather?.landscapes ?? []).map(({ name }) => name);
    this.trip = trip === undefined ? { start: date, legs: [this.newLeg()], back: 0 } : structuredClone(trip);
  }

  override onOpen(): void {
    const { contentEl, trip } = this;
    const { calendar } = this.options;
    this.setTitle(this.options.trip === undefined ? "Plan a trip" : "Edit trip");
    this.modalEl.addClasses(["custom-calendars-event-modal", FORM_CLASS]);
    this.scope.register([], "Enter", (event) => {
      if ((event.target as HTMLElement).tagName !== "INPUT") return;
      event.preventDefault();
      this.save();
    });

    const start = new Setting(contentEl).setName("First day");
    const campaign = currentCampaign(calendar);
    if (campaign !== undefined) start.setDesc(`A trip of ${campaign.name}.`);
    dateFields(start, calendar, trip.start, (date) => {
      trip.start = date;
      this.refresh();
    });

    new Setting(contentEl)
      .setName("Landscapes")
      .setDesc("On the way, the weather changes little by little. With 0 days it changes at once. The last one can have no end.")
      .addExtraButton((button) =>
        button
          .setIcon("plus")
          .setTooltip("Add landscape")
          .onClick(() => this.replaceLegs([...trip.legs, this.newLeg(trip.legs.at(-1))])),
      );
    this.listEl = contentEl.createDiv({ cls: "custom-calendars-phases custom-calendars-trip" });
    this.back = new Setting(contentEl).setName("Days on the way back");
    numberField(this.back, { label: "Days on the way back", min: 0 }, trip.back, (n) => {
      trip.back = n;
      this.refresh();
    });
    this.renderRows();
    this.addButtons();
  }

  override onClose(): void {
    this.contentEl.empty();
  }

  /** A new part leads somewhere else than the one before it. */
  private newLeg(before?: TripLeg): TripLeg {
    const last = before?.landscape;
    const index = last === undefined ? 0 : (this.landscapes.findIndex((name) => sameName(name, last)) + 1) % this.landscapes.length;
    const landscape = this.landscapes[index];
    return { ...(landscape === undefined ? {} : { landscape }), travel: 0, stay: USUAL_STAY };
  }

  private replaceLegs(legs: TripLeg[]): void {
    this.trip.legs = legs;
    this.renderRows();
  }

  private renderRows(): void {
    const { listEl, landscapes, trip } = this;
    const { legs } = trip;
    listEl.empty();
    this.rows = legs.map((leg, index) => {
      const row = new Setting(listEl);
      prepareRow(row);
      const selected = landscapes.findIndex((name) => sameName(name, leg.landscape ?? ""));
      selectField(row, { label: "Landscape", wide: true }, [DEFAULT_WEATHER, ...landscapes], selected + 1, (choice) => {
        const name = landscapes[choice - 1];
        if (name === undefined) delete leg.landscape;
        else leg.landscape = name;
      });
      numberField(row, { label: "Days on the way", min: 0 }, leg.travel, (n) => {
        leg.travel = n;
        this.refresh();
      });
      const stay = optionalNumberField(row, { label: "Days there", min: 0, placeholder: "No end" }, leg.stay, (n) => {
        if (n === undefined) delete leg.stay;
        else leg.stay = n;
        this.refresh();
      });
      if (legs.length > 1) {
        row.addExtraButton((button) =>
          button
            .setIcon("x")
            .setTooltip("Delete landscape")
            .onClick(() => this.replaceLegs(legs.filter((_, i) => i !== index))),
        );
        row.addExtraButton((button) => {
          button.setIcon("menu").setTooltip("Drag to rearrange");
          dragHandle(button.extraSettingsEl, listEl, index, (from, to) => this.replaceLegs(moveItem(legs, from, to)));
        });
      }
      return { stay, isMissing: false, days: row.controlEl.createDiv({ cls: "custom-calendars-trip-days" }) };
    });
    this.refresh();
  }

  /** Updates dates and what depends on them. Fields stay as they are, so this is safe while typing. */
  private refresh(): void {
    const { trip, rows } = this;
    const { calendar } = this.options;
    const days = tripDays(calendar, trip);
    rows.forEach((row, i) => {
      const { way, stay: there } = days[i] ?? {};
      const parts = [
        ...(way === undefined ? [] : [`On the way ${formatSpan(calendar, way)}`]),
        ...(there === undefined ? [] : [`There ${formatSpan(calendar, there)}`]),
      ];
      row.days.setText(parts.join(" · "));
      // Any other error belongs to the field, which removes it on its own.
      const isMissing = trip.legs[i]?.stay === undefined && i < rows.length - 1;
      if (isMissing || row.isMissing) setFieldError(row.stay, isMissing ? "Only the last one can have no end" : undefined);
      row.isMissing = isMissing;
    });
    const length = tripLength(trip);
    this.back.settingEl.toggle(length !== Infinity);
    if (length !== Infinity) this.back.setDesc(`Default weather again from ${formatDate(calendar, addDays(calendar, trip.start, length))}.`);
  }

  private addButtons(): void {
    const buttons = new Setting(this.contentEl);
    if (this.options.trip !== undefined) buttons.addButton((button) => button.setButtonText("Delete trip").onClick(() => this.finish(undefined)));
    buttons
      .addButton((button) => button.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((button) => button.setButtonText("Save").setCta().onClick(() => this.save()));
  }

  private save(): void {
    const invalid = invalidField(this.contentEl);
    if (invalid === null) this.finish(this.trip);
    else invalid.focus(); // the reason is right below it
  }

  private finish(trip: Trip | undefined): void {
    this.close();
    this.options.onSubmit(trip);
  }
}

/** Lets the user edit the trip, or plan a new one from the given day, and saves it. */
export function openTrip(plugin: CustomCalendarsPlugin, calendar: CalendarDef, date: CalDate, trip?: Trip): void {
  new TripModal(plugin.app, {
    calendar,
    date,
    ...(trip === undefined ? {} : { trip }),
    onSubmit: (changed) => {
      replaceTrip(calendar, trip, changed);
      plugin.requestSave();
    },
  }).open();
}

/** "Coldeven 20 – 22", "Coldeven 28 – Growfest 2", "from Coldeven 25" */
function formatSpan(cal: CalendarDef, [first, last]: DaySpan): string {
  const from = `${monthName(cal, first.month)} ${first.day}`;
  if (last === undefined) return `from ${from}`;
  if (compareDates(first, last) === 0) return from;
  const isSameMonth = first.month === last.month && first.year === last.year;
  return `${from} – ${isSameMonth ? "" : `${monthName(cal, last.month)} `}${last.day}`;
}
