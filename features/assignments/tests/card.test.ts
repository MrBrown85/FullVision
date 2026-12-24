import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { toCard } from '../model/card.ts';
import { madeWork } from './made.ts';

it('counts one student’s own work with one picked, but Missing for the whole class (D15)', () => {
  const work = madeWork('Essay', { counts: { missing: 2, toGrade: 5, toReturn: 4, returned: 9 } });
  const [a] = [toStudentId('a')];
  const card = toCard(work, {
    today: '2026-10-16',
    studentsHavePage: true,
    isOpen: true,
    isOneStudent: true,
    lists: { submitted: [a], toGrade: [a], toGradeCount: 1, toReturn: [], notIn: [] },
    copies: [],
    minutes: null,
    asking: 0,
    students: null,
  });
  expect(card.counts.map(({ name }) => name)).toEqual(['2 Missing', '1 To Grade']);
  expect(card.mayGradeWork).toBe(false);
});
