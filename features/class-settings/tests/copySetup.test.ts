import { expect, it } from 'vitest';
import { toCategoryId, toClassId } from '../../../data-api/ids.ts';
import type { CopyPlan } from '../model/copySetup.ts';
import { chooseMove, isAnswered } from '../model/copySetup.ts';

it('waits until work in no category has an answer (W19)', () => {
  const plan: CopyPlan = {
    classId: toClassId('c1'),
    name: 'Science 9',
    from: toClassId('c2'),
    changes: [],
    same: '',
    note: '',
    categories: [],
    removed: [],
    work: [
      { from: toCategoryId('labs'), says: 'Move the 4 assessments in Labs to', to: toCategoryId('tests') },
      { from: null, says: 'Put the 2 assessments with no category in', to: '' },
    ],
    scales: null,
  };
  expect(isAnswered([plan])).toBe(false);
  expect(isAnswered([chooseMove(plan, null, 'none')])).toBe(true);
});
