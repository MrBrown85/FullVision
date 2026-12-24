import { beforeEach, expect, it, vi } from 'vitest';
import { toClassId, toCompetencyId, toStudentId } from '../../../data-api/ids.ts';
import { setByHand, setLevelByHand } from '../../../data-api/setLevel.ts';
import { clearLevel, saveLevel } from '../model/setLevel.ts';

vi.mock(import('../../../data-api/setLevel.ts'), async load => ({
  ...(await load()),
  setByHand: vi.fn(),
  setLevelByHand: vi.fn(),
}));

const WHERE = [toClassId('eng'), toStudentId('ana'), toCompetencyId('c')] as const;
const SET = { level: 4, reason: 'Seen in class' } as const;
beforeEach(() => {
  vi.mocked(setLevelByHand).mockReset().mockReturnValue(true);
});

it('saves a level only with a reason (P4 P5)', () => {
  expect(saveLevel(...WHERE, { level: null, reason: 'why' })).toBe('level');
  expect(saveLevel(...WHERE, { level: 3, reason: '  ' })).toBe('reason');
  expect(setLevelByHand).not.toHaveBeenCalled();
  expect(saveLevel(...WHERE, SET)).toBeNull();
  expect(setLevelByHand).toHaveBeenCalledWith(...WHERE, SET);
});

it('takes a level off at once, and Undo puts back the level and its reason, but not over a newer one (P11)', () => {
  vi.mocked(setByHand)
    .mockReturnValueOnce(SET)
    .mockReturnValueOnce(null)
    .mockReturnValueOnce({ level: 2, reason: 'x' });
  const undo = clearLevel(...WHERE);
  expect(setLevelByHand).toHaveBeenLastCalledWith(...WHERE, null);
  undo?.();
  expect(setLevelByHand).toHaveBeenLastCalledWith(...WHERE, SET);
  undo?.();
  expect(setLevelByHand).toHaveBeenCalledTimes(2);
});
