import { expect, it } from 'vitest';
import { averageLines, averageSpoken } from '../model/averageLines.ts';
import { madeColumn } from './made.ts';

it('puts a long average on two lines', () => {
  expect(averageLines('')).toEqual(['—']);
  expect(averageLines('3.1')).toEqual(['3.1']);
  expect(averageLines('7/10')).toEqual(['7/10']);
  expect(averageLines('59.6/80')).toEqual(['59.6', '/80']);
  expect(averageLines('3.0 · 75%')).toEqual(['3.0', '75%']);
});

it('says whose results the button opens, the row in Competencies, and the average (K10)', () => {
  const lab = { title: 'Lab' };
  expect(averageSpoken(lab, null, '3.0 · 75%')).toBe('Class Results for Lab: 3.0 · 75%');
  expect(averageSpoken(lab, madeColumn('QP1'), '3.0')).toBe('Class Results for Lab, QP1: 3.0');
  expect(averageSpoken(lab, madeColumn('p', { takes: 'piece' }), '')).toBe('Class Results for Lab: no score');
  expect(averageSpoken({ title: '' }, null, '')).toBe('Class Results for this assessment: no score');
});
