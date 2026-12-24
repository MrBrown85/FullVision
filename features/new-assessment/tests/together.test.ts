import { expect, it } from 'vitest';
import { ALONE } from '../../../data-api/assessmentFields.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import {
  byHand,
  chosenWords,
  dealt,
  listsOf,
  moved,
  seenByWords,
  sizeWords,
  teamCards,
  withGroupCount,
  withLeftOut,
} from '../model/together.ts';

const students: readonly Student[] = Array.from({ length: 7 }, (_, at) => ({
  id: toStudentId(`s${at}`),
  name: `Student ${at}`,
  shortName: '',
  firstName: '',
  lastName: '',
  pronouns: '',
  number: '',
  flagged: false,
  initials: '',
  colour: '',
  designations: [],
}));
const ids = students.map(({ id }) => id);
const [first = toStudentId('s0'), second = toStudentId('s1')] = ids;
const sizes = (together: typeof ALONE) => listsOf(together).map(({ length }) => length);
const groups = { ...ALONE, way: 'group', groupCount: 3 } as const;

// Colin, 2026-12-23: a student left out does not see the work. Seven in the class, two left out: five see it.
it('says how many students see it, and nothing when it is everyone or nobody (L39)', () => {
  const words = (leftOut: typeof ids) => seenByWords(students, { ...ALONE, leftOut });
  expect(words([first, second])).toBe('Only the 5 students chosen see it.');
  expect(words([])).toBe('');
  expect(words(ids)).toBe('');
});

it('deals everyone it is for, once each, with an odd one in the last pair (L2 to L4, L8)', () => {
  const pairs = dealt({ ...ALONE, way: 'pair' }, students);
  expect(sizes(pairs)).toEqual([2, 2, 3]);
  expect(listsOf(pairs).flat().sort()).toEqual(ids);
  expect(sizes(dealt(groups, students))).toEqual([3, 2, 2]);
  expect(listsOf(dealt(withLeftOut(groups, [first]), students)).flat()).not.toContain(first);
});

it('keeps groups made by hand when there are fewer, and lets go of a student left out (L5, L8)', () => {
  const made = moved(moved(byHand(groups, students), first, 2), second, 0);
  const fewer = withGroupCount(made, -1, students, true);
  expect(listsOf(fewer)).toEqual([[second], []]);
  expect(teamCards(fewer, students).at(-1)).toMatchObject({ at: null, name: 'Unassigned' });
  expect(teamCards(fewer, students).at(-1)?.students).toHaveLength(6);
  expect(listsOf(withLeftOut(made, [second]))).toEqual([[], [], [first]]);
  const pairs = { ...ALONE, way: 'pair', pairs: [[first, second]] } as const;
  expect(listsOf(withLeftOut(pairs, [second]))).toEqual([[first]]);
  expect(withGroupCount({ ...groups, groupCount: 2 }, -1, students, true).groupCount).toBe(2);
  expect(withGroupCount({ ...groups, groupCount: 7 }, 1, students, true).groupCount).toBe(7);
});

it('says who, and how many in each (L1, L7)', () => {
  expect(chosenWords(students, ALONE)).toMatchObject({ button: 'All 7 Students', names: '' });
  expect(chosenWords(students, withLeftOut(ALONE, ids)).names).toBe('No students chosen.');
  expect(chosenWords(students, withLeftOut(ALONE, ids.slice(1))).names).toBe('Student 0.');
  expect(sizeWords({ ...groups, groupCount: 4 }, 30)).toBe('2 groups of 7, 2 of 8 · 30 students');
  const made = { ...groups, groups: [ids.slice(0, 1), ids.slice(1, 3), ids.slice(3, 5), []] };
  expect(sizeWords(made, 7)).toBe('1 group of 1, 2 of 2 · 5 students');
});
