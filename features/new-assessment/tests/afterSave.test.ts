import { expect, it, vi } from 'vitest';
import { storedPiece } from '../../../data-api/assessmentFields.ts';
import { addCopy, linkCopies } from '../../../data-api/classCopies.ts';
import { toAssessmentId, toClassId } from '../../../data-api/ids.ts';
import { makeLinkedChanges, readLinkedChanges } from '../../../data-api/linkedCopies.ts';
import type { Asks, SavedWork } from '../model/afterSave.ts';
import { afterSave } from '../model/afterSave.ts';
import { needsCheck, plansFor } from '../model/classes.ts';

vi.mock('../../../data-api/linkedCopies.ts', () => ({ readLinkedChanges: vi.fn(), makeLinkedChanges: vi.fn() }));
vi.mock('../../../data-api/classCopies.ts', () => ({
  addCopy: vi.fn(),
  linkCopies: vi.fn(),
  rememberTargets: vi.fn(),
}));
vi.mock('../../../data-api/rubricElsewhere.ts', () => ({ lookInClass: vi.fn() }));
vi.mock('../../../data-api/assessmentFields.ts', async actual => ({
  ...(await actual<object>()),
  storedPiece: vi.fn(() => ({})),
}));
vi.mock('../model/classes.ts', async actual => ({
  ...(await actual<object>()),
  plansFor: vi.fn(),
  needsCheck: vi.fn(() => true),
}));

const [here, b] = [toClassId('a'), toClassId('b')];
const pieces = { before: {}, after: {} };
const saved = { stop: null, id: toAssessmentId('lab'), words: '', undo: null, pieces, lost: Promise.resolve('') };
const work: SavedWork = { classId: here, saved, targets: [{ classId: b, assigned: '', due: '' }] };
const copy = { classId: b, id: toAssessmentId('lab-b'), className: 'Block B' };
const asks: Asks = { update: async () => [], check: async () => null, say: vi.fn(), fail: vi.fn() };

it('changes nothing in another class on a No', async () => {
  vi.mocked(readLinkedChanges).mockResolvedValue([{ copy, says: ['Title → Lab 2'], keeps: [], moves: [] }]);
  vi.mocked(plansFor).mockReturnValue({ plans: [], refused: '' });
  vi.mocked(needsCheck).mockReturnValue(true);
  await afterSave(work, asks);
  expect(storedPiece).toHaveBeenCalled();
  expect([makeLinkedChanges, addCopy].map(write => vi.mocked(write).mock.calls)).toEqual([[], []]);
  expect(linkCopies).not.toHaveBeenCalled();
});
