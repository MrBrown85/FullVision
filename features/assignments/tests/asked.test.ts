import { expect, it } from 'vitest';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';
import { isCardOpen, NOTHING_ASKED, pickStudent, pressCard } from '../model/asked.ts';

const [essay, lab] = [toAssessmentId('Essay'), toAssessmentId('Lab')];

it('opens every card for a student picked with none open, and only those open for one picked with some (G2 G3)', () => {
  const one = pickStudent(NOTHING_ASKED, toStudentId('a'));
  expect([essay, lab].map(id => isCardOpen(one, id))).toEqual([true, true]);
  expect(isCardOpen(pressCard(one, lab), lab)).toBe(false);
  expect(isCardOpen(pickStudent(one, null), essay)).toBe(false);
  const some = pickStudent(pressCard(NOTHING_ASKED, lab), toStudentId('a'));
  expect([essay, lab].map(id => isCardOpen(some, id))).toEqual([false, true]);
});
