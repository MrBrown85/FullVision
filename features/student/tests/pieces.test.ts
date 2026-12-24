import { expect, it } from 'vitest';
import { countsOf, passes, rowOf, scoreOf } from '../model/pieces.ts';
import { pieceCalled } from './made.ts';

const missing = pieceCalled('m', { status: 'missing', gain: 4, description: 'Draw a cell' });
const excused = pieceCalled('e', { status: 'excused' });
const late = pieceCalled('l', { status: 'late', score: '81%', points: '65 / 80' });
const blank = pieceCalled('b', { isScored: false });

it('says Missing work is 0% only where there is a percent, and never shows a score kept under a status (H4 H5)', () => {
  expect([scoreOf(missing, true).main, scoreOf(missing, false).main]).toEqual(['0%', 'Missing']);
  expect([scoreOf(excused, true).main, scoreOf(blank, true).main]).toEqual(['Doesn’t count', 'Not assessed yet']);
  expect(scoreOf(late, true)).toMatchObject({ main: '81%', under: '65 / 80' });
});

it('counts late work as assessed, and Missing, Excused and blank work not (Q6)', () => {
  const all = [missing, excused, late, blank];
  expect(countsOf(all)).toEqual({ all: 4, assessed: 1, missing: 1 });
  expect(all.filter(passes('missing'))).toEqual([missing]);
});

it('says what handing a missing piece in adds, and what it asks for (R11 R12)', () => {
  const { task, facts } = rowOf(missing, true);
  expect(task).toBe('Draw a cell');
  expect(facts.map(({ name, text }) => `${name} ${text}`)).toEqual(['Was Due Oct 4', 'Adds About +4% to your grade']);
});
