import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { beside, picksName, ticked } from '../model/picking.ts';

const [ANA, BEN, CY] = [toStudentId('ana'), toStudentId('ben'), toStudentId('cy')];
const ALL = [ANA, BEN, CY];
const students = ALL.map(id => ({ id, name: `${id} One` }));

it('says whose reports print, and is everyone again once the last is ticked (O4 O23)', () => {
  expect(picksName(students, null)).toBe('All Students (3)');
  expect(picksName(students, [BEN])).toBe('ben One');
  expect(picksName(students, [ANA, CY])).toBe('2 of 3 Students');
  expect(picksName(students, [])).toBe('No Students Selected');
  expect(ticked(ALL, null, BEN)).toEqual([ANA, CY]);
  expect(ticked(ALL, [ANA, CY], BEN)).toBeNull();
});

it('steps through the list, only those picked when several are, and stops at the ends (P7 P8)', () => {
  expect(beside(ALL, ANA, null, null, 1)).toBe(BEN);
  expect(beside(ALL, ANA, [ANA, CY], null, 1)).toBe(CY);
  expect(beside(ALL, ANA, [ANA], null, 1)).toBe(BEN);
  expect(beside(ALL, CY, null, null, 1)).toBeNull();
  expect(beside(ALL, BEN, null, [CY], -1)).toBeNull();
});
