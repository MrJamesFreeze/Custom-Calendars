import { type App, Modal, Setting, type TFile, parseFrontMatterAliases } from "obsidian";
import { addDays, compareDates, isLeapDay, isValidDate } from "../core/calendar";
import { parseHeading } from "../core/event-parsing";
import { type EventProblem, findEventProblems } from "../core/events";
import { GROUP_KINDS, type GroupKind, UNKNOWN_GROUP, findGroup, groupsOf, isUnknownGroup, usableGroups } from "../core/groups";
import { capitalize, sameName } from "../core/names";
import type { CalDate, EventEntry, Repeat, RepeatUnit } from "../core/types";
import {
  type CalendarEntry,
  type CustomCalendarsSettings,
  calendarProblems,
} from "../settings/data";
import { dateFields } from "../ui/date-fields";
import { FORM_CLASS, invalidField, numberField, selectField, setFieldError, textField } from "../ui/fields";
import { TextSuggest, type TextSuggestion } from "../ui/text-suggest";
import { NoteSuggest } from "../ui/note-suggest";
import { MISSING_HEADING, hasHeading, headingsOf } from "./event-link";
import { noteNameProblem } from "./note-events";

/** Where a new event is written: to the selected note, or to a new one with the given name. */
export type EventTarget = { file: TFile } | { newNote: string };

export interface EventFormOptions {
  settings: CustomCalendarsSettings;
  calendar: CalendarEntry;
  /** The date that the form starts with. */
  date: CalDate;
  /** The event being edited. When missing, a new one is created. */
  entry?: EventEntry;
  /** When the note is given in advance, the form does not ask for it. Null when it is given, but cannot be found. */
  note?: TFile | null;
  /** The heading that a new event starts with. */
  heading?: string | undefined;
  /** The selected day in another calendar, in case the user switches to it in the form. */
  dateIn: (calendar: CalendarEntry) => CalDate;
  /** Saves the event. If it throws an error, the form shows it and stays open. */
  onSubmit: (entry: EventEntry, target: EventTarget | undefined) => Promise<void> | void;
}

const UNITS: readonly RepeatUnit[] = ["day", "week", "month", "year"];

/**
 * The event form. The same for all paths: a new event from the calendar, editing, and the property in a note.
 *
 * Unlike in the settings, nothing is saved along the way. The note changes only after the button at the bottom is used,
 * closing the form with the cross or Esc leaves everything as it was.
 */
export class EventModal extends Modal {
  private calendar: CalendarEntry;
  private date: CalDate;
  private end: CalDate | undefined;
  private name: string;
  private heading: string;
  private readonly groups: Record<GroupKind, string | undefined>;
  private unit: RepeatUnit | undefined;
  private every: number;
  private until: CalDate | undefined;
  private missing: Repeat["missing"];

  private noteName = "";
  private noteFile: TFile | undefined;
  /** Tells below the heading whether the note has it. */
  private describeHeading: () => void = () => undefined;
  /** Visible only for a yearly event on a leap day. */
  private missingRow: Setting | undefined;
  /** Fields that show a problem of the event as a whole, such as an end before the start. */
  private readonly fields: Partial<Record<EventProblem["field"] | "note", HTMLElement>> = {};
  /** Fields with an error of showProblem. Other errors belong to the fields themselves, which remove them on their own. */
  private marked: HTMLElement[] = [];
  /** For an error that does not belong to any field: the note could not be saved. */
  private errorEl!: HTMLElement;
  private saving = false;

  constructor(
    app: App,
    private readonly options: EventFormOptions,
  ) {
    super(app);
    const { entry } = options;
    this.calendar = options.calendar;
    this.date = entry?.date ?? options.date;
    this.end = entry?.end;
    this.name = entry?.name ?? "";
    this.heading = entry?.heading ?? options.heading ?? "";
    this.groups = { category: entry?.category, campaign: entry?.campaign };
    this.unit = entry?.repeat?.unit;
    this.every = entry?.repeat?.every ?? 1;
    this.until = entry?.repeat?.until;
    this.missing = entry?.repeat?.missing;
  }

