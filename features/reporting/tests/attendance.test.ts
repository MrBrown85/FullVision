import { expect, it } from 'vitest';
import { attendanceNote, totalTyped } from '../model/attendance.ts';

it('takes a whole number from 0 to 200, and never rounds another (H18 H20)', () => {
  expect(['', ' 12 ', '0', '200'].map(totalTyped)).toEqual([null, 12, 0, 200]);
  expect(['201', '1.5', '-1', '1e3', 'two'].map(totalTyped)).toEqual(Array(5).fill(undefined));
});

it('warns of a total lower than an earlier report’s (H21)', () => {
  const before = { absences: 4, lates: 1, absencesIn: 1, latesIn: 1 };
  const reports = [{ number: 1, name: 'Report 1' }];
  expect(attendanceNote({ absences: 3, lates: 2, before }, reports, false)).toEqual({
    words: 'Lower than the 4 absences entered for the Report 1 report. Enter the total to date.',
    low: ['absences'],
  });
  expect(attendanceNote({ absences: null, lates: null, before }, reports, false).words).toBe(
    'Optional. Left out until entered.',
  );
});
