import { expect, it } from 'vitest';
import { fullDay, monthDay, monthOf, termDays } from '../model/dates.ts';

it('says a day, and nothing for none', () => {
  expect([monthDay('2026-10-01'), fullDay('2026-10-01'), monthOf('2026-10-01')]).toEqual([
    'Oct 1',
    'Oct 1, 2026',
    'October',
  ]);
  expect([monthDay(''), fullDay(''), monthOf('')]).toEqual(['', '', '']);
});

it('says a term’s days, with the year once when both are in it, and nothing for half of them', () => {
  expect(termDays('2026-09-08', '2026-11-27')).toBe('Sep 8 – Nov 27, 2026');
  expect(termDays('2026-11-30', '2027-02-26')).toBe('Nov 30, 2026 – Feb 26, 2027');
  expect(termDays('2026-09-08', '')).toBe('');
});