  override onOpen(): void {
    this.setTitle(this.options.entry === undefined ? "Add event" : "Edit event");
    this.modalEl.addClasses(["custom-calendars-event-modal", FORM_CLASS]);
    this.scope.register([], "Enter", (event) => {
      // Enter saves when pressed in a text field; on a button or a dropdown it does what it usually does.
      if ((event.target as HTMLElement).tagName !== "INPUT") return;
      event.preventDefault();
      void this.submit();
    });
    this.render();
  }

  override onClose(): void {
    this.contentEl.empty();
  }

  private render(): void {
    const { contentEl, options } = this;
    const cal = this.calendar.calendar;
    contentEl.empty();

    if (options.note === undefined) this.renderNote();

    const name = textField(
      new Setting(contentEl).setName("Name").setDesc("Optional. Shown in the calendar instead of the note name."),
      { label: "Name" },
      this.name,
      (value) => {
        this.name = value;
        this.clearError(); // it can be the name of the note too
      },
    );
    const aliases = (): TextSuggestion[] => {
      const frontmatter = this.file === undefined ? undefined : this.app.metadataCache.getFileCache(this.file)?.frontmatter;
      return (parseFrontMatterAliases(frontmatter) ?? []).map((text) => ({ text }));
    };
    new TextSuggest(this.app, name, aliases, (alias) => {
      this.name = alias;
    });
    this.renderHeading();

    // Calendars with an error in their definition are not offered, a date could not be entered in them.
    const calendars = options.settings.calendars.filter(
      (c) => c === this.calendar || calendarProblems(options.settings, c).length === 0,
    );
    if (calendars.length > 1) {
      selectField(
        new Setting(contentEl).setName("Calendar"),
        { label: "Calendar" },
        calendars.map((c) => c.calendar.name),
        calendars.indexOf(this.calendar),
        (index) => {
          const chosen = calendars[index];
          if (chosen !== undefined) this.changeCalendar(chosen);
        },
      );
    }

    this.fields.date = dateFields(new Setting(contentEl).setName("Date"), cal, this.date, (date) => {
      this.date = date;
      this.missingRow?.settingEl.toggle(this.canBeMissing());
      this.clearError();
    });
    this.renderOptionalDate(
      "Lasts more than one day",
      "Last day",
      "end",
      this.end,
      () => (isValidDate(cal, this.date) ? addDays(cal, this.date, 1) : this.date),
      (end) => {
        this.end = end;
      },
    );

    this.renderGroup("category", "");
    this.renderGroup("campaign", "Makes the event a session. Calendars show it as an icon next to the date.");

    this.renderRepeat();

    this.errorEl = contentEl.createDiv({ cls: "custom-calendars-error", attr: { role: "alert" } });
    new Setting(contentEl)
      .addButton((button) => button.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((button) =>
        button
          .setButtonText(options.entry === undefined ? "Add event" : "Save")
          .setCta()
          .onClick(() => void this.submit()),
      );
  }

  private changeCalendar(calendar: CalendarEntry): void {
    this.calendar = calendar;
    // A date from one calendar makes no sense in another, so start from the selected day of the new one.
    // Only an event that had no calendar keeps what is written in the note, because it may have been meant for this one.
    const { entry } = this.options;
    const written = entry?.calendar === undefined ? entry : undefined;
    const keep = (date: CalDate | undefined): CalDate | undefined =>
      date !== undefined && isValidDate(calendar.calendar, date) ? date : undefined;
    this.date = keep(written?.date) ?? this.options.dateIn(calendar);
    this.end = keep(written?.end);
    this.until = keep(written?.repeat?.until);
    for (const kind of GROUP_KINDS) {
      this.groups[kind] = findGroup(calendar.calendar, kind, written?.[kind] ?? this.groups[kind])?.name ?? written?.[kind];
    }
    this.render();
  }

  private renderNote(): void {
    const setting = new Setting(this.contentEl).setName("Note");
    const describe = (): void => {
      setting.setDesc(
        this.noteFile === undefined
          ? "Type a name for a new note, or pick an existing one."
          : `The event will be added to ${this.noteFile.path}.`,
      );
    };
    describe();
    const input = textField(setting, { label: "Note" }, this.noteName, (value) => {
      this.noteName = value;
      this.noteFile = undefined; // once the text is changed, this is no longer the selected note
      this.clearError();
      describe();
      this.describeHeading();
    });
    this.fields.note = input;
    new NoteSuggest(this.app, input, (file) => {
      this.noteName = file.basename;
      this.noteFile = file;
      describe();
      this.describeHeading();
    });
  }

  /** The note that the event is in, or will be in. Undefined for a note that does not exist yet. */
  private get file(): TFile | undefined {
    return this.options.note ?? this.noteFile;
  }

  private renderHeading(): void {
    const setting = new Setting(this.contentEl).setName("Heading");
    this.describeHeading = (): void => {
      const { file } = this;
      const heading = parseHeading(this.heading);
      // The heading above the cursor surely exists, only Obsidian may not know about it yet.
      const isKnown = heading === undefined || heading === parseHeading(this.options.heading);
      const isMissing = file !== undefined && !isKnown && !hasHeading(this.app, file, heading);
      // Not an error: the heading may be written later.
      setting.setDesc(isMissing ? `${MISSING_HEADING(heading)}, so it opens at the beginning.` : "Optional. Where in the note the event opens.");
    };
    this.describeHeading();
    const input = textField(setting, { label: "Heading" }, this.heading, (value) => {
      this.heading = value;
    });
    input.addEventListener("change", () => this.describeHeading()); // only after leaving the field, not after every letter
    const headings = (): TextSuggestion[] =>
      (this.file === undefined ? [] : headingsOf(this.app, this.file)).map(({ heading, level }) => ({ text: heading, detail: `H${level}` }));
    new TextSuggest(this.app, input, headings, (heading) => {
      this.heading = heading;
      this.describeHeading();
    });
  }
  /** A toggle and a date below it, which is visible only when the toggle is on. */
  private renderOptionalDate(
    toggleName: string,
    dateName: string,
    field: "end" | "until",
    value: CalDate | undefined,
    initial: () => CalDate,
    apply: (date: CalDate | undefined) => void,
  ): Setting[] {
    const toggleRow = new Setting(this.contentEl).setName(toggleName);
    const dateRow = new Setting(this.contentEl).setName(dateName);
    const show = (date: CalDate | undefined): void => {
      dateRow.controlEl.empty();
      dateRow.settingEl.toggle(date !== undefined);
      if (date === undefined) return;
      this.fields[field] = dateFields(dateRow, this.calendar.calendar, date, (changed) => {
        apply(changed);
        this.clearError();
      });
    };
    toggleRow.addToggle((toggle) =>
      toggle.setValue(value !== undefined).onChange((on) => {
        const date = on ? initial() : undefined;
        apply(date);
        show(date);
        this.clearError();
      }),
    );
    show(value);
    return [toggleRow, dateRow];
  }

  /** The choice of a category or of a campaign. It is not there when the calendar has none. */
  private renderGroup(kind: GroupKind, desc: string): void {
    const cal = this.calendar.calendar;
    const names = usableGroups(groupsOf(cal, kind)).map((group) => group.name);
    // One that the calendar does not have is offered too, otherwise the form would claim that the event has none.
    const chosen = this.groups[kind];
    if (isUnknownGroup(cal, kind, chosen)) names.push(chosen);
    if (names.length === 0) return;

    const label = capitalize(kind);
    const setting = new Setting(this.contentEl).setName(label);
    const describe = (): void => {
      const name = this.groups[kind];
      setting.setDesc(isUnknownGroup(cal, kind, name) ? `${UNKNOWN_GROUP(kind, name)}. Choose another one, or add it in the settings.` : desc);
    };
    describe();
    const current = names.findIndex((name) => sameName(name, chosen ?? ""));
    selectField(setting, { label }, ["None", ...names], current + 1, (index) => {
      this.groups[kind] = index === 0 ? undefined : names[index - 1];
      describe();
    });
  }

  private renderRepeat(): void {
    const setting = new Setting(this.contentEl).setName("Repeats");
    // Rows that make sense only for a repeating event.
    const details = this.contentEl.createDiv();
    this.fields.repeats = selectField(
      setting,
      { label: "Repeats" },
      ["Never", "By days", "By weeks", "By months", "By years"],
      this.unit === undefined ? 0 : UNITS.indexOf(this.unit) + 1,
      (index) => {
        this.unit = UNITS[index - 1];
        renderDetails();
        this.clearError();
      },
    );
    const renderDetails = (): void => {
      details.empty();
      this.missingRow = undefined;
      const { unit } = this;
      if (unit === undefined) return;
      const interval = new Setting(details).setName("Interval");
      const describe = (): void => {
        interval.setDesc(this.every === 1 ? `Every ${unit}.` : `Every ${this.every} ${unit}s.`);
      };
      describe();
      this.fields.interval = numberField(interval, { label: "Interval", min: 1 }, this.every, (n) => {
        this.every = n;
        describe();
        this.clearError();
      });
      if (unit === "year") {
        this.missingRow = new Setting(details).setName("In years without this day");
        selectField(
          this.missingRow,
          { label: "In years without this day" },
          ["Leave it out", "Use the last day of the month"],
          this.missing === undefined ? 0 : 1,
          (index) => {
            this.missing = index === 0 ? undefined : "lastDay";
          },
        );
        this.missingRow.settingEl.toggle(this.canBeMissing());
      }
      const rows = this.renderOptionalDate(
        "Stops repeating",
        "Repeats until",
        "until",
        this.until,
        () => this.date,
        (until) => {
          this.until = until;
        },
      );
      for (const row of rows) details.appendChild(row.settingEl);
    };
    renderDetails();
  }

  /** Is it a leap day? Without it, its month still has a last day, so there is something to choose from. */
  private canBeMissing(): boolean {
    const cal = this.calendar.calendar;
    return isValidDate(cal, this.date) && isLeapDay(cal, this.date);
  }

  // ---------- Saving ----------

  private showError(message: string): void {
    this.errorEl.setText(message);
    this.errorEl.scrollIntoView({ block: "nearest" });
  }

  private showProblem(field: EventProblem["field"] | "note", message: string): void {
    const el = this.fields[field];
    if (el === undefined) return this.showError(message);
    setFieldError(el, message);
    this.marked.push(el);
  }

  private clearError(): void {
    this.errorEl.empty();
    for (const el of this.marked) setFieldError(el, undefined);
    this.marked = [];
  }

  private buildEntry(): EventEntry {
    const entry: EventEntry = { date: this.date, calendar: this.calendar.calendar.name };
    if (this.end !== undefined && compareDates(this.end, this.date) !== 0) entry.end = this.end;
    if (this.name.trim() !== "") entry.name = this.name.trim();
    const heading = parseHeading(this.heading);
    if (heading !== undefined) entry.heading = heading;
    for (const kind of GROUP_KINDS) {
      const name = this.groups[kind];
      if (name !== undefined) entry[kind] = name;
    }
    if (this.unit !== undefined) {
      entry.repeat = { every: this.every, unit: this.unit };
      if (this.until !== undefined) entry.repeat.until = this.until;
      if (this.missing !== undefined && this.unit === "year" && this.canBeMissing()) entry.repeat.missing = this.missing;
    }
    return entry;
  }

  private async submit(): Promise<void> {
    if (this.saving) return;
    const entry = this.buildEntry();

    let target: EventTarget | undefined;
    let noteProblem: string | undefined;
    if (this.options.note === undefined) {
      if (this.noteFile !== undefined) {
        target = { file: this.noteFile };
      } else {
        // Without a name for the note, the name of the event is enough.
        const name = this.noteName.trim() === "" ? this.name : this.noteName;
        noteProblem = noteNameProblem(name);
        target = { newNote: name.trim() };
      }
    }
    this.clearError();
    if (noteProblem !== undefined) this.showProblem("note", noteProblem);
    // A field with nonsense in it (year 0 AD, letters in a number) already says so. It keeps its last valid value, but saving that would be confusing.
    if (invalidField(this.contentEl) === null) {
      for (const { field, message } of findEventProblems(this.calendar.calendar, entry)) this.showProblem(field, message);
    }
    const invalid = invalidField(this.contentEl);
    if (invalid !== null) {
      invalid.focus(); // the reason is right below it
      return;
    }

    this.saving = true;
    try {
      await this.options.onSubmit(entry, target);
      this.close();
    } catch (error) {
      this.showError(error instanceof Error ? error.message : String(error));
    } finally {
      this.saving = false;
    }
  }
}
