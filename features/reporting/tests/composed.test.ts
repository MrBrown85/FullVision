import { expect, test } from 'vitest';
import { gradeNow, nothingIn, nowTrueOf } from '../model/composed.ts';

test('a changed grade says what the gradebook has now, and only a true sentence is called one that holds', () => {
  expect(gradeNow('B 82%', true)).toBe('The grade is now B 82%. The grade sentence still holds.');
  expect(gradeNow('C 64%', false)).toBe('The grade is now C 64%.');
  const change = { before: 'Ana has an A.', after: 'B 82%', id: '', line: '' };
  expect(nowTrueOf({ ...change, kind: 'grade' })).toBe('The gradebook shows B 82%.');
  expect(nowTrueOf({ ...change, kind: 'marks', after: 'Ana has a B.' })).toBe('Ana has a B.');
  expect(nothingIn({ part: 'support', isAll: true, search: '' }, 'Ana', 'Art 8')).toContain('No support lines');
});
