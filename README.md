# Custom Calendars

Build your own calendar for a fantasy world, or use the real one, and see events from your notes in it. Made for tabletop campaigns and worldbuilding.

![Month view with the day view next to it](docs/calendar.png)

## Features

- **Any calendar you can think of.** Weeks of any length, months of any length, festivals between months, leap days with exceptions, several eras including years that count down, such as 44 BC.
- **Seasons and moons.** Seasons are colored lines above the days and carry over the end of the year. Every moon has its own cycle and colors, and its phases do not have to be evenly spread.
- **Calendar as a view in Bases.** The base decides which notes are shown, the calendar shows them by month.
- **Day view in the sidebar.** Date, season, moon phases and events of the selected day. It always follows the calendar, and the calendar follows it.
- **Events are your notes.** An event is a property of a note. One note can hold several events, even in different calendars.
- **A form instead of typing.** Add and edit events in a form, with multi-day events, repetition and categories.
- **The current date of your world.** Move it as the story goes on.

## Getting started

1. Open **Settings → Custom Calendars** and select the plus button to add a blank calendar. The button next to it adds a ready-made one: Gregorian or Greyhawk (the version with seven-day festivals and 364 days in a year).
2. Create a base. Open the view menu, configure the view, and choose **Custom calendar** as its layout.
3. Select the plus button in the calendar, or right-click a day and choose **Add event**.
4. Double-click a day to open the day view.

## Events

Add an event from the calendar, from the day view, or with the commands **Add event** and **Add event to the current note**. Pick an existing note or type a name for a new one.

![The event form](docs/event-form.png)

In the note, events appear as labels in the `event` property. Select a label to edit the event, or the plus button to add another one. The same labels work in the table view of Bases.

If you prefer to write events by hand, this is the format. Only `date` is required:

```yaml
event:
  - date: { year: 996, month: 3, day: 11 }
    end: { year: 996, month: 3, day: 13 }
    name: Great Moons Glory
    category: Religious Holidays
    calendar: Greyhawk
    repeat: { every: 1, unit: year }
```

- Months are numbered from 1 in the order they have in the settings.
- `repeat` accepts `day`, `week`, `month` and `year`, and an optional `until` date.
- The year before year 1 is 0, so 44 BC is `-43`. The form converts this for you.

An event that cannot be shown, for example because of a date that does not exist, is listed under the calendar with the reason.

## Tips

- Use the arrow keys to move the selected day, and Page Up and Page Down to change months.
- Select the name of the month to jump to any date.
- Hover over an event with Ctrl or Cmd held to preview its note.
- Renaming a calendar or a category? When you close the settings, the plugin offers to update the notes that use the old name.
- Too many moons for a narrow sidebar? In the settings, under **Day view**, you can move their names and phases to tooltips.
- The day view shows events from the whole vault. The calendar shows only the notes selected by its base.

## Requirements

Obsidian 1.14.0 or later, with the core plugin Bases turned on.

## Privacy

The plugin works entirely offline. It does not collect any data and does not touch files outside your vault. It changes a note only when you add, edit or delete an event, or when you confirm an update after renaming.

## Planned

- Weather generated for each day from the seasons, with the option to set the weather of a day yourself.

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md).

```
npm install
npm run dev
npm test
```

The labels in the `event` property rely on a part of Obsidian that has no public API yet. If it changes, the property falls back to plain text and everything else keeps working.

## Usage of AI

This plugin was made with an AI tool, Claude by Anthropic. Jakub Frýz decides what the plugin does and how it should behave. Claude wrote the code, the tests, the texts and this documentation, and tried the plugin out in Obsidian.

| Plugin version | AI model |
| --- | --- |
| 0.1.0 | Claude Sonnet 5.5 |
| 0.2.0 and later | Claude Opus 5.6 |

The plugin itself does not use AI and does not send your notes anywhere.

## Credits

Made by [Jakub Frýz](https://github.com/MrJamesFreeze).

Inspired by [Calendarium](https://github.com/javalent/calendarium) and by the property labels of [Leaflet bases](https://github.com/requiae/obsidian-leaflet-bases-plugin). No code was taken from either.

Greyhawk is a setting of Dungeons & Dragons by Wizards of the Coast. This plugin is an unofficial fan work and is not affiliated with or endorsed by them.

Released under the [MIT license](LICENSE).
