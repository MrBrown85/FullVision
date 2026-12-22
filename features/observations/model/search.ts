// Finding a line in a list by typing part of it.

/** Letters and numbers alone, without capitals or accents: "Zoë M." is "zoem". */
export const folded = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]/g, '');

export interface Group<Line> {
  /** The heading over its lines, or none. */
  readonly name: string | null;
  readonly lines: readonly Line[];
}

/** The lines with what was typed anywhere in them, and the groups that still have one. */
export function found<Line extends { readonly seek: string }>(
  groups: readonly Group<Line>[],
  typed: string,
): readonly Group<Line>[] {
  const sought = folded(typed);
  if (!sought) return groups;
  return groups
    .map(group => ({ ...group, lines: group.lines.filter(({ seek }) => folded(seek).includes(sought)) }))
    .filter(({ lines }) => lines.length);
}
