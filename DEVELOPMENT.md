# Development notes

Documentation for developers. The description for users is in `README.md`, which the Obsidian directory shows on the page of the plugin.

**Status: all six planned steps are done** (calendar logic, settings, calendar in Bases and in the sidebar, day view, event form, weather). What comes next is in the backlog.

## Required software

**Only to try the plugin**

| Software | Version | What for |
| --- | --- | --- |
| [Obsidian](https://obsidian.md) | 1.14.0 or later (tested on 1.16.2) | running the plugin |

The built plugin is not in the repository. Build it as described below, or take it from a release.

**To change the code as well**

| Software | Version | What for |
| --- | --- | --- |
| [Node.js](https://nodejs.org) LTS | 26, or 24.15+ or 22.22.2+ | building and tests, includes `npm` |
| [Visual Studio Code](https://code.visualstudio.com) | any current one | editor, supports TypeScript without extensions (optional, any editor will do) |
| [Git](https://git-scm.com) | any current one | history of changes (optional) |

Installation on Windows from PowerShell (open a new window afterwards, so that the path to `npm` is loaded):

```powershell
winget install Obsidian.Obsidian
winget install OpenJS.NodeJS.LTS
winget install Microsoft.VisualStudioCode
winget install Git.Git
```

TypeScript, esbuild, ESLint, Vitest and the Obsidian types are not installed separately. `npm install` downloads them to the `node_modules` folder according to `package.json`.

## Trying it out in Obsidian

1. Create an empty test vault (not the one with your campaign).
2. Copy the contents of the `build` folder (`main.js`, `manifest.json` and `styles.css`) to `<vault>\.obsidian\plugins\custom-calendars\`. The name of the folder must be the same as the `id` in `manifest.json`.
3. In Obsidian, open Settings, Community plugins, turn off restricted mode and turn on Custom Calendars.
4. In the settings, open the Custom Calendars tab. The plus button adds a blank calendar, the button next to it adds a ready-made one (for example Gregorian or Greyhawk).
5. Create a new base. Click the name of the view in it, choose to configure the view and select Custom calendar as the Layout. Add an event with the plus button at the top right.

The repository also has a vault with a sample campaign in the `demo` folder. `npm run build` and `npm run dev` put the plugin into it, so after a build, open the folder as a vault and trust its author. Its settings are in the repository, so check what you commit after playing with them. The pictures in `README.md` are taken in this vault, so that everyone can see the same thing in it.

## Changing the code

In the folder of the plugin:

```
npm install       # once at the beginning
npm run dev       # watches for changes and updates the build folder after every save
npm test          # tests of the logic and the settings (on a mock of Obsidian)
npm run typecheck # type check
npm run lint      # Obsidian rules for plugins, also reports deprecated functions
npm run build     # type check and a minified plugin for release, in the build folder
npm run perf      # speed of the built plugin in a real Obsidian, see below
```

After building, turn the plugin off and on in Obsidian to load the new version.

`npm install` prints several `ERESOLVE overriding peer dependency` warnings. Some of the packages with Obsidian rules do not declare support for ESLint 10 yet, although they work with it. The warnings can be ignored.

## Performance

`npm run perf` starts a separate Obsidian with a temporary vault of 1500 notes with 1200 events and 300 sessions and measures how long the views take to draw, whether writing in a note freezes anything, and what stays in the memory. It takes about a minute, needs a fresh `npm run build`, and does not touch your vaults. When something is over its limit, it ends with an error; the limits are at the top of `scripts/perf.mjs`.

Run it before every major or minor version, not before a patch. A limit should be raised only on purpose, with a reason in the commit.

Look for optimizations at the same time, because a check that passes only says that nothing it measures is slow:

- Which numbers are the closest to their limits, or worse than in the previous version?
- What does the check not measure? Repeating events in a calendar with leap years were eight times slower than in Greyhawk, and nobody knew until they were measured. Add such a case to the check.
- Is there code that nothing uses, that only tests use, or that is written twice? Is a file too long to find one's way in it?

The result is a list of proposals with measured numbers. They are done only after the author agrees.

Views redraw only when something they show has changed. Obsidian announces every change of every note, so `event-index.ts` and `bases-view.ts` first compare the events with the last ones.

## Branches and versions

- **`dev`** is for everyday work. Changes are committed and pushed here, without raising the version every time.
- **`main`** has only finished versions. It is the default branch on GitHub, and the Obsidian directory reads `manifest.json` from it.

After every push to either of them, GitHub runs lint, tests and build (`.github/workflows/build.yml`). The Build badge in `README.md` shows the result for `main`; the one for `dev` is in the Actions tab.

To finish a version:

1. On `dev`, raise the version in `manifest.json`, `package.json`, `package-lock.json` and `versions.json`, and run lint, tests and build. For a major or minor version, also run the performance check (`npm run perf`). Add the version to the top of the Changelog in `README.md`: a few points about what users will notice, not a list of commits.
2. Merge `dev` into `main` right away. `main` has no commits of its own, so the merge only moves it forward (`git merge --ff-only dev`).
3. Tag that commit with exactly the number of the version (`0.10.0`, without `v`) and push `dev`, `main` and the tag together.
4. GitHub does the rest (`.github/workflows/release.yml`): it checks that the tag matches the version in all files, runs lint, tests and build, and publishes a release with `main.js`, `manifest.json`, `styles.css` and the demo vault in `custom-calendars-demo.zip`. Obsidian downloads only the first three. Its description is the part of the Changelog about the version. When something fails, no release is made and the reason is in the Actions tab of the repository. Fix it in a new patch version; a tag that is already published does not move.

## Structure

```
src/main.ts              life cycle of the plugin, loading and saving the settings
src/events/
  collect-events.ts      collects events from notes and records what cannot be displayed
  remove-group.ts        removing a category or a story from all notes
  update-notes.ts        changing several notes at once
  old-notes.ts           offers to convert notes with events from older versions
  event-index.ts         events from all notes for the calendar view and the day view, with a cache
  event-modal.ts         event form
  event-actions.ts       add, edit, delete; menu of an event
  note-events.ts         writing to the frontmatter, creating a note
  event-link.ts          opening the note of an event at its heading
  property-widget.ts     labels in the event property (internal Obsidian API)
  apply-renames.ts       updating notes after a renaming
src/state.ts             the selected day shared by the calendar view and the day view, change notifications
src/current-date.ts      commands for the current date, the current story and the default calendar
src/party-commands.ts    what commands do with the current story, its trips and the weather
src/usable-calendar.ts   checks the calendar for a command, or tells what is wrong
src/views/
  calendar-view.ts       calendar view: a week, a month or a year with events from the whole vault
  bases-view.ts          calendar in Bases: the same with events from the notes of the base
  period-calendar.ts     week, month or year with buttons and turning, shared by both calendars
  calendar-grid.ts       drawing of weekdays and days, shared by both calendars
  session-marks.ts       sessions of stories in the days of a calendar
  day-view.ts            day view
  view-types.ts          opening the calendar view and the day view (only one instance)
  weather-modal.ts       setting the weather of a day by hand
  trip-modal.ts          planning a trip through landscapes with another weather
  stale-views.ts         reopens calendars after the plugin is turned off or updated
  shared.ts              buttons, choice of a calendar, link to a note and messages shared by the views
src/ui/                  shared elements
  fields.ts              fields for rows with several values (text, number, color, selection)
  date-fields.ts         date: day, month, year and era
  date-modal.ts          window that asks for a date
  calendar-modal.ts      window with a list of calendars to choose from
  days-modal.ts          window that asks for a number of days
  choice-modal.ts        window with a short list to choose from, such as stories
  moon-icon.ts           drawing of a moon in the given phase
  weather-icon.ts        icon of the weather
  drag-rows.ts           moving rows in a window, with a mouse, a finger or arrows
  fit-days.ts            shorter weekdays and weather when days are narrow
  fit-text.ts            makes the font smaller so that the text does not wrap
  note-suggest.ts        note suggestions
  icons.ts               drawing and choosing of icons built into Obsidian
  tag-field.ts           several tags in one field, like the property with tags
  text-suggest.ts        suggestions of texts, such as aliases or headings of a note
  files.ts               saving a file for the user, and choosing one
  confirm-modal.ts       confirmation
src/settings/
  tab.ts                 settings tab: list of calendars, adding, copying, deleting
  calendar-page.ts       page of a calendar with its name, current date and links to subpages
  *-page.ts              the subpages: weekdays, months, eras, seasons, moons, weather; categories and stories share groups-page.ts
  more-options-page.ts   page with options for all calendars: events per day, moon phases, temperature unit, hidden tags
  page-parts.ts          what the pages have in common
  month-years-modal.ts   window with the years in which a month exists, and its leap days
  phases-modal.ts        window with the uneven or custom phases of one moon
  preset-modal.ts        window with the ready-made calendars
  calendar-file.ts       the format of an exported calendar, and reading it safely
  data.ts                what is saved to data.json, safe loading, checks of names
  migrate.ts             converts settings and exported calendars of older versions
  raw.ts                 reading of values from a file that may be damaged
  renames.ts             finds out what was renamed in the settings
src/core/                pure calendar logic, without Obsidian
  types.ts calendar.ts years.ts moons.ts phase-days.ts seasons.ts events.ts
  event-parsing.ts       converts the event property to events
  old-events.ts          converts events written by older versions
  event-format.ts        the opposite: an event to YAML and to text
  colors.ts              colors of seasons, a new color different from the ones in use
  month.ts               layout of a month and of a week, turning to the next one
  week-layout.ts         lines of events in a week, one bar for an event over several days, what does not fit in
  weather.ts noise.ts climate.ts landscapes.ts trips.ts weather-format.ts   weather, see How the weather works
  names.ts               what items without a name are called ("Season 2"), comparing names
  groups.ts              categories and stories, which events name, and sessions of stories
  heading-at.ts          the heading that a line of a note belongs to
  tags.ts                comparing tags of notes, including nested ones
  editing.ts             adding, moving and deleting items, including rewriting the references to them
src/presets/             blank calendar and presets (Gregorian, Greyhawk, Faerûn, Eberron, Krynn, Exandria, Tamriel); the list of presets is in index.ts
scripts/perf.mjs         performance check in a real Obsidian
scripts/release-notes.mjs   checks the version of a release and takes its description from the changelog
demo/                    vault with a sample campaign, the built plugin in it is not in the repository
test/                    tests; test/mocks/obsidian.ts is a small mock of Obsidian,
                         test/greyhawk-campaign.ts is the Greyhawk preset in a running campaign
```

## How the settings work

- They use the declarative API (`getSettingDefinitions`, Obsidian 1.13+): the code only describes what is in the settings and Obsidian draws it. This is why search in the settings, dragging of rows and deleting work.
- Every change is saved immediately (with a half-second delay while typing). There is no button to save or cancel.
- An invalid number turns red and is not saved. An empty or already used name of a calendar is not saved either.
- The calendar is checked after every change. Problems are listed at the top of the page and the calendar has a warning in the list.
- When a month or a weekday is moved or deleted, references to it are rewritten (seasons, the current date, the first weekday).
- A calendar is edited, copied, exported and deleted with the buttons in the list of calendars; deleting always asks for confirmation. Obsidian cannot add custom buttons to a row that opens a page, so they are added by a hidden last row of the list (`calendarButtons` in `tab.ts`). Only the pencil opens the page of a calendar, clicking the row does not.
- Weekdays, months, eras and the other lists are tables. The column headers are the labels of the first row; the other rows have theirs hidden, for screen readers only. In a narrow window every row has its labels. All of this is done in `styles.css`.
- Only icon buttons have a tooltip. A field has a label, and a placeholder when it is empty.
- A new item has an empty name. A month without a name is shown everywhere as "Month 5", an era without a format as just the number of the year.
- [Obsidian recommends](https://docs.obsidian.md/Plugins/User+interface/Settings) one field per row and a separate window for several values. The tables differ from this on purpose: sixteen months can be filled in with the keyboard, without opening sixteen windows.
- An event refers to its calendar, category and story by name. When you rename them, the plugin offers to update the affected notes after the settings close.

## Conventions of the core

- Months and days are numbered from 1. The year is a whole number in astronomical numbering (year 0 = 1 BC). Eras control how a year is written.
- Most calculations use the ordinal of a day counted from day 1 of year 1, see the comment in `calendar.ts`.
- A leap day belongs to a month and has a list of conditions; the last one that matches the year decides.
- A month may exist only in some years (`appears`, Shieldmeet in Faerûn). `monthLength` is then 0 in the other years, and everything that goes through months has to skip it. Leap days of such a month count only the years in which it exists: every 2 means every other time.
- A month may be outside the week (`outsideWeek`, festivals in Faerûn). Its days have no weekday, and weeks go on after them. `weekOrdinal` counts only the days that belong to weeks; repeating by weeks and weekdays use it instead of the ordinal. A week view ends before such days and they are a row of their own.
- Phase of a moon: `(ordinal of the day - offset) mod cycle`, 0 = new moon. Both the cycle and the offset may be decimal numbers. The new moon, the quarters and the full moon last one day, and proportionally longer for longer cycles (91 days: 3 days). A moon may have its own days of phases (`phaseDays`), and its look changes smoothly between them. Or it may have a list of phases (`phases`), each with its number of days, and then its look changes only between them and `cycle` is their sum. Versions 0.17.1 and 0.17.2 had `alwaysFull` instead, which is converted when the settings are loaded. Celene in the Greyhawk preset needs this; `test/moons.test.ts` compares it with the whole table of phases.
- Repetition of events: day, week, month, year. By months, a day that does not exist in a month becomes its last day. By years, the event is left out, unless it has `missing: lastDay`. When the whole month does not exist, it is always left out.

## Dependency on an internal API

The labels in the `event` property use a list of types that is not in the public API of Obsidian (the same way as leaflet-bases). If notes with events misbehave after an update of Obsidian, look for the cause in `src/events/property-widget.ts`. When the registration fails, the property is just shown as an unknown type and the rest of the plugin works. Everything else uses the public API.

## Changing the format of data

The plugin reads only the current format. Older ones are converted once, so the rest of the code does not know about them.

- **Settings and exported calendars** have a number of their format (`FORMAT` in `src/settings/migrate.ts`). For a new format, raise it and add a step from the version before it. Settings are converted and saved when the plugin starts, a file when it is imported. An older plugin refuses a newer file.
- **Events in notes** belong to the user. Add the renamed key to `src/core/old-events.ts`. The conversion of settings turns on `oldNotes`, and the plugin then asks after every start until there are no old events left.

## How the weather works

- `weatherOn` in `src/core/weather.ts` computes the weather of any day on its own from the seed of the calendar, the ordinal of the day and the climate. Only days set by hand are saved.
- `noise.ts` gives smooth noise: a random value every few days with a smooth transition, and small daily changes on top. Precipitation lasts 2.8 days on average, temperature changes by about 2 °C a day.
- The noise is converted so that all values from 0 to 1 are equally likely. A season with 40 % of precipitation therefore really has 40 % of wet days. The tests check this over many years.
- `climate.ts` blends seasons between their middles. Seasons without their own numbers get the usual ones by a word in their name.
- A day set by hand pulls the days around it towards its own weather. They end up between the generated weather and the set one, so none of them is more extreme than both. `from` is the current date at the time of saving; days before it do not change, not even after the current date moves on.
- Fog and a gale are never generated, only set by hand.
- `landscapes.ts` changes the climate: degrees are added, precipitation, clouds and strong wind are multiplied. The noise stays the same, so all landscapes share their storms.
- `trips.ts` finds where the party is (`placeOn`). Only the last trip that has started by that day counts. On the way, the numbers of two landscapes are blended. The first way of a trip starts from wherever the party was the day before.
- Trips are saved in their story, so that they are renamed, deleted and exported with it. Trips without a story are in `weather.trips`. Trips and days set by hand refer to a landscape by its name, and renaming it changes them right away.

## Backlog

- **Day and night separately in the weather.** Two temperatures, and possibly a different sky.
- **A current date for every story.** Now all stories of a calendar share one. It would change the commands and which days count as already played.
- **Movable holidays**, see below.
- **A week of its own for a month.** A month could have a different number of weekdays with their own names, as in Fantasy Calendar. Weeks would have to restart in such a month. To decide: what repeating by weeks means when the event started in a month with another week. Low priority, nobody needs it yet.
- **Non-months**, see below. Low priority.
- **Moving events after months are reordered.** Low priority. An event stores the position of its month, so after months are moved, inserted or deleted, events in notes point to a different month. After the settings close, the plugin should offer to update the notes, the same way as after a renaming. Until then there is only a warning on the Months page.

### Features that Calendarium has

Found in its changelog on December 26, 2026, so the list may not be complete.

- **API for other plugins.** Reading calendars, the current date and events, and converting dates to text.
- **Undo and redo in the settings of a calendar.** Now every change is saved right away and only the deletion of a calendar asks first.

A calendar inside a note, which Calendarium does with a code block, is covered by embedding a base.

### Movable holidays

Holidays such as Easter have no fixed date. A yearly event would get a rule that starts at its date and looks further on, in this order:

| Step | Easter Sunday |
| --- | --- |
| From the date | March 21 |
| Phase of a moon (optional) | the first full moon on that day or later |
| Weekday (optional) | the first Sunday after it |
| Shift in days | 0, Good Friday has -2 |

- Without a moon, it covers holidays such as the fourth Thursday of November: the first Thursday from November 22. So without a moon, the day it starts from has to count too.
- With the moon of the Gregorian preset, Easter came out the same as the official one in 186 of 200 years (1900 to 2099). In the others it differs by one to four weeks, because the church uses tables instead of the real moon.
- Until then, a note can hold the dates of several years as separate events.

### Non-months

Festivals in Greyhawk and Faerûn stand between months and are not months themselves. Today they are ordinary short months. The name is general on purpose: whether it is a festival, a holiday or a few extra days is up to the name of the item.

**Step 1, enough for Greyhawk**

- A month gets a switch, **Not a month**. The Greyhawk preset turns it on for Needfest, Growfest, Richfest and Brewfest.
- *Order* and *number* are two different things. The order is the position in the list, which is what `month` in a note and in the settings already means. It does not change, so existing events stay valid. The number is for people (Fireseek 1, Readying 2, Needfest none). It is not saved, it is computed by skipping non-months. Nothing shows it yet; it is there for a future date format.
- Events repeating **By months** get a choice of what to count. It is shown only when the calendar has a non-month:

  | Choice | Repeats | In the note |
  | --- | --- | --- |
  | Months (default) | every month, skips non-months | `unit: month` |
  | Non-months | every non-month, skips months | `unit: month, count: nonMonths` |
  | Both | months and non-months | `unit: month, count: both` |

- The interval counts only what is chosen: every 2nd non-month from Needfest falls on Needfest, Richfest and Needfest again.
- The choice depends on where the event starts, so that it always takes place on its first day. In a non-month: Non-months (preselected) or Both. In a month: Months or Both. The same is checked for events written by hand.
- Monthly events that already exist start to skip festivals once these are marked as non-months. This is intended.
- Repeating by days, weeks and years does not change. A weekly event such as The Mass of Knowledge still falls on every Godsday, during festivals too.

**Step 2, needed for Faerûn**

- **Display.** A page of its own is a waste for a single day, so it should be shown with the month before it.

## Release in the Obsidian directory

Obsidian downloads the files from the GitHub release whose tag matches the version in `manifest.json`, so once the plugin is in the directory, every version merged into `main` needs a release.

According to the [submission process](https://docs.obsidian.md/plugins/releasing/submit-plugin), the [requirements for plugins](https://docs.obsidian.md/community-directory/submission-requirements-for-plugins) and the [developer policies](https://docs.obsidian.md/Community+directory/Developer+policies).

Done: `README.md`, `LICENSE`, `manifest.json` with a description that follows the rules, commands without the name of the plugin in their ids, `eslint-plugin-obsidianmd` lint without errors or warnings.

The name Custom Calendars and the `id` `custom-calendars` were free in the list of plugins on December 25, 2026. The `id` cannot change after the release.

Before the release:

1. Make sure that the [repository](https://github.com/MrJamesFreeze/Custom-Calendars) is public and up to date. `node_modules` and `build` do not belong there, `.gitignore` takes care of that. `package-lock.json` does.
2. Finish a version as described in Branches and versions. 1.0.0 is a good choice for the first release.
3. Check that GitHub has published the release of the version with `main.js`, `manifest.json` and `styles.css`.
4. Change the Installation section in `README.md`: the plugin will be in the directory.
5. Sign in to [community.obsidian.md](https://community.obsidian.md) with an Obsidian account, connect GitHub and add the plugin. The review is automatic; errors are fixed with a new release with a higher version.

## Out of scope

Nested events, events in the text of a note (Calendarium reads them from `<span>` elements; here an event can open its note at a heading instead, without reading the text of every note), import from other plugins, the transition from the Julian to the Gregorian calendar.
