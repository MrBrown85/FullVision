import { expect, it } from 'vitest';
import { fullDay, monthDay, monthOf } from '../model/dates.ts';

it('says a day, and nothing for none', () => {
  expect([monthDay('2026-10-01'), fullDay('2026-10-01'), monthOf('2026-10-01')]).toEqual([
    'Oct 1',
    'Oct 1, 2026',
    'October',
  ]);
  expect([monthDay(''), fullDay(''), monthOf('')]).toEqual(['', '', '']);
});
