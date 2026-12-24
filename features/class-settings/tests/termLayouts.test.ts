import { expect, it } from 'vitest';
import { LAYOUTS, layoutTerms, schoolYearOf } from '../model/termLayouts.ts';

it('ends the terms on the days today’s layouts do, in the school year the day is in (X10)', () => {
  const ends = (today: string) => LAYOUTS.map(layout => layoutTerms(layout, today).map(term => term.ends));
  const years = [
    ['2026-11-15', '2027-01-31', '2027-04-15', '2027-06-30'],
    ['2026-11-30', '2027-03-15', '2027-06-30'],
    ['2027-01-31', '2027-06-30'],
  ];
  expect(ends('2026-08-01')).toEqual(years);
  expect(ends('2027-07-31')).toEqual(years);
  expect(schoolYearOf('2027-08-01')).toBe(2027);
});

it('leaves no day between two terms', () => {
  const nextDay = (day: string) => new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10);
  for (const layout of LAYOUTS) {
    const terms = layoutTerms(layout, '2026-10-01');
    expect(terms.slice(1).map(({ starts }) => starts)).toEqual(terms.slice(0, -1).map(({ ends }) => nextDay(ends)));
  }
});
