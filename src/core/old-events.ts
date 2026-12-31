// Events in notes written by older versions of the plugin. This is the only place that knows them: everything else reads only
// the current format, and src/events/old-notes.ts offers to convert the notes.

/** Keys that have been renamed since, from the old name to the current one. */
const RENAMED: Record<string, string> = {
  campaign: "story", // 0.23.0
};

/** The entry with the current keys, in the same order. Undefined when there is nothing to convert. */
export function convertOldEvent(raw: unknown): Record<string, unknown> | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return undefined;
  const entry = raw as Record<string, unknown>;
  // With both keys, the current one counts and the old one is just something that the user has there.
  const isOld = (key: string): boolean => RENAMED[key] !== undefined && !Object.hasOwn(entry, RENAMED[key]);
  if (!Object.keys(entry).some(isOld)) return undefined;
  return Object.fromEntries(Object.entries(entry).map(([key, value]) => [isOld(key) ? (RENAMED[key] ?? key) : key, value]));
}
