import { expect, it } from 'vitest';
import { dayRange, schoolDays } from '../model/days.ts';

const names = (count: number, ...day: [number, number, number]) =>
  schoolDays(count, new Date(...day).getTime()).map(({ name }) => name);

it('starts on this week’s Monday and leaves out weekends (M11)', () => {
  expect(names(6, 2026, 9, 21)).toEqual([
    'Mon Oct 19',
    'Tue Oct 20',
    'Wed Oct 21',
    'Thu Oct 22',
    'Fri Oct 23',
    'Mon Oct 26',
  ]);
  expect(names(1, 2026, 9, 19)).toEqual(['Mon Oct 19']);
});

it('starts on the next Monday at a weekend (M11)', () => {
  expect(names(1, 2026, 9, 24)).toEqual(['Mon Oct 26']);
  expect(names(1, 2026, 9, 25)).toEqual(['Mon Oct 26']);
});

it('says the year once when both ends are in it', () => {
  expect(dayRange('2026-09-02', '2026-11-14')).toBe('Sep 2 – Nov 14, 2026');
  expect(dayRange('2026-12-21', '2027-01-08')).toBe('Dec 21, 2026 – Jan 8, 2027');
  expect(dayRange('2026-09-02', '')).toBe('Sep 2, 2026');
});
