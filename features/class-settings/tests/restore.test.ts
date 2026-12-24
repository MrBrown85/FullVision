import { expect, it } from 'vitest';
import { backupLine, restoredName } from '../model/restore.ts';

it('says what a backup holds, and names a class left blank (Q7, Q10)', () => {
  const file = { problem: null, name: 'Science 8', students: 27, assessments: 1, hasSettings: true };
  expect(backupLine({ ...file, saved: '2026-11-03T18:00:00Z' })).toBe('27 Students · 1 Assessment · Saved Nov 3, 2026');
  expect(backupLine({ ...file, saved: '' })).toBe('27 Students · 1 Assessment');
  expect(restoredName('  ')).toBe('Restored Class');
});
