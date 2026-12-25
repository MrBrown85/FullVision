import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { changedSince, printed, whoChoices } from '../model/printing.ts';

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
