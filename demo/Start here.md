# Custom Calendars demo

A sample campaign in Greyhawk where you can try everything the plugin does. The current date is Needfest 1, CY 576, the same as in the ready-made calendar.

Nothing here can break your own notes, so feel free to change whatever you like.

## Views

1. Select the calendar icon in the ribbon on the left to open the **calendar view**, and the icon below it for the **day view**. They follow each other: select a day in one and the other turns to it.
2. Needfest is a festival of seven days between two months, so its month has a single week. Select the arrow at the top to go on to Fireseek.
3. Switch between **Week**, **Month** and **Year** at the top. In a year, choose **Overview** or **Full months** next to the date.
4. Select the date at the top to jump to any other date. In a year, select the name of a month to open it.
5. Drag the calendar view from the sidebar to the middle of the window. With more room, it shows the names of events and the weather.

The arrow keys move the selected day, Page Up and Page Down turn the pages.

## Calendar in a base

[[Everything.base]] shows the same campaign as a calendar in a base. It keeps its own date and its own choice of a week, a month or a year, so you can have it open somewhere else in time. Double-click a day in it to see that day in the day view.

The second view of the base is a table, where events are labels that you can select and edit.

## Events

Every event is a property of a note. Select its label in the note to edit it.

| Note | What it shows |
| --- | --- |
| [[Siege of the Old Mill]] | An event over several days, from Needfest to Fireseek. The day view says which day it is. |
| [[The Mass of Knowledge]] | An event repeated every week, always on Godsday. |
| [[Great Moons Glory]] | An event repeated every year, on Readying 11. |
| [[2026-12-05 Session 1]] | Two events in one note, here two parts of a session. Each opens the note at its own **heading**. |
| [[Stolen caravan]] | A note with an alias. When you edit its event, the form suggests the alias as the name. |

- **Add an event** with the plus button in the calendar, or right-click a day.
- **Edit or delete it** by a right-click on the event.
- **See its note** when you select it. Hover over it with Ctrl or Cmd held for a preview.
- Needfest 1 has more events than fit in. Select **+2 more** to see all of them in the day view.

## Categories and their icons

1. Open **Settings → Custom Calendars**, select the pencil next to Greyhawk and open **Categories**.
2. Select the icon next to the color of a category and choose another one. *Rumors* has none yet.
3. The icon is in front of the names of events, next to the category in the day view, and on the label in a note.

When you rename a category, the plugin offers to update the notes after you close the settings.

## Sessions and stories

A story is a campaign, an adventure or an act, and an event with a story is a session. It says when in the world you played, so it is not among the events: it is an icon between the date and the weather, in the color of its story.

1. Look at Needfest 4. One story ends its session there and another one begins.
2. Hover over an icon to see the story and the session, and select it to open the note. On Needfest 1 there are two sessions of one story, so it asks which one.
3. The day view has sessions above the weather, with their names.
4. [[2026-12-19 Prequel]] was played after the other two, but takes place before them, on Sunsebb 10. Only the date in the world matters.
5. The stories are in the settings of the calendar, on the page **Stories**. When you add an event, choose one of them in the form.

## Hidden tags

1. Look at Needfest 1 in the calendar view. *Smugglers in the harbor* is among its events, and its note has the tag `rumor/harbor`.
2. Open **Settings → Custom Calendars → More options**, type `rumor` in **Hidden tags** and press Enter.
3. The event is gone from the calendar view and from the day view, because the tag is nested in `rumor`.
4. The tag `secret` is already there, so [[The baron is a doppelganger]] is not in the views. [[Everything.base]] still shows it.

## Weather

Every day has its weather, generated from the season. The blizzard on Needfest 3 was set by hand, and it pulls the days around it towards itself.

1. Select Needfest 3 in the calendar and look at the pencil next to the weather in the day view. It is filled, because the day is set by hand. On the days around, it is only colored.
2. Select the pencil on any day to set its weather, or to return a day to the generated one.
3. The numbers of every season, and the seed that all the weather comes from, are in the settings of the calendar on the page **Weather**.

## Trips to other landscapes

The party of *Shadows over Greyhawk* sets out on Fireseek 13: three days up to the mountains, two days there, a teleport to a desert, and back home.

1. Select Fireseek 13 and go on day by day. The day view says where the party is, and it gets colder on the way to the mountains.
2. Select the map icon next to the weather and make the stay in the mountains longer. Everything after it moves.
3. Select the name of the story above the weather and choose *Harbor Nights*. That party went to the coast and has no plans to leave. Its icon is now the first one on Fireseek 11, where both stories have a session.
4. In the same menu, turn off **Show sessions of all stories**, and the day view leaves out sessions of the other one. Or choose **No story**, and the weather is the default one everywhere.
5. Select the map icon on any other day to plan a trip of your own.
6. The landscapes are on the page **Weather** in the settings of the calendar. Change them, or add your own.

## Seasons and moons

- The colored lines above the days are seasons. Spring begins on Readying 4.
- The day view shows the phases of Luna and Celene. Both are full on Richfest 4, once a year.
- Under **More options**, you can move the names of phases to tooltips, or change the temperature unit.

## The current date

- Select the flag in the day view to make the selected day the current date.
- Or open the command palette and type **current date**. The commands move it by a day or by several, set it, or insert it into a note, also with the weather. You can give them hotkeys.

## Your own calendar

Open **Settings → Custom Calendars**. Above the list of calendars, there are three buttons:

- **Add from preset** adds a ready-made calendar: Gregorian, Greyhawk, Faerûn, Eberron, Krynn, Exandria or Tamriel.
- **Import from file** adds one that was exported before.
- **Add blank calendar** starts from scratch.

The pencil next to a calendar opens its weekdays, months, eras, seasons, moons, weather and categories. The other buttons duplicate, export and delete it.

Once there are two calendars, the views get a switch at the top. Events belong to the calendar that they name, so a new calendar is empty.
