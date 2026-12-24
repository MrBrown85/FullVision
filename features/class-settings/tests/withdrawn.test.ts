import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { withdrawnOn } from '../model/withdrawn.ts';

it('says the day a student left, and nothing when it is not known (E4)', () => {
  const student = { id: toStudentId('s1'), name: 'Rowan Fairweather', number: '' };
  expect(withdrawnOn({ ...student, when: '2026-11-03T20:00:00Z' })).toBe('Withdrawn Nov 3, 2026');
  expect(withdrawnOn({ ...student, when: '' })).toBe('');
});
