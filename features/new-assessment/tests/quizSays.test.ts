import { expect, it } from 'vitest';
import { toClassId, toRubricId } from '../../../data-api/ids.ts';
import { firstDraft, NO_LINK } from '../model/draft.ts';
import { quizSays } from '../model/quizSays.ts';

const classId = toClassId('c1');
const draft = firstDraft(classId, { ...NO_LINK, quizScoring: 'points' });

it('tells the quiz how the work is scored: a rubric with none chosen is by competency, and one chosen takes no quiz', () => {
  const scoringOf = (more: object) => quizSays(classId, { ...draft, ...more }, []).scoring;
  expect(scoringOf({})).toBe('points');
  expect(scoringOf({ scoring: 'rubric', rubricId: null })).toBe('competencies');
  expect(scoringOf({ scoring: 'rubric', rubricId: toRubricId('r1') })).toBe('other');
});
