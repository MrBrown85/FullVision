import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { picksName, ticked } from '../model/picking.ts';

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
