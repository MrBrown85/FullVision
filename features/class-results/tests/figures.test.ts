import { expect, it } from 'vitest';
import { levelFigures, pointsFigures } from '../model/figures.ts';
import { ids } from './made.ts';

const span = { median: '8/10', lowest: '0/10', highest: '10/10', range: '2.0–4.0' };
const standing = { scored: 25, total: 27, missing: ids(), excused: ids(), late: ids() };
const said = (figures: ReturnType<typeof pointsFigures>) =>
  figures.map(({ name, text, more }) => `${name} ${text}${more}`);

it('says how the class did, a figure at a time (C4)', () => {
  const average = { text: '3.0', level: 3, word: 'Proficient', fill: 66 };
  expect(said(levelFigures(average, span, standing))).toEqual([
    'Class Average 3.0',
    'Median 8/10',
    'Range 2.0–4.0',
    'Scored 25 of 27',
  ]);
  expect(said(pointsFigures({ ...average, text: '7.3/10 · 73%' }, span))).toEqual([
    'Class Average 7.3/10 · 73%',
    'Median 8/10',
    'Lowest 0/10',
    'Highest 10/10',
  ]);
});

it('puts a dash where nobody has a score', () => {
  const none = { text: '', level: 0, word: '', fill: 0 };
  expect(said(pointsFigures(none, null))).toEqual(['Class Average —', 'Median —', 'Lowest —', 'Highest —']);
});
