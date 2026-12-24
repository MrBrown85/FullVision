import { expect, it } from 'vitest';
import type { TermDates } from '../../../data-api/termDates.ts';
import { daysShown, dayShown, termProblem } from '../model/termProblem.ts';

const term = (name: string, starts: string, ends: string): TermDates => ({ number: null, name, starts, ends });
const autumn = term('Term 1', '2026-09-08', '2026-11-20');

it('marks the first problem in the row it belongs to (X12)', () => {
  const problemOf = (second: TermDates) => termProblem([autumn, second]);
  expect(problemOf(term(' ', '', ''))).toEqual({ at: 1, field: 'name', says: 'This term needs a name.' });
  expect(problemOf(term('Two', '', '2027-01-26'))).toEqual({ at: 1, field: 'starts', says: 'Two needs a start date.' });
  expect(problemOf(term('Two', '2026-11-21', ''))).toEqual({ at: 1, field: 'ends', says: 'Two needs an end date.' });
  expect(problemOf(term('Two', '2027-01-27', '2027-01-26'))).toEqual({
    at: 1,
    field: 'ends',
    says: 'Two ends before it starts.',
  });
  expect(problemOf(term('Two', '2026-11-20', '2027-01-26'))).toEqual({
    at: 0,
    field: 'ends',
    says: 'Term 1 and Two overlap: Two starts Nov 20.',
  });
});

it('allows a gap, and terms in any order (X12)', () => {
  expect(termProblem([term('Later', '2027-02-01', '2027-06-24'), autumn])).toBeNull();
  expect(termProblem([])).toBeNull();
});

it('writes a day as Jan 27, whatever the time zone', () => {
  expect(dayShown('2027-01-27')).toBe('Jan 27');
  expect(dayShown('')).toBe('');
  expect(daysShown(autumn)).toBe('Sep 8 – Nov 20');
});
