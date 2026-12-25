import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { badgeOf, fitLine } from '../model/fit.ts';

const fit = (id: string, more = {}) => ({
  studentId: toStudentId(id),
  sheets: 1,
  isTooLong: false,
  hasNoComment: false,
  hasNoAttendance: false,
  tall: 100,
  ...more,
});
const ava = { id: toStudentId('ava'), shortName: 'Ava' };
const all = [fit('ava'), fit('ben', { sheets: 2, isTooLong: true, tall: 900 })];

it('says a report that can’t all print, before anything else of it (AB4 P6 P16)', () => {
  expect(all.map(each => badgeOf(each).words)).toEqual(['1 sheet', 'Too long']);
  expect(fitLine(all, 2, ava, id => id)).toEqual({
    words: '1 sheet for Ava · 3 sheets for the class, double-sided',
    tooLong: 'Too long for a page: ben',
  });
});
