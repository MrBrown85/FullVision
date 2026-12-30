// Someone is one person in every class of theirs, as in the database (database/functions/student.sql). Demo Mode's server
// keeps each class by itself, so each has them whole: they come with a place in the class, and a change to them goes to all.
import type { ThingEdit, ThingRow } from '../change.ts';

/** A class as this needs it. */
interface Room {
  readonly since: (number: number | null) => { readonly things: readonly ThingRow[] };
  readonly take: (rows: readonly ThingRow[]) => void;
}

/** The teacher's other classes. */
export interface Others {
  readonly others: () => readonly Room[];
}

const isPerson = ({ thing }: ThingRow): boolean => thing === 'person';

/** Those a change puts in the class, and whom another class has. */
export const comingIn = (
  things: readonly ThingEdit[],
  has: (id: string) => boolean,
  others: Others['others'],
): readonly ThingRow[] =>
  things.flatMap(({ thing, part, put }) => {
    if (thing !== 'student' || part !== 'person' || typeof put !== 'string' || has(put)) return [];
    const known = others().flatMap(room => room.since(null).things.filter(row => isPerson(row) && row.id === put));
    return known.slice(0, 1);
  });

/** Tells the other classes whom one changed after this number: fv.person_tell. */
export function tellPeople(changed: Room, after: number, others: readonly Room[]): void {
  const people = changed.since(after).things.filter(isPerson);
  if (!people.length) return;
  for (const room of others) {
    const theirs = new Set(room.since(null).things.flatMap(row => (isPerson(row) ? [row.id] : [])));
    const both = people.filter(({ id }) => theirs.has(id));
    if (both.length) room.take(both);
  }
}
