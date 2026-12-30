import type { SettingDefinition, SettingDefinitionItem, SettingDefinitionPage } from "obsidian";
import { distinctColor } from "../core/colors";
import { moveItem } from "../core/editing";
import { type GroupKind, NO_CAMPAIGN, type UnknownGroup, groupsOf, usableGroups, withGroups } from "../core/groups";
import { capitalize, sameName } from "../core/names";
import { currentCampaign, setCurrentCampaign } from "../core/trips";
import type { GroupDef } from "../core/types";
import { type CalendarEditor, row, subpage, TABLE } from "./page-parts";
import { colorField, uniqueNameField } from "../ui/fields";
import { SESSION_ICON, iconField } from "../ui/icons";

// The pages Categories and Campaigns. They look the same and differ only in their texts.

const TEXTS = {
  category: {
    page: "Categories",
    desc: "Kinds of events, their colors and icons.",
    heading: "Event categories",
    empty: "No categories yet.",
  },
  campaign: {
    page: "Campaigns",
    desc: "Stories whose sessions you want to see in the calendar.",
    heading: "Campaigns and adventures",
    empty: "No campaigns yet. An event that belongs to a campaign is a session of it. Calendars show it as an icon next to the date, not among the events.",
  },
};

export function groupsPage(editor: CalendarEditor, kind: GroupKind): SettingDefinitionPage {
  const cal = editor.entry.calendar;
  const groups = groupsOf(cal, kind);
  const texts = TEXTS[kind];
  const replace = (changed: GroupDef[], focus?: GroupDef): void => editor.replace(withGroups(cal, kind, changed), focus);
  return subpage(editor, texts.page, texts.desc, () => groups.length, [
    ...(kind === "campaign" ? [currentCampaignRow(editor)] : []),
    {
      type: "list",
      cls: TABLE,
      heading: texts.heading,
      emptyState: texts.empty,
      addItem: {
        name: `Add ${kind}`,
        action: () => {
          const group = newGroup(kind, "", groups);
          replace([...groups, group], group);
        },
      },
      onReorder: (from, to) => replace(moveItem(groups, from, to)),
      onDelete: (index) => replace(groups.filter((_, i) => i !== index)),
      items: groups.map((group, i) =>
        row(`${capitalize(kind)} ${i + 1}`, (setting) => {
          colorField(setting, { label: "Color" }, group.color, (value) => {
            group.color = value;
            editor.changed();
          });
          iconField(editor.app, setting, { label: "Icon" }, group.icon, (icon) => {
            if (icon === undefined) delete group.icon;
            else group.icon = icon;
            editor.changed();
          });
          const problemWith = (value: string): string | undefined => {
            if (value.trim() === "") return "A name is required";
            const isTaken = groups.some((other) => other !== group && sameName(other.name, value));
            return isTaken ? `Another ${kind} already uses this name` : undefined;
          };
          const options = { label: "Name", placeholder: `${capitalize(kind)} name`, wide: true };
          const name = uniqueNameField(setting, options, group.name, problemWith, (value) => {
            group.name = value;
            editor.changed();
          });
          editor.focusIfNew(group, name);
        }),
      ),
    },
    {
      type: "list",
      heading: "Used in notes, but not defined",
      visible: () => editor.unknownGroups(kind).length > 0,
      // A getter, so that the notes are read when the page opens and not when the plugin starts.
      get items() {
        return editor.unknownGroups(kind).map((unknown) => unknownGroupRow(editor, kind, unknown));
      },
    },
  ]);
}

function currentCampaignRow(editor: CalendarEditor): SettingDefinitionItem {
  const cal = editor.entry.calendar;
  return {
    name: "Current campaign",
    desc: "The weather follows its trips, and its sessions come first in calendars. You can also change it in the day view.",
    visible: () => usableGroups(cal.campaigns).length > 0,
    render: (setting) => {
      setting.addDropdown((dropdown) => {
        dropdown.onChange((value) => {
          setCurrentCampaign(cal, usableGroups(cal.campaigns)[Number(value)]);
          editor.changed();
        });
      });
      const select = setting.controlEl.querySelector("select");
      const refresh = (): void => {
        if (select === null) return;
        const campaigns = usableGroups(cal.campaigns);
        select.empty();
        for (const [i, name] of [[-1, NO_CAMPAIGN] as const, ...campaigns.map(({ name }, index) => [index, name] as const)]) {
          select.createEl("option", { text: name, value: String(i) });
        }
        const current = currentCampaign(cal);
        select.value = String(current === undefined ? -1 : campaigns.indexOf(current));
      };
      refresh();
      return editor.onChanged(refresh); // names below may change
    },
  };
}

function newGroup(kind: GroupKind, name: string, others: readonly GroupDef[]): GroupDef {
  const group: GroupDef = { name, color: distinctColor(others.map((other) => other.color)) };
  // A session is only an icon in the calendar, so its campaign always has one.
  if (kind === "campaign") group.icon = SESSION_ICON;
  return group;
}

/** Something that events name, although the calendar does not have it. It can be added, or removed from the events. */
function unknownGroupRow(editor: CalendarEditor, kind: GroupKind, { name, count }: UnknownGroup): SettingDefinition {
  const cal = editor.entry.calendar;
  return {
    name,
    desc: eventCount(count),
    searchable: false,
    render: (setting) => {
      setting.addExtraButton((button) =>
        button
          .setIcon("plus")
          .setTooltip(`Add ${kind}`)
          .onClick(() => {
            const groups = groupsOf(cal, kind);
            editor.replace(withGroups(cal, kind, [...groups, newGroup(kind, name, groups)]));
          }),
      );
      setting.addExtraButton((button) =>
        button
          .setIcon("trash-2")
          .setTooltip("Remove from notes")
          .onClick(() => editor.removeFromNotes(kind, name)),
      );
      // The user may give this name to another one above, or change the notes.
      return editor.onChanged(() => {
        const current = editor.unknownGroups(kind).find((unknown) => sameName(unknown.name, name));
        setting.settingEl.toggle(current !== undefined);
        if (current !== undefined) setting.setDesc(eventCount(current.count));
      });
    },
  };
}

const eventCount = (count: number): string => (count === 1 ? "1 event" : `${count} events`);
