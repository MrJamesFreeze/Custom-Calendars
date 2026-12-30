// Tags of notes. Obsidian does not care about letter case in them, and "session/greyhawk" is a tag nested in "session".

const withoutHash = (tag: string): string => tag.replace(/^#/, "");

/** Tags from a text that the user typed or pasted, with "#" or without it. A tag cannot have a space or a comma in it. */
export const parseTags = (text: string): string[] => text.split(/[\s,#]+/).filter((tag) => tag !== "");

/** Does the note have one of the wanted tags, or a tag nested in one of them? Tags of the note begin with "#". */
export function hasTag(tagsOfNote: readonly string[], wanted: readonly string[]): boolean {
  if (wanted.length === 0) return false;
  const tags = tagsOfNote.map((tag) => `${withoutHash(tag).toLowerCase()}/`);
  return wanted.some((tag) => tags.some((other) => other.startsWith(`${tag.toLowerCase()}/`)));
}

/** All different tags with the ones that they are nested in, sorted by name and without "#". */
export function uniqueTags(tags: Iterable<string>): string[] {
  const unique = new Map<string, string>();
  for (const tag of tags) {
    const parts = withoutHash(tag).split("/");
    parts.forEach((_, i) => {
      const name = parts.slice(0, i + 1).join("/");
      if (!unique.has(name.toLowerCase())) unique.set(name.toLowerCase(), name);
    });
  }
  return [...unique.values()].sort((a, b) => a.localeCompare(b));
}
