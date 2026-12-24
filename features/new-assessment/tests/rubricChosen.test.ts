import { expect, it, vi } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import { firstDraft, NO_LINK } from '../model/draft.ts';
import {
  chosenRubric,
  editQuestion,
  isBlankSaved,
  newBlank,
  rubricNamed,
  withBlankKept,
} from '../model/rubricChosen.ts';

vi.mock('../../../data-api/newAssessment.ts', async actual => ({
  ...(await actual<object>()),
  readFormStart: () => ({ scoring: 'rubric', lastRubricId: null, studentsSee: false, ownKinds: [] }),
}));

const CLASS = toClassId('sci8');
const draft = firstDraft(CLASS, NO_LINK);
const blank = newBlank();
const written = { start: blank.start, now: { ...blank.now, style: 'advanced' as const } };

it('keeps a blank rubric only once something is in it, folded away or not (T7)', () => {
  expect(isBlankSaved({ ...draft, blank })).toBe(false);
  expect(isBlankSaved({ ...draft, blank: written })).toBe(true);
  expect(isBlankSaved({ ...draft, blank: written, scoring: 'points' })).toBe(false);
});

it('names it for the assessment when it has no name (T8)', () => {
  const kept = withBlankKept({ ...draft, title: 'Density Lab', blank: written });
  expect(chosenRubric(CLASS, kept)?.name).toBe('Density Lab Rubric');
  expect(['Lab Rubric', ' '].map(title => rubricNamed(title, 'New Rubric'))).toEqual(['Lab Rubric', 'New Rubric']);
});

it('says how much other work a change would reach (T22, T23)', () => {
  expect(editQuestion(blank.now, 2, 0, 'Lab').message).toMatch(/on 2 other assessments\. .* on all 3\.$/);
  expect(editQuestion(blank.now, 1, 4, 'Lab').message).toMatch(/on both\. This one has scores for 4 students\./);
});
