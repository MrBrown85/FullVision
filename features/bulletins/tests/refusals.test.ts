// Why a file is refused, with what to do about it (Q12 Q13 Q14).
import { expect, it } from 'vitest';
import { refusedFile } from '../model/refusals.ts';

it('tells what can be done about each', () => {
  expect(refusedFile('locked')).toBe('That PDF has a password. Save a copy without one, then add it.');
  expect(refusedFile('heic')).toBe('Save that photo as a JPEG first, then add it.');
  expect(refusedFile('office')).toBe('Save it as a PDF first.');
});
