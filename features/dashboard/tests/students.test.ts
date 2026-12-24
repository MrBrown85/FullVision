import { expect, it } from 'vitest';
import { shortNameOf } from '../model/students.ts';

it('gives a student’s first name and last initial (Z15)', () => {
  expect(shortNameOf({ shortName: 'Noor', lastName: 'Khan' })).toBe('Noor K.');
  expect(shortNameOf({ shortName: 'Mary Jo', lastName: 'Lee' })).toBe('Mary Jo');
  expect(shortNameOf({ shortName: 'Cher', lastName: '' })).toBe('Cher');
});
