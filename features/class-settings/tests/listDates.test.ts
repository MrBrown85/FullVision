import { expect, it } from 'vitest';
import { dateIn, isNumbers, orderOf } from '../model/listDates.ts';

it('reads a date as it is written (F22)', () => {
  for (const text of ['2012-05-15', 'May 15 2012', '15 May 2012', '5/15/2012', '5/15/12'])
    expect(dateIn(text, null)).toBe('2012-05-15');
});

it('refuses a day that isn’t real, and never moves it to another (F18)', () => {
  for (const text of ['2012-02-30', '31 April 2012', '2/29/2011', 'soon']) expect(dateIn(text, 'month')).toBe(null);
});

it('goes by what the dates prove, then by the heading, then asks (F17)', () => {
  expect(orderOf(['5/6/2012', '5/22/2012'], 'DOB')).toBe('month');
  expect(orderOf(['5/6/2012', '22/5/2012'], 'DOB (mm/dd/yyyy)')).toBe('day');
  expect(orderOf(['5/6/2012'], 'DOB (dd/mm/yyyy)')).toBe('day');
  expect(orderOf(['5/6/2012'], 'DOB')).toBe('ask');
  expect(orderOf(['2012-05-06'], 'DOB')).toBe(null);
  expect(dateIn('5/6/2012', 'ask')).toBe(null);
  expect(isNumbers('5/6/2012')).toBe(true);
});
