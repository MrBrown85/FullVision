import { expect, it } from 'vitest';
import { averageLines } from '../model/averageLines.ts';

it('puts a long average on two lines', () => {
  expect(averageLines('')).toEqual(['—']);
  expect(averageLines('3.1')).toEqual(['3.1']);
  expect(averageLines('7/10')).toEqual(['7/10']);
  expect(averageLines('59.6/80')).toEqual(['59.6', '/80']);
  expect(averageLines('3.0 · 75%')).toEqual(['3.0', '75%']);
});
