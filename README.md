# Custom Calendars

[![Latest version](https://img.shields.io/github/v/release/MrJamesFreeze/Custom-Calendars?label=version)](https://github.com/MrJamesFreeze/Custom-Calendars/releases/latest)
[![Build](https://github.com/MrJamesFreeze/Custom-Calendars/actions/workflows/build.yml/badge.svg?branch=main)](https://github.com/MrJamesFreeze/Custom-Calendars/actions/workflows/build.yml)
[![Release](https://github.com/MrJamesFreeze/Custom-Calendars/actions/workflows/release.yml/badge.svg)](https://github.com/MrJamesFreeze/Custom-Calendars/actions/workflows/release.yml)

Build your own calendar for a fantasy world, or use the real one, and see events from your notes in it. Made for tabletop campaigns and worldbuilding.

![A month in a base, with the calendar view and the day view in the sidebar. Two stories have their sessions on the selected day.](docs/calendar.png)

## Features

- **Any calendar you can think of.** Weeks of any length, months of any length, festivals between months, leap days with exceptions, months that exist only in some years, festivals outside the week, several eras including years that count down, such as 44 BC.
- **Seasons and moons.** Seasons are colored lines above the days and carry over the end of the year. Every moon has its own cycle and colors, and its phases do not have to be evenly spread. You can also list the phases yourself, for example for a moon that is always full.
- **Weather.** Generated for every day from its season, with rain and cold that last several days. Set any day by hand, and the days around it follow. Plan a trip through mountains or a desert, and the weather changes on the way.
- **A week, a month or a year.** In the sidebar, in a wide tab, or as a view in Bases. An event over several days is one bar, even across weeks and months.
- **A day in detail.** Date, season, weather, moon phases and events of the selected day.
- **Events are your notes.** An event is a property of a note. One note can hold several events, even in different calendars.
- **A form instead of typing.** Add and edit events in a form, with multi-day events, repetition, and categories with their own colors and icons.
- **Sessions of your campaigns.** See when in the story you played, for several campaigns in one world, even when they overlap or go back in time.
- **The current date of your world.** Move it as the story goes on.

## Installation

The plugin is not in the Obsidian community directory yet. Until then:

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/MrJamesFreeze/Custom-Calendars/releases/latest).
2. Put them in the folder `.obsidian/plugins/custom-calendars` in your vault.
3. In Obsidian, open **Settings → Community plugins** and turn on **Custom Calendars**.

When you update it, replace these files but keep `data.json`, which holds your calendars. The plugin [BRAT](https://github.com/TfTHacker/obsidian42-brat) can install and update it for you: add `MrJamesFreeze/Custom-Calendars` in it as a beta plugin.

To look around first, download `custom-calendars-demo.zip` from the same release, unpack it and open the folder in Obsidian as a vault. It is a sample campaign with the plugin already in it, and the note **Start here** shows what you can try.

## Getting started

1. Open **Settings → Custom Calendars** and select the plus button to add a blank calendar. The buttons next to it add a calendar [from a file](#export-and-import) or a [ready-made one](#ready-made-calendars).
2. Select the calendar icon in the ribbon, or run the command **Open calendar view**.
3. Select the plus button in the calendar, or right-click a day and choose **Add event**.
4. Double-click a day to open the day view.

## Ready-made calendars

They are ready to use as soon as you add them. To change anything in them, such as the current date, select the pencil next to the calendar.

To move a calendar of your own to another vault, or to share it, see [Export and import](#export-and-import).

| Calendar | What it follows |
| --- | --- |
| **Gregorian** | the real world, with today as the current date |
| **Greyhawk** | the version with seven-day festivals and 364 days in a year |
| **Faerûn** | the Calendar of Harptos, with Shieldmeet and the phases of Selûne as in the official table |
| **Eberron** | the calendar of Galifar in 998 YK, with all twelve moons. Their cycles come from the calendar tool that Wizards of the Coast made in 2004. |
| **Krynn** | Dragonlance: the Solamnic calendar of *Shadow of the Dragon Queen*. The Night of the Eye comes every year and a half, counted from the one in *Brothers Majere*. |
| **Exandria** | Critical Role: the calendar of Tal'Dorei and Wildemount in 836 PD. No book says which weekday a date falls on or when the moons are full, so the weekdays and Catha follow fan calendars, and Ruidus the time when it was seen that year. |
| **Tamriel** | The Elder Scrolls: the beginning of *Skyrim*, with all six eras |

## Views

| View | Which events it shows | Good for |
| --- | --- | --- |
| **Calendar view** | the whole vault | a small month in the sidebar, or a year in a wide tab |
| **Day view** | the whole vault | what happens on a day, and which day of a longer event it is |
| **Calendar in a base** | the notes selected by the base | one campaign, one character, only holidays... |

The calendar view and the day view follow each other. A calendar in a base stands on its own, so you can have several of them open, each somewhere else. Double-click a day in it to see the day in the other two.

To add a calendar to a base, open its view menu, configure the view, and choose **Custom calendar** as the layout. There you also choose the calendar, the number of events per day, and whether to show the names of events and the seasons. The base remembers all of it, including whether it shows a week, a month or a year. Below the calendar, a base lists the events that cannot be shown, with the reason.

![A year in the calendar view](docs/year.png)

### Moving around

- Switch between **Week**, **Month** and **Year** at the top.
- A year can be an **Overview** of small months, or **Full months** below each other, with events and weather. Choose it next to the date.
- Select the date at the top to jump to any other date. In a year, select the name of a month to open it. The date and its buttons stay visible while you scroll.
- Use the arrow keys to move the selected day, and Page Up and Page Down to turn to another week, month or year.
- Hover over an event with Ctrl or Cmd held to preview its note, select it to open the note, or right-click it to edit or delete the event.
- When a day has more events than fit in, select **+2 more** to see all of them in the day view.
- In the day view, select the flag to make the day the current date of your world. The flag is filled on the current date.

### Commands and hotkeys

| Command | What it does |
| --- | --- |
| **Move current date to the next day**, **Move current date to the previous day** | moves the current date by one day |
| **Move current date by several days** | asks for a number of days, a negative one goes back |
| **Set current date** | asks for a date |
| **Insert current date** | writes the date at the cursor, for example *Fireseek 19, CY 996* |
| **Go to current date** | turns the calendar view and the day view to it |
| **Set weather on the current date** | opens the window for [setting the weather by hand](#days-set-by-hand) |
| **Insert weather of the current date** | writes it at the cursor, for example *Fireseek 19, 14 °C, partly cloudy, Desert* |
| **Change landscape on the current date** | moves the party to another [landscape](#trips-and-landscapes), or back to the default weather |
| **Plan or edit trip on the current date** | opens the window of a trip |
| **Change current story** | chooses the [current story](#the-current-story), or none |
| **Open last session** | opens the note of the last [session](#sessions-and-stories) of the current story, or of any story when none is current |
| **Show or hide sessions of other stories in the day view** | leaves only sessions of the current story there, or shows all of them again |
| **Update events from older versions** | [converts](#notes-from-older-versions) events in your notes |
| **Change default calendar** | chooses another default calendar from a list |

When you have more calendars, all but the last three exist twice. With *(default calendar)* at the end of the name, they work with your default calendar right away. With *(choose calendar)*, they ask which calendar to use. With a single calendar, there is only one of each, without anything at the end. The change of the default calendar is not there either.

- No calendar has to be open. The ones that are turn to the new day.
- The default calendar is the one that views show until you pick another. Changing it does not move any events.
- The commands have no hotkeys at first. To set your own, open **Settings → Hotkeys** and search for **Custom Calendars**.

### Settings of the views

They are in **Settings → Custom Calendars → More options**.

- **Events per day** sets how tall the days are in a wide week or month. Every calendar in a base has its own number.
- **Sessions** shows only sessions of the [current story](#the-current-story) in the day view.
- **Moon phases** moves the names and phases of moons in the day view to tooltips, which helps when a world has many of them.
- **Hidden tags** keep events of some notes out of the calendar view and the day view, for example secrets of the game master. A tag hides the tags nested in it too, so `secret` also hides `secret/npc`. Calendars in bases still show these events, because a base has filters of its own.

## Weather

Turn it on for a calendar in **Settings → Custom Calendars → the calendar → Weather**. It appears in the day view, in weeks, and in months wide enough for it. Temperatures can be in Celsius, Fahrenheit or Kelvin, which you choose in **Settings → Custom Calendars → More options**.

![A week with the weather of every day, and with icons of sessions next to the dates](docs/week.png)

All of it is computed from one number, the seed. The same day always has the same weather, and nothing is saved for it. A different seed gives different weather, also for days that have already been played.

### Seasons

Every season has its lowest and highest temperature and says how often it rains, is overcast or has strong wind. The first numbers are guessed from an English name such as Winter or Spring, and you can change them.

**Snow depends on the temperature, not on the season.** At 0 °C and below it snows, above it rains. A season is snowy when its temperatures are below freezing, whatever it is called.

Seasons blend into each other. A season is exactly as you set it in its middle, and the first days of spring are still almost as cold as the last days of winter.

### How the weather changes

The sky moves up and down on one scale, a little every day:

> clear → partly cloudy → overcast → light rain → heavy rain or thunderstorm

About four days in five stay where they were or move by one step, so a storm usually comes and goes through rain and clouds. The temperature and the wind then decide what exactly falls:

| On the scale | Above freezing | At freezing and below |
| --- | --- | --- |
| Light | light rain | light snow |
| Heavy | thunderstorm from 12 °C, otherwise heavy rain | blizzard in strong wind, otherwise heavy snow |

### Days set by hand

Select the pencil in the day view to set the weather of a day. The pencil is filled on such a day. On the days around it that change too, it is only colored, and its tooltip says which day influences them. You can choose anything, including fog and gales, which are never generated.

**Reach** says how many days on each side change too. They are pulled towards the day you set, less and less with distance: with a reach of 3 days by 85 %, 50 % and 15 %. The temperature, the sky and the wind all move this way, so the days in between get the steps of the scale above. For example, a blizzard at −14 °C set on day 21, with day 19 as the current date:

| Day | Generated | With the blizzard |
| --- | --- | --- |
| 18 | 0 °C, clear | 0 °C, clear (already played) |
| 19 | −2 °C, clear | −8 °C, light snow |
| 20 | 0 °C, light snow | −12 °C, blizzard |
| **21** | 6 °C, light rain | **−14 °C, blizzard** |
| 22 | 3 °C, light rain | −12 °C, blizzard |
| 23 | 8 °C, heavy rain | −3 °C, heavy snow |
| 24 | 1 °C, light rain | −1 °C, light snow |
| 25 | −1 °C, overcast | −1 °C, overcast |

- Days before the current date keep their weather, unless you turn on **Change days already played**.
- When the reach of two such days overlaps, the days between them are a mix of both. The days you set stay exactly as you set them.
- Fog counts as overcast for the days around it, and a gale as strong wind.
- **Back to generated** in the form removes the change, and the days around return to what they were.

### Trips and landscapes

The seasons of a calendar are its default weather. When the party goes elsewhere, plan a trip:

1. Select the day when it sets out, and then the map icon next to the weather in the day view.
2. Choose a landscape, and how many days the party is on the way and how many it stays there.
3. Add more landscapes with the plus button. Dates are computed for you, so when the party is delayed, you change one number and the rest moves.

For example, a trip through mountains, with a teleport to a desert and two days back:

<img src="docs/trip.png" alt="The window of a trip through mountains and a desert, with dates computed from numbers of days" width="560">

- **On the way, the weather changes little by little.** After a third of the way to the mountains, it is colder by a third. With 0 days, it changes at once.
- **The last landscape can have no end.** Leave its days empty, and the party stays there until its next trip.
- Hover over the weather in the day view to see the default weather of that day. It works on days set by hand too.
- A new trip ends the one before it. On a day of a trip, the map icon offers both to edit the trip and to plan a new one.
- All landscapes share the seed, so a storm comes everywhere on the same day, only as snow to the mountains, and seldom to the desert.
- A day set by hand belongs to the landscape where it was set. A blizzard in the mountains does not change the desert.

There are six landscapes to begin with: Desert, Mountains, Coast, Forest, Swamp and Arctic. Their numbers are a guess, and you can change them, rename them or add your own on the **Weather** page of the calendar. They only say how the weather differs from the seasons, so they fit any calendar.

**Every story has its own trips**, and the weather follows those of the [current story](#the-current-story). Without one, the calendar has trips of its own.

## Events

Add an event from the calendar, from the day view, or with the commands **Add event** and **Add event to the current note**. Pick an existing note or type a name for a new one. An event can have a name of its own, and the form suggests the aliases of its note for it.

<img src="docs/event-form.png" alt="The event form of a session" width="560">

In the note, events appear as labels in the `event` property. Select a label to edit the event, or the plus button to add another one. The same labels work in the table view of Bases.

One note can have several events, for example a record of a whole session. With **Heading** in the form, the note opens at that heading when you select the event in a calendar. The form suggests the headings of the note, and you can type one that you will write later. The command **Add event to the current note** fills in the heading above your cursor. When the note does not have the heading, for example after you rename it, the label of the event has a warning and the note opens at the beginning.

If you prefer to write events by hand, this is the format. Only `date` and `calendar` are required:

```yaml
event:
  - date: { year: 996, month: 3, day: 11 }
    end: { year: 996, month: 3, day: 13 }
    name: Great Moons Glory
    heading: The first night
    category: Religious Holidays
    calendar: Greyhawk
    repeat: { every: 1, unit: year }
```

- Months are numbered from 1 in the order they have in the settings, including festivals. If you change their order later, events stay on the number, not on the name.
- `repeat` accepts `day`, `week`, `month` and `year`, and an optional `until` date.
- An event repeated by weeks keeps its weekday. Days outside the week, such as Midwinter in Faerûn, are not counted, and such an event cannot start on them.
- A yearly event on a leap day, such as February 29, is left out in the other years. With `missing: lastDay` in `repeat`, it moves to the last day of the month instead. The form offers the same choice.
- In notes, the year before year 1 is always 0, even in an era without a year 0. So 44 BC is `-43` and CY -1 is `0`. The form converts this for you.
- Without `calendar`, the event is not shown in any calendar and its label in the note has a warning. Select the label to choose a calendar.
- `heading` is a heading in the same note where the note opens. Without it, the note opens at the beginning.
- `category` is the name of a category from the settings of the calendar. An event with another one is still shown, but without a color and with a warning in the day view and in the note. The **Categories** page of the calendar lists such categories. You can add them with one click, or remove them from all notes.
- `story` makes the event a [session](#sessions-and-stories). A story that the calendar does not have works the same way as such a category.

### Categories

Every calendar has its own, on the **Categories** page in its settings. A category has a color and can have an icon, which you choose from the ones built into Obsidian. The icon is shown before the name of an event in a calendar, next to the category in the day view, and on the label in the note.

### Sessions and stories

A story is a campaign, an adventure, an act or anything else that you want to tell apart. A session is an event that belongs to a story. It says when in the world you played, not what happened there, so calendars show it apart from other events: as an icon in the color of its story, between the date and the weather. Hover over it to see the name of the session, and select it to open the note. The day view lists sessions above the weather.

1. Add your stories on the **Stories** page in the settings of the calendar, each with a color and an icon.
2. When you add an event to the note of a session, choose the **Story** in the form.

In the note, it looks like this:

```yaml
event:
  - date: { year: 576, month: 1, day: 1 }
    end: { year: 576, month: 1, day: 4 }
    story: Shadows over Greyhawk
    calendar: Greyhawk
```

- Several stories can share a world, and their sessions can overlap. A story has one icon in a day. When it has more sessions there, the icon asks which one to open.
- The date is always the one in the world. A prequel played last can be years before everything else.
- One note can have several sessions, for example the present and a flashback.
- Any note can be a session, also a daily note. Add an event with a story to it, for example with the command **Add event to the current note**. When the session has a heading of its own in the note, the note opens there.
- **Open last session** goes by the date in the world: it is the last session that starts by the current date. When more of them start on the same day, it opens the note that is last by name, which for daily notes is the latest one.
- In a narrow month, sessions are only dots, and a tooltip of the day has their names. A narrow week shows the names right away.

#### The current story

Choose the story that you are playing now at the top of the day view, on the **Stories** page, or with the command **Change current story**. **No story** is a choice too, and a calendar starts with it.

- The weather follows its [trips](#trips-and-landscapes).
- Its icon is the first one in a day, in all calendars and in bases. You see it even when there is no room for the others.
- The day view can show only its sessions. Turn off **Show sessions of all stories** in the same menu.

### Notes from older versions

Up to version 0.23.0, stories were called campaigns, and events in notes had `campaign` in place of `story`. The plugin reads only the current way. After the update, it converts its settings by itself and offers to convert your notes. When you refuse, it asks again the next time Obsidian starts. For notes that come later, for example from a backup, use the command **Update events from older versions**. When you sync a vault, update the plugin on all your devices.

### Renaming

When you rename a calendar, a category or a story, the plugin offers to update the notes that use the old name after you close the settings.

## Export and import

**Export**, the button with an arrow up next to a calendar in the settings, saves the whole calendar to a file: months, eras, moons, weather, categories, stories and the current date. On a phone or a tablet, the file goes to the main folder of your vault.

To add a calendar from such a file, select **Import from file**, the button with an arrow down above the list of calendars. When you already have a calendar of the same name, the new one gets a number, and nothing you have is overwritten.

Events are not in the file, because they belong to your notes.

## Requirements

Obsidian 1.14.0 or later, with the core plugin Bases turned on.

## Privacy

The plugin works entirely offline. It does not collect any data, and nothing leaves Obsidian.

It goes through all notes in your vault, because an event can be in any of them. It reads only what Obsidian already knows about them: their names, properties, tags and headings. This is also how it suggests notes and tags, and how it finds the notes to update after a renaming.

It does not touch files outside your vault, except for a calendar that you export or import yourself. It changes a note only when you add, edit or delete an event, or when you confirm a change of several notes after renaming a calendar, or renaming or removing a category or a story. After an update of the plugin that changes how events are written, it offers to convert your notes, and changes them only when you agree.

## Reporting bugs

Found something that does not work, or missing a feature? Open an [issue on GitHub](https://github.com/MrJamesFreeze/Custom-Calendars/issues). Please look first whether someone has already reported it.

For a bug, these help the most:

- What you did, what happened, and what you expected instead. A picture often says it best.
- The versions of the plugin and of Obsidian, and whether it is a computer or a phone. The command **Show debug info** in Obsidian lists them.
- For a problem with an event, its `event` property from the note.
- For a problem with a calendar, its file from [Export](#export-and-import). It has no notes or events in it, only the calendar.
- Whether it also happens in the demo vault, or with other plugins turned off.

Issues are public, so leave out anything from your notes that you do not want to share.

## Planned

- Separate temperatures for day and night.
- Festivals that stand between months without being counted as months.
- Updating events when months are reordered.

The whole list is in the backlog in [DEVELOPMENT.md](DEVELOPMENT.md).

## Changelog

### 0.24.0

- **Trips through landscapes.** Plan where the party goes and for how long, with the map icon in the day view. In mountains, a desert or another landscape, the weather is different, and it changes little by little on the way there. You can change the landscapes or add your own on the **Weather** page.
- **Changed:** campaigns are now called **stories**, because they can also be adventures or acts. After the update, the plugin offers to convert your notes. Until you agree, their sessions are shown as ordinary events. When you sync a vault, update the plugin on all your devices.
- **The current story.** The weather follows its trips, its icon is the first one in a day, and the day view can show only its sessions. Choose it at the top of the day view, or choose none.
- Hover over the weather in the day view to see the default weather of a day changed by hand or by a trip.
- New commands: go to the current date, move it by several days, set or insert its weather, change its landscape, plan a trip, change the current story, and open the last session.
- With a single calendar, every command is in the list only once.
- The year in a new blank calendar is just a number.

### 0.23.0

- **Campaigns and sessions.** A calendar can have campaigns, each with a color and an icon. An event that belongs to one is a session: calendars show it as an icon next to the date, and the day view lists it above the weather. Sessions of several campaigns can overlap or go back in time.
- **Icons of categories.** Choose one from the icons built into Obsidian. It is shown with events in calendars, in the day view and on labels in notes.
- **Hidden tags** in **More options** keep events of some notes out of the calendar view and the day view. Calendars in bases still show them.
- A demo vault with a sample campaign and a guide to everything the plugin does. Download `custom-calendars-demo.zip` from the release and open it in Obsidian.

### 0.22.1

- The plugin can be downloaded ready to use from its releases on GitHub, or installed with BRAT. You no longer have to build it yourself. Nothing changes in the plugin itself.

### 0.22.0

- An event can have a **Heading**, and its note then opens there. This helps when one note has several events, such as a record of a whole session. The form suggests the headings of the note with their levels.
- The command **Add event to the current note** fills in the heading above your cursor, so you can add events while you write.
- When the note does not have the heading any more, the label of the event has a warning and the note opens at the beginning.

### 0.21.0

- A calendar can be exported to a file and imported from it, for a backup, another vault or a friend. **Export** is next to every calendar in the settings, **Import from file** is above the list. Events are not in the file, they stay in your notes.

### 0.20.1

- Commands that change the current date or the default calendar are faster, because open calendars are redrawn only once. You notice it mainly in a year of full months.

### 0.20.0

- **Changed:** events in notes without `calendar` no longer belong to the default calendar and are not shown in any. Their label in the note has a warning; select it to choose a calendar. This affects only events written by hand, the form always fills the calendar in.
- Commands that move the current date by a day, set it, or insert it into a note. Each works with the default calendar right away, or asks for a calendar first. Another command changes the default calendar. You can give them hotkeys of your own.
- Events per day, moon phases and the temperature unit moved to a page called **More options**, above the list of calendars.
- A ready-made calendar is only added to the list, its page no longer opens.
- The default calendar is visible in the settings even before you add the first one.

### 0.19.1

- Nothing changes in the plugin itself. Only the measurement of its speed for developers is more reliable, it no longer slows down when its window is behind the others.

### 0.19.0

- A year can be shown as full months below each other, with events and weather. Choose **Full months** next to the date, **Overview** is the look from before. Every calendar view and every base remembers its own.
- The date, the buttons and the names of weekdays stay at the top while you scroll. In the day view, the date stays above a long list of events.
- No more tooltips on the choice of a week, month or year and on the choice of a calendar, where they only got in the way.

### 0.18.0

- A moon can have a list of its own phases, in any order and each with its number of days. The switch **Custom phases** is in the window with the phases of a moon.
- The same window shows what the moon looks like during one cycle.
- **Changed:** the list replaces the switch **Always full**. Moons that had it on are converted for you.
- In the ready-made calendar of Tamriel, every phase lasts three days, as in Skyrim. In a calendar that you have already added, turn on **Custom phases** for both moons.

### 0.17.2

- In the calendar of Exandria, Ruidus has phases and is full twice a year, as in *Tal'Dorei Campaign Setting Reborn*. In a calendar that you have already added, turn off **Always full** for Ruidus and set its offset to 16.

### 0.17.1

- A ready-made calendar of Exandria, the world of Critical Role.
- A moon can be always full, for those that do not wax and wane, such as Ruidus. The switch is in the window with the phases of a moon.

### 0.17.0

- Three more ready-made calendars: Eberron with its twelve moons, Krynn from Dragonlance, and Tamriel from The Elder Scrolls. They are offered in a window that says what each of them is.
- Leap months have a switch and rules of their own, and can have leap days too. Under every rule, you see the nearest years that match it. Months with 0 days from version 0.16.0 are converted for you.
- An era can be without year 0, so that the year before 1 is -1, or it can begin with it.
- A date that does not exist says why, in a red bubble at the wrong field.
- **Changed:** Greyhawk has no year 0 any more. This applies only to calendars that you add from now on, elsewhere you can turn it off on the **Eras** page.

### 0.16.0

- A ready-made calendar of Faerûn, with Shieldmeet and the phases of Selûne.
- A month can exist only in some years: give it 0 days and some leap days.
- A month can be outside the week. Its days have no weekday, and events repeated by weeks skip them.
- **Changed:** a yearly event on a leap day, such as February 29, is left out in the other years. It used to move to the last day of the month, which you can now choose in the form.
- The weather is shown in months too, when they are wide enough.
- When days are narrow, weekdays get their short names and the weather keeps only its icon, so nothing overlaps.

### 0.15.1

- Months with many events on a day are drawn faster.

### 0.15.0

- Repeating events are much faster, most of all in calendars with leap years. A year with hundreds of them opens right away.

### 0.14.1

- Labels of events in open notes follow changes in the settings right away, such as a new category or a different color.

### 0.14.0

- Categories always have a name, and no two have the same one. Unnamed and repeated ones from older versions are removed.
- A category that exists only in notes has a warning in the day view and in the note. The settings can add it, or remove it from all notes.
- The event form suggests aliases of the note as the name of the event.
- Weekdays, seasons, moons and eras without a name are called by their position, such as "Season 2".
- Wrong values are explained in a red bubble next to the field.
- A narrow week no longer moves sideways when you turn to another one.

### 0.13.2

- The pencil next to the weather is colored on days influenced by a day set by hand. This replaces a long text.
- This changelog.

### 0.13.1

- Temperatures can be in Kelvin too.
- The pencil is filled on a day with weather set by hand.
- It snows on days shown as 0 °C, not only below.
- A narrow week has more room for events.

### 0.13.0

- Weather, generated for every day from its season. Any day can be set by hand.

### 0.12.2

- A week that crosses New Year highlights both years, and its title is no longer cut off in a narrow sidebar.

### 0.12.1

- New README and images.

### 0.12.0

- Writing in a note no longer redraws open calendars, unless its events change.

### 0.11.0

- A calendar in a base can show a week or a year, not only a month.
- The number of events per day also sets the height of a wide week.

### 0.10.2

- A flag in the day view sets and marks the current date.

### 0.10.1

- Longer events say which day it is, for example "Day 2 of 5".
- All parts of an event light up together under the mouse, and there are fewer tooltips.

### 0.10.0

- Calendar view with a week, a month and a year, for the sidebar or a tab.
- An event over several days is one bar.
- You can set how many events fit in a day, the rest is shown as "+2 more".
- Every calendar in a base keeps its own month and selected day.

### 0.9.4

- Names and phases of moons can be in tooltips.
- Moons in the day view stay in place when their phase changes.

### 0.9.3

- The name of a new calendar is selected, ready to be typed over.

### 0.9.2

- A new calendar opens for editing right away.
- Calmer colors of seasons, and a different color for every new category.

### 0.9.1

- Initial release.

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

Greyhawk, the Forgotten Realms (Faerûn), Eberron and Dragonlance (Krynn) are settings of Dungeons & Dragons by Wizards of the Coast. Exandria is the world of Critical Role, and Tamriel is a setting of The Elder Scrolls by Bethesda. This plugin is an unofficial fan work and is not affiliated with or endorsed by any of them.

Released under the [MIT license](LICENSE).
