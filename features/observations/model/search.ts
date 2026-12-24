// Finding a line in a list by typing part of it.

/** Letters and numbers alone, of any script, without capitals or Latin accents: "Zoë M." is "zoem". A mark on any other
    letter stays: a vowel in Punjabi is one. */
export const folded = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .replace(/[^\p{L}\p{M}\p{N}]/gu, '');

/** The groups of the Filter panel with what was typed anywhere in a line, and only the groups that still have one. */
export function found<Group extends { readonly lines: readonly { readonly seek: string }[] }>(
  groups: readonly Group[],
  typed: string,
): readonly Group[] {
  if (!typed.trim()) return groups;
  const sought = folded(typed);
  return groups
    .map(group => ({ ...group, lines: group.lines.filter(({ seek }) => sought && folded(seek).includes(sought)) }))
    .filter(({ lines }) => lines.length);
}
