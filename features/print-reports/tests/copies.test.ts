import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { isIn, openOn } from '../model/copies.ts';

const [ava, ben, cy] = [toStudentId('ava'), toStudentId('ben'), toStudentId('cy')];
const copy = { students: [{ studentId: ben }, { studentId: cy }] };
const inClass = [ava, ben, cy];

it('opens on the student on screen, else on one of its own, and never says it has someone it hasn’t (O22)', () => {
  expect(openOn(copy, cy, inClass, inClass)).toBe(cy);
  expect(openOn(copy, ava, inClass, inClass)).toBe(ben);
  expect(openOn(copy, ava, [ava, cy], inClass)).toBe(cy);
  expect(openOn(copy, ava, [ava], inClass)).toBe(ben);
  expect(openOn(copy, ava, [ava], [ava])).toBeNull();
  expect([isIn(copy, ava), isIn(copy, null), isIn(copy, ben)]).toEqual([false, false, true]);
});
