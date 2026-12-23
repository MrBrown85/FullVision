/** How a class was last printed (data-api/printGrades.ts): kept for each class, from what the device kept for them all. */
import './setup.js';
import { beforeEach, expect, it } from 'vitest';
import { keepPrinting, readKeptPrinting } from '../data-api/printGrades.ts';

const FIRST = {
  paper: 'letter',
  size: 'normal',
  students: 'both',
  sortBy: 'last',
  finalGrade: true,
  average: true,
  late: true,
};
beforeEach(() => {
  for (const key of ['grades-print-options-a', 'gb-report-paper-a']) saveViewPref(key, null);
});

it('opens each class the way that class was last printed (M7 M8)', () => {
  expect(readKeptPrinting('a')).toEqual(FIRST);
  const kept = { ...FIRST, paper: 'legal', size: 'compact', sortBy: 'number', late: false };
  keepPrinting('a', { ...kept, sheet: 'attendance', term: '1' });
  expect(readKeptPrinting('a')).toEqual(kept);
  expect(readKeptPrinting('b')).toEqual(FIRST);
});

it('starts from what today’s box kept on the device, and shares its paper with Reports (M7)', () => {
  localStorage.setItem('grades-print-options', JSON.stringify({ size: 'compact', average: false }));
  saveViewPref('gb-report-paper-a', 'legal');
  expect(readKeptPrinting('a')).toEqual({ ...FIRST, paper: 'legal', size: 'compact', average: false });
});
