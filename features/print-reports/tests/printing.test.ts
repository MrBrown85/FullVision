import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { changedSince, fileName, printed, warnings, whoChoices } from '../model/printing.ts';

const [ava, ben, cy] = ['ava', 'ben', 'cy'].map(name => ({ id: toStudentId(name), name }));
if (!ava || !ben || !cy) throw new Error('nobody');
const from = { shown: ben, picked: [ava, ben, cy], changed: [cy.id], last: 'Printed Oct 20, 3:40 p.m.' };

it('prints this student alone, everyone picked, or those who changed, and nobody else (Z2 Z3)', () => {
  expect(printed(from, 'one')).toEqual([ben]);
  expect(printed(from, 'all')).toEqual([ava, ben, cy]);
  expect(printed(from, 'changed')).toEqual([cy]);
  expect(printed({ ...from, picked: [ava] }, 'all')).toEqual([ava]);
  expect(whoChoices({ ...from, shown: null, last: '' }).map(({ id }) => id)).toEqual(['all']);
});

it('counts a student never printed, or printed differently, as changed (Z3 AA9)', () => {
  const now = new Map([
    [ava.id, 'a'],
    [ben.id, 'b'],
    [cy.id, 'c'],
  ]);
  expect(changedSince(now, { [ava.id]: 'a', [ben.id]: 'old' })).toEqual([ben.id, cy.id]);
});

it('names those with no comment, and opens the first of them (Z9)', () => {
  const fit = { sheets: 1, isTooLong: false, hasNoComment: true, hasNoAttendance: false, tall: 1 };
  const fits = new Map([
    [ava.id, { ...fit, studentId: ava.id, hasNoComment: false }],
    [ben.id, { ...fit, studentId: ben.id }],
  ]);
  expect(warnings([ava, ben], fits)).toEqual([
    {
      words: 'ben has no Teacher Comment. The box prints with lines.',
      fix: { name: 'Write Them Now', first: ben.id },
    },
  ]);
});

it('names the file for one student or for the class (Z19)', () => {
  expect(fileName([ava], 'Science 8 Block A', 'Term 1')).toBe('Progress Report – ava – Science 8 Block A – Term 1');
  expect(fileName([ava, ben], 'Science 8 Block A', 'Term 1')).toBe('Progress Reports – Science 8 Block A – Term 1');
});
