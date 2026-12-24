import { beforeAll, expect, it } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { readBank } from '../model/bank.ts';
import { readShown } from '../model/shown.ts';
import { LAB, openMade } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade();
});

it('lists what is used first, and a search leaves what matches (O2 O3 O4)', () => {
  const asked = { isAll: false, search: '', open: [] };
  expect(readBank(classId, asked, false).groups.map(({ name }) => name)).toEqual([
    'Used in Made 8 · 1',
    'Not Used Yet · 1',
  ]);
  expect(readBank(classId, { ...asked, search: 'lab' }, false).rows.map(({ about }) => about)).toEqual([
    '2 Criteria · 2 Assessments',
  ]);
  expect(readBank(classId, { ...asked, search: 'zebra' }, false).none).toBe('No rubrics match.');
});

it('counts the class’s scores on each row, on all its work or one piece (O25 O26 O27)', () => {
  const all = readShown(classId, { from: classId, rubricId: LAB, only: '' });
  expect(all?.soFar?.words).toBe('4 scores across 2 assessments');
  expect(all?.rows[0]?.spread?.words).toBe('Extending 0, Proficient 2, Developing 1, Emerging 0');
  const [newest] = all?.uses ?? [];
  const one = newest && readShown(classId, { from: classId, rubricId: LAB, only: newest.id });
  expect(one?.soFar?.words).toBe('1 score across 1 assessment');
});
