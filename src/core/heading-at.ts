const HEADING = /^ {0,3}#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/**
 * The heading that the given line of a note belongs to: the nearest one above it, or on it.
 * It is read from the text and not from what Obsidian knows about the note, because that is a few seconds old while typing.
 */
export function headingAt(lines: readonly string[], line: number): string | undefined {
  let heading: string | undefined;
  /** The marks that a block of code began with. A # in it is not a heading. */
  let fence: string | undefined;
  let start = 0;
  // Neither is a # in the properties at the beginning of the note, it is a comment there.
  if (lines[0]?.trimEnd() === "---") start = lines.findIndex((text, i) => i > 0 && text.trimEnd() === "---") + 1;

  for (const text of lines.slice(start, Math.max(start, line + 1))) {
    const marks = FENCE.exec(text)?.[1];
    if (fence !== undefined) {
      if (marks?.startsWith(fence) === true) fence = undefined;
    } else if (marks !== undefined) fence = marks;
    else heading = HEADING.exec(text)?.[1] ?? heading;
  }
  return heading === "" ? undefined : heading;
}
