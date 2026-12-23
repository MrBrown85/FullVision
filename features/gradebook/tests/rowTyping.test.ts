import { expect, it } from 'vitest';
import type { CellShown } from '../../../data-api/grades.ts';
import { rowTyped } from '../model/rowTyping.ts';
import { madeAssessment, madeColumn, madeShown } from './made.ts';

const typed = (key: string, scoring: 'levels' | 'points' | 'complete' | 'dibels', cell: Partial<CellShown> = {}) =>
  rowTyped(key, madeAssessment('Lab', { scoring }), madeColumn('QP1'), madeShown(cell));

it('saves a level from 1 to 4, + and −, and clears with 0, Backspace or Delete (H9 H10 H13)', () => {
  expect(typed('3', 'levels')).toEqual({ level: 3 });
  expect(['5', '9', 'c', 'a'].map(key => typed(key, 'levels'))).toEqual([null, null, null, null]);
  expect(['+', '=', '-', '_'].map(key => typed(key, 'levels'))).toEqual([
    { sign: 1 },
    { sign: 1 },
    { sign: -1 },
    { sign: -1 },
  ]);
  expect(['0', 'Backspace', 'Delete'].map(key => typed(key, 'levels'))).toEqual(Array(3).fill({ clears: true }));
});

it('opens the box for points, where 0 is a score (H11 H13)', () => {
  expect(['7', '0'].map(key => typed(key, 'points'))).toEqual([{ opensWith: '7' }, { opensWith: '0' }]);
  expect(typed('Delete', 'points')).toEqual({ clears: true });
  expect(typed('+', 'points')).toBeNull();
});

it('marks Complete with C or 1, and Incomplete with I or X (H12)', () => {
  expect(['c', 'C', '1'].map(key => typed(key, 'complete'))).toEqual(Array(3).fill({ complete: true }));
  expect(['i', 'I', 'x', 'X'].map(key => typed(key, 'complete'))).toEqual(Array(4).fill({ complete: false }));
  expect([typed('0', 'complete'), typed('3', 'complete')]).toEqual([{ clears: true }, null]);
});

it('says what to do where nothing can be typed (H14 I4)', () => {
  const onRubric = (key: string) =>
    rowTyped(key, madeAssessment('Lab'), madeColumn('QP1', { takes: 'nothing' }), madeShown());
  expect(onRubric('3')).toEqual({ tip: 'Scored on the rubric. Open it in today’s FullVision.' });
  expect(onRubric('a')).toBeNull();
  expect(typed('3', 'dibels')).toEqual({ tip: 'Enter these scores in today’s FullVision.' });
  const missing = { kind: 'status', text: 'M' } as const;
  expect(typed('3', 'levels', missing)).toEqual({
    tip: 'Marked Missing. Take it off in Scores, in the cell menu, to score this work.',
  });
  expect(typed('a', 'levels', missing)).toBeNull();
});

it('takes no score from any key on Missing or Excused work, however it is scored (I4)', () => {
  const keys = ['0', '1', '2', '3', '4', '9', '+', '=', '-', '_', 'c', 'C', 'i', 'x', 'Backspace', 'Delete'];
  for (const [text, words] of [
    ['M', 'Marked Missing'],
    ['EXC', 'Excused'],
  ] as const)
    for (const scoring of ['levels', 'points', 'complete', 'dibels'] as const)
      for (const key of keys) {
        const tip = scoring === 'dibels' ? /^Enter these scores/ : new RegExp(`^${words}\\. Take it off`);
        const onIt = typed(key, scoring, { kind: 'status', text });
        if (typed(key, scoring)) expect(onIt, `${key} on ${scoring}`).toHaveProperty('tip', expect.stringMatching(tip));
        else expect(onIt, `${key} on ${scoring}`).toBeNull();
      }
});
