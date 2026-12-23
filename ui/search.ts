// Finding a line in a list by typing part of it.

export interface Group<Line> {
  /** The heading over its lines, or none. */
  readonly name: string | null;
  readonly lines: readonly Line[];
}

/** The lines with what was typed anywhere in them, and the groups that still have one. `fold` leaves out of both what
    makes no difference. What it leaves nothing of is in none. */
export function found<Line extends { readonly seek: string }>(
  groups: readonly Group<Line>[],
  typed: string,
  fold: (text: string) => string,
): readonly Group<Line>[] {
  if (!typed.trim()) return groups;
  const sought = fold(typed);
  return groups
    .map(group => ({ ...group, lines: group.lines.filter(({ seek }) => sought && fold(seek).includes(sought)) }))
    .filter(({ lines }) => lines.length);
}
