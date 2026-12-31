import { type App, Modal, Setting } from "obsidian";
import { compareDates, formatDate } from "../core/calendar";
import type { CalDate, CalendarDef, Sky, TemperatureUnit, WeatherOverride, Wind } from "../core/types";
import { type Weather, removeOverride, setOverride, weatherOn } from "../core/weather";
import { SKY_NAMES, UNITS, WIND_NAMES, toCelsius, toUnit } from "../core/weather-format";
import type CustomCalendarsPlugin from "../main";
import { FORM_CLASS, invalidField, numberField, selectField } from "../ui/fields";

const LONGEST_REACH = 7;

export interface WeatherFormOptions {
  calendar: CalendarDef;
  date: CalDate;
  /** What the day has now, the form starts with it. */
  weather: Weather;
  unit: TemperatureUnit;
  /** Undefined returns the day to the generated weather. */
  onSubmit: (override: WeatherOverride | undefined) => void;
}

/**
 * Sets the weather of one day by hand. Like the event form, it changes something only after the button at the bottom is
 * used. Unlike the generated weather, it offers everything, also snow in the summer, fog and a gale.
 */
export class WeatherModal extends Modal {
  private readonly own: WeatherOverride | undefined;
  private temperature: number;
  private sky: Sky;
  private wind: Wind;
  private reach: number;
  private changesPast: boolean;

  constructor(
    app: App,
    private readonly options: WeatherFormOptions,
  ) {
    super(app);
    const { weather, date } = options;
    this.own = weather.override !== undefined && compareDates(weather.override.date, date) === 0 ? weather.override : undefined;
    this.temperature = weather.temperature;
    this.sky = weather.sky;
    this.wind = weather.wind;
    this.reach = this.own?.reach ?? 3;
    this.changesPast = this.own !== undefined && this.own.from === undefined;
  }

  override onOpen(): void {
    const { contentEl, options } = this;
    const { calendar, date, unit } = options;
    this.setTitle(`Weather on ${formatDate(calendar, date)}`);
    this.modalEl.addClasses(["custom-calendars-event-modal", FORM_CLASS]);
    this.scope.register([], "Enter", (event) => {
      if ((event.target as HTMLElement).tagName !== "INPUT") return;
      event.preventDefault();
      this.save();
    });

    const temperature = new Setting(contentEl).setName(`Temperature in ${UNITS[unit].symbol}`);
    numberField(temperature, { label: "Temperature" }, toUnit(this.temperature, unit), (n) => {
      this.temperature = toCelsius(n, unit);
    });
    this.addChoice("Sky", SKY_NAMES, this.sky, (sky) => (this.sky = sky));
    this.addChoice("Wind", WIND_NAMES, this.wind, (wind) => (this.wind = wind));

    const reach = new Setting(contentEl).setName("Reach");
    const past = new Setting(contentEl)
      .setName("Change days already played")
      .setDesc("Off: days before the current date keep the weather they have now.")
      .addToggle((toggle) =>
        toggle.setValue(this.changesPast).onChange((value) => {
          this.changesPast = value;
        }),
      );
    const describe = (): void => {
      const days = this.reach === 1 ? "The day before and the day after change" : `${this.reach} days on each side change`;
      reach.setDesc(this.reach === 0 ? "Only this day changes." : `${days} too, less and less with distance.`);
      past.settingEl.toggle(this.reach > 0);
    };
    reach.addSlider((slider) =>
      slider
        .setLimits(0, LONGEST_REACH, 1)
        .setValue(this.reach)
        .setInstant(true)
        .onChange((value) => {
          this.reach = value;
          describe();
        }),
    );
    describe();
    this.addButtons();
  }

  override onClose(): void {
    this.contentEl.empty();
  }

  private addChoice<T extends string>(name: string, names: Record<T, string>, selected: T, apply: (value: T) => void): void {
    const values = Object.keys(names) as T[];
    selectField(new Setting(this.contentEl).setName(name), { label: name }, Object.values(names), values.indexOf(selected), (i) => {
      const value = values[i];
      if (value !== undefined) apply(value);
    });
  }

  private addButtons(): void {
    const buttons = new Setting(this.contentEl);
    if (this.own !== undefined) buttons.addButton((button) => button.setButtonText("Back to generated").onClick(() => this.finish(undefined)));
    buttons
      .addButton((button) => button.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((button) => button.setButtonText("Save").setCta().onClick(() => this.save()));
  }

  private save(): void {
    // The field keeps its last valid number, but saving that would be confusing.
    const invalid = invalidField(this.contentEl);
    if (invalid !== null) {
      invalid.focus();
      return;
    }
    const { date, calendar } = this.options;
    // Later edits keep the original date, otherwise days played since then would change.
    const from = this.changesPast ? undefined : (this.own?.from ?? calendar.current);
    this.finish({
      date,
      temperature: this.temperature,
      sky: this.sky,
      wind: this.wind,
      reach: this.reach,
      ...(from === undefined ? {} : { from }),
    });
  }

  private finish(override: WeatherOverride | undefined): void {
    this.close();
    this.options.onSubmit(override);
  }
}

/** Lets the user set the weather of the day by hand, and saves it. Only for a day that has some weather. */
export function openWeather(plugin: CustomCalendarsPlugin, calendar: CalendarDef, date: CalDate): void {
  const weather = weatherOn(calendar, date);
  if (weather === undefined) return;
  new WeatherModal(plugin.app, {
    calendar,
    date,
    weather,
    unit: plugin.settings.temperatureUnit,
    onSubmit: (override) => {
      if (calendar.weather === undefined) return;
      const { overrides } = calendar.weather;
      const landscape = weather.place?.landscape;
      calendar.weather.overrides =
        override === undefined
          ? removeOverride(overrides, date, landscape)
          : setOverride(overrides, { ...override, ...(landscape === undefined ? {} : { landscape }) });
      plugin.requestSave();
    },
  }).open();
}
