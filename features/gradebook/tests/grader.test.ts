import { afterEach, expect, it, vi } from 'vitest';
import { madeAssessment, madeColumn, madeShown } from './made.ts';

const waiting = { draft: false, toGrade: true, revising: false, asked: 'Nov 4', cameIn: null };

/** The rules as an app with no grader loads them: what one leaves out, the others here never see. */
async function withNoGrader() {
  vi.resetModules();
  const { leaveOutGrader } = await import('../model/grader.ts');
  leaveOutGrader();
  const [cell, typing, row] = await Promise.all([
    import('../model/cellWords.ts'),
    import('../model/typing.ts'),
    import('../model/rowTyping.ts'),
  ]);
  return { ...cell, ...typing, ...row };
}
afterEach(() => vi.resetModules());

it('sends no one to a grader the app does not have (E8)', async () => {
  const { cellTip, digitTyped, rowTyped } = await withNoGrader();
  const inScores = (more: Parameters<typeof madeAssessment>[1]) =>
    digitTyped('3', madeAssessment('a', more), madeShown());
  expect(cellTip(waiting)).toBe('Asked you a question Nov 4.');
  expect(inScores({ scoring: 'complete' })).toEqual({ tip: 'Mark this Complete or Incomplete in Competencies.' });
  expect(inScores({ scoring: 'dibels' })).toEqual({ tip: 'Enter these scores in today’s FullVision.' });
  const onRubric = { tip: 'Scored on the rubric. Open it in today’s FullVision.' };
  expect(inScores({ onRubric: true })).toEqual(onRubric);
  expect(rowTyped('3', madeAssessment('a'), madeColumn('QP1', { takes: 'nothing' }), madeShown())).toEqual(onRubric);
});
