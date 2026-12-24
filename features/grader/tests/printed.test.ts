import { expect, it } from 'vitest';
import type { PrintStands } from '../../../data-api/rubricPrints.ts';
import { printedOf } from '../model/printed.ts';
import { cell } from './made.ts';

it('says a student’s rubric was printed, or has changed since, and nothing for a group (U2 P3)', () => {
  const door = (stands: PrintStands) => ({ readPrintMark: () => ({ stands, day: 'Oct 30' }) });
  expect(printedOf(cell, { group: '' }, door('printed'))).toEqual({ words: 'Printed Oct 30', isChanged: false });
  expect(printedOf(cell, { group: '' }, door('changed'))).toEqual({ words: 'Changed Since Printed', isChanged: true });
  expect(printedOf(cell, { group: '' }, door('unscored'))).toBe(null);
  expect(printedOf(cell, { group: 'Group 1' }, door('printed'))).toBe(null);
});
