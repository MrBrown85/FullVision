// Who does it, and with whom: the students it is for, and the pairs and groups made of them.
import type { Way, WorkTogether } from '../../../data-api/assessmentFields.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { countOf, LABELS } from './labels.ts';

type Lists = readonly (readonly StudentId[])[];

/** The ways to do it, as the form names them. */
export const WAYS: readonly { readonly id: Way; readonly name: string }[] = [
  { id: 'individual', name: 'Individual' },
  { id: 'pair', name: 'Pair' },
  { id: 'group', name: 'Group' },
];

const without = (lists: Lists, ids: readonly StudentId[]): Lists =>
  lists.map(list => list.filter(id => !ids.includes(id)));

/** With these left out. A student left out is in no pair or group. */
export const withLeftOut = (together: WorkTogether, leftOut: readonly StudentId[]): WorkTogether => ({
  ...together,
  leftOut,
  pairs: without(together.pairs, leftOut),
  groups: without(together.groups, leftOut),
});

export const chosenOf = (students: readonly Student[], { leftOut }: WorkTogether): readonly Student[] =>
  students.filter(({ id }) => !leftOut.includes(id));

const NAMED = 6;

/** The button that opens the list, and who they are when it is not everyone. */
export function chosenWords(students: readonly Student[], together: WorkTogether) {
  const chosen = chosenOf(students, together);
  const isAll = chosen.length === students.length;
  const more = chosen.length > NAMED ? ` and ${chosen.length - NAMED} more.` : '.';
  const names = chosen
    .slice(0, NAMED)
    .map(({ name }) => name)
    .join(', ');
  return {
    button: `${isAll ? 'All ' : ''}${countOf(chosen.length, 'Student')}`,
    names: isAll ? '' : chosen.length ? names + more : LABELS.noStudents,
    count: `${chosen.length} of ${students.length} chosen`,
  };
}

/** Beside what a student sees, when it is not everyone's. '' otherwise. */
export function seenByWords(students: readonly Student[], together: WorkTogether): string {
  const { length } = chosenOf(students, together);
  if (!length || length === students.length) return '';
  return `Only the ${countOf(length, 'student')} chosen ${length === 1 ? 'sees' : 'see'} it.`;
}

function shuffled<T>(list: readonly T[]): readonly T[] {
  return list
    .map(each => ({ each, at: Math.random() }))
    .sort((a, b) => a.at - b.at)
    .map(({ each }) => each);
}

const empty = (count: number): Lists => Array.from({ length: count }, () => []);

const MOST_AT_LEAST = 2;
/** From two groups to one for each student. */
const countIn = (count: number, students: number): number => Math.max(MOST_AT_LEAST, Math.min(students, count));

/** The pairs or the groups, whichever it is done in. */
export const listsOf = ({ way, pairs, groups }: WorkTogether): Lists => (way === 'pair' ? pairs : groups);

const withLists = (together: WorkTogether, lists: Lists): WorkTogether =>
  together.way === 'pair' ? { ...together, pairs: lists } : { ...together, groups: lists };

/** Deals everyone it is for into pairs, with an odd one in the last, or into the number of groups. */
export function dealt(together: WorkTogether, students: readonly Student[]): WorkTogether {
  const ids = shuffled(chosenOf(students, together).map(({ id }) => id));
  const pairs = Math.max(1, Math.floor(ids.length / 2));
  if (together.way === 'pair')
    return withLists(
      together,
      empty(pairs).map((_, at) => ids.filter((_id, place) => Math.min(Math.floor(place / 2), pairs - 1) === at)),
    );
  const { groupCount } = together;
  return withLists(
    together,
    empty(groupCount).map((_, at) => ids.filter((_id, place) => place % groupCount === at)),
  );
}

/** To fill by hand. Any already made are kept. */
export function byHand(together: WorkTogether, students: readonly Student[]): WorkTogether {
  if (listsOf(together).length) return together;
  const pairs = Math.max(1, Math.floor(chosenOf(students, together).length / 2));
  return withLists(together, empty(together.way === 'pair' ? pairs : together.groupCount));
}

/** One group more or fewer. Dealt groups are dealt again; those made by hand stay, and the last one's students go back
    to Unassigned when it goes. */
export function withGroupCount(
  together: WorkTogether,
  by: -1 | 1,
  students: readonly Student[],
  isByHand: boolean,
): WorkTogether {
  const groupCount = countIn(together.groupCount + by, chosenOf(students, together).length);
  if (groupCount === together.groupCount) return together;
  const next = { ...together, groupCount };
  if (!together.groups.length) return next;
  if (!isByHand) return dealt(next, students);
  const more = empty(Math.max(0, groupCount - together.groups.length));
  return { ...next, groups: [...together.groups, ...more].slice(0, groupCount) };
}

/** "2 groups of 7, 2 of 8 · 30 students": the groups made, or with nobody in one yet, what dealing them would make. */
export function sizeWords({ groupCount, groups }: WorkTogether, students: number): string {
  const made = groups.map(({ length }) => length).filter(Boolean);
  const dealtOut = Array.from({ length: groupCount }, (_, at) => Math.floor((students + at) / groupCount));
  const sizes = made.length ? made : dealtOut;
  const said = [...new Set(sizes)]
    .sort((a, b) => a - b)
    .map((size, at) => {
      const count = sizes.filter(each => each === size).length;
      return `${at ? count : countOf(count, 'group')} of ${size}`;
    });
  const inAll = sizes.reduce((sum, size) => sum + size, 0);
  return `${said.join(', ')} · ${countOf(inAll, 'student')}`;
}

export interface TeamCard {
  /** Its place among the pairs or groups. Null for Unassigned. */
  readonly at: number | null;
  readonly name: string;
  readonly students: readonly Student[];
}

/** Each pair or group, then whoever is in none. */
export function teamCards(together: WorkTogether, students: readonly Student[]): readonly TeamCard[] {
  const noun = together.way === 'pair' ? 'Pair' : 'Group';
  const lists = listsOf(together);
  const placed = lists.flat();
  const rest = chosenOf(students, together).filter(({ id }) => !placed.includes(id));
  return [
    ...lists.map((list, at) => ({
      at,
      name: `${noun} ${at + 1}`,
      students: list.flatMap(id => students.find(student => student.id === id) ?? []),
    })),
    ...(rest.length ? [{ at: null, name: LABELS.unassigned, students: rest }] : []),
  ];
}

/** Moves a student to a pair or group, or to none. An emptied one stays, to be filled again. */
export function moved(together: WorkTogether, id: StudentId, to: number | null): WorkTogether {
  const lists = without(listsOf(together), [id]);
  return withLists(
    together,
    lists.map((list, at) => (at === to ? [...list, id] : list)),
  );
}
