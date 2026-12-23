// Finding a line in a list by typing part of it.

/** Letters and numbers alone, of any script, without capitals or Latin accents: "Zoë M." is "zoem". A mark on any other
    letter stays: a vowel in Punjabi is one. */
export const folded = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .replace(/[^\p{L}\p{M}\p{N}]/gu, '');

export interface Group<Line> {
  /** The heading over its lines, or none. */
  readonly name: string | null;
  readonly lines: readonly Line[];
}

/** The lines with what was typed anywhere in them, and the groups that still have one. A sign alone is in none. */
export function found<Line extends { readonly seek: string }>(
  groups: readonly Group<Line>[],
  typed: string,
): readonly Group<Line>[] {
  if (!typed.trim()) return groups;
  const sought = folded(typed);
  return groups
    .map(group => ({ ...group, lines: group.lines.filter(({ seek }) => sought && folded(seek).includes(sought)) }))
    .filter(({ lines }) => lines.length);
}
