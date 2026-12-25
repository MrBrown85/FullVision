import { expect, it } from 'vitest';
import type { NewScoring } from '../../../data-api/assessmentFields.ts';
import { ALONE } from '../../../data-api/assessmentFields.ts';
import { toAssessmentId, toClassId, toRubricId } from '../../../data-api/ids.ts';
import { draftOf, NO_LINK } from '../model/draft.ts';
import type { AssessmentForm } from '../model/form.ts';
import { gradeChanged, gradeQuestion, rubricQuestion, scoringQuestion, toRubricQuestion } from '../model/questions.ts';

function form(scoring: NewScoring, scored: number): AssessmentForm {
  const draft = draftOf({
    id: toAssessmentId('lab'),
    title: 'Lab 1',
    description: '',
    categoryId: null,
    moduleId: null,
    assigned: '',
    due: '',
    scoring,
    outOf: null,
    rubricId: scoring === 'rubric' ? toRubricId('r') : null,
    competencyIds: [],
    kind: '',
    core: [],
    factor: 1,
    showsFactored: false,
    together: ALONE,
  });
  const editing = { id: draft.id, isDraft: false, scored };
  const held = { offers: [], gone: [], isAnother: false, isRubricLost: false };
  return { classId: toClassId('sci8'), editing, link: NO_LINK, first: draft, draft, ...held };
}

it('says what moves grades, and nothing when none does (J1 to J6)', () => {
  const factor = { what: 'factor', times: '2×', was: '25%', now: '40%' } as const;
  expect(gradeQuestion('Lab 1', [factor])).toEqual({
    title: 'Change the Factor?',
    message:
      '“Lab 1” will count 2× as much as work at Factor 1×. Its share of its category goes from 25% to 40%. This changes students’ grades. You can undo it.',
    yes: 'Save Changes',
  });
  const date = { what: 'date', term: 'Term 1', isOut: true } as const;
  expect(gradeQuestion('Lab 1', [date])?.message).toMatch(/^“Lab 1” moves out of Term 1’s grades\. This changes/);
  expect(gradeQuestion('Lab 1', [{ what: 'scoring' }])?.title).toBe('Change How This Counts?');
  expect(gradeQuestion('Lab 1', [])).toBeNull();
  expect(gradeChanged('Lab 1', [factor])).toBe('Changed the Factor of “Lab 1”.');
  expect(gradeChanged('Lab 1', [factor, date])).toBe('Changed how “Lab 1” counts.');
});

it('asks before scored work is scored another way, and not when each level would stay (K44)', () => {
  expect(scoringQuestion(form('points', 3), 'complete')?.message).toMatch(/^Lab 1 has scores for 3 students\./);
  expect(scoringQuestion(form('rubric', 1), 'competencies')?.message).toMatch(/for 1 student\./);
  expect(scoringQuestion(form('competencies', 3), 'rubric')).toBeNull();
  expect(scoringQuestion(form('points', 0), 'complete')).toBeNull();
});

it('asks before a different rubric goes on scored work, or competencies become one (K45 T28 U8)', () => {
  expect(rubricQuestion(form('rubric', 3))).toEqual({
    title: 'Change the Rubric?',
    message: 'Lab 1 has scores for 3 students on its current rubric’s criteria. A different rubric starts unscored.',
    yes: 'Change the Rubric',
  });
  expect(toRubricQuestion(form('competencies', 3))?.title).toBe('Change the Scoring?');
  expect([rubricQuestion(form('rubric', 0)), toRubricQuestion(form('competencies', 0))]).toEqual([null, null]);
});
