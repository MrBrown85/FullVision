import { beforeEach, expect, it, vi } from 'vitest';
import { noteChoice } from '../../../data-api/changes.ts';
import type { Goal } from '../../../data-api/goals.ts';
import { readGoals, setGoal, setReflection } from '../../../data-api/goals.ts';
import { toClassId, toCompetencyId, toStudentId } from '../../../data-api/ids.ts';
import { saveGoal, saveReflection } from '../model/goals.ts';

vi.mock(import('../../../data-api/goals.ts'), () => ({ readGoals: vi.fn(), setGoal: vi.fn(), setReflection: vi.fn() }));

const id = toCompetencyId('c');
const WHERE = [toClassId('eng'), toStudentId('ana'), id] as const;
const WAS = { text: 'Ask more', at: '2026-10-04T18:00:00Z' };
const has = (goal: Goal | null) => {
  vi.mocked(readGoals).mockReturnValue([{ id, goal, words: '', confidence: 0, reflectedAt: '' }]);
  noteChoice();
};
beforeEach(() => {
  vi.mocked(setGoal).mockReset().mockReturnValue(true);
  vi.mocked(setReflection).mockReset().mockReturnValue(true);
});

it('takes a goal off when it is blank, and Undo puts back its words and their date (W7)', () => {
  has(WAS);
  const { undo } = saveGoal(...WHERE, '  ');
  expect(setGoal).toHaveBeenLastCalledWith(...WHERE, null);
  has(null);
  undo?.();
  expect(setGoal).toHaveBeenLastCalledWith(...WHERE, WAS);
});

it('saves nothing when nothing was changed, so a goal keeps its date and a blank reflection leaves no record', () => {
  has(WAS);
  saveGoal(...WHERE, 'Ask more ');
  saveReflection(...WHERE, { words: ' ', confidence: 0 });
  expect([setGoal, setReflection].map(save => vi.mocked(save).mock.calls.length)).toEqual([0, 0]);
  saveReflection(...WHERE, { words: '', confidence: 2 });
  expect(setReflection).toHaveBeenCalledOnce();
});
