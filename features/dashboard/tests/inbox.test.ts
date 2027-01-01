import { expect, it } from 'vitest';
import { toAssessmentId, toClassId, toStudentId } from '../../../data-api/ids.ts';
import type { WorkStack } from '../../../data-api/inbox.ts';
import { cardsShown, reviewAt, stackShown } from '../model/inbox.ts';

const stack: WorkStack = {
  assessmentId: toAssessmentId('lab'),
  title: 'Light Lab',
  toGrade: 9,
  studentIds: [],
  isLate: true,
  newest: 200,
  since: 100,
  top: { kind: 'paper', studentId: toStudentId('ana'), pageId: null },
  minutes: 0,
  quiz: null,
};
const shown = (more: Partial<WorkStack> = {}, seen = 150) => stackShown({ ...stack, ...more }, seen, () => 'Ana Ruiz');

it('says what a stack holds, with new work only since the last look (F2 F4 F5 F11 K2)', () => {
  expect(shown()).toMatchObject({ count: 9, behind: 4, isNew: true, name: 'Ana Ruiz' });
  expect(shown().spoken).toBe('Light Lab, 9 to grade, new work, late. Open this stack.');
  expect([shown({}, 0).isNew, shown({}, 300).isNew]).toEqual([false, false]);
  expect(shown({ quiz: { toAssess: 3 }, isLate: false }, 0)).toMatchObject({
    under: '3 to Assess',
    spoken: 'Light Lab, 9 to grade, 3 to assess. Open the results.',
  });
  expect(shown({ quiz: { toAssess: 0 } }).under).toBe('Ready to Confirm');
  expect(shown({ minutes: 3 }).under).toBe('About 3 Min');
});

it('shows one row of piles to return, and never one cut (D5)', () => {
  const pile = { ...stack, toReturn: 2, isQuiz: false, returnWords: '', spoken: '' };
  const view = { groups: [], stacks: [shown(), shown()], piles: Array.from({ length: 9 }, () => pile) };
  expect(cardsShown(view, { places: 12, columns: 4 })).toBe(4);
  expect(cardsShown({ ...view, piles: [] }, { places: 12, columns: 4 })).toBe(12);
});

it('looks over a pile to return, only those whose grades wait, then goes round the other piles but for a quiz', () => {
  const [lab, poem] = [toAssessmentId('lab'), toAssessmentId('poem')];
  const [quiz, essay] = [toAssessmentId('quiz'), toAssessmentId('essay')];
  const [ana, ben] = [toStudentId('ana'), toStudentId('ben')];
  const pile = (assessmentId: typeof lab, ...studentIds: (typeof ana)[]) => ({
    assessmentId,
    title: '',
    toReturn: studentIds.length,
    studentIds,
    isQuiz: assessmentId === quiz,
  });
  const piles = [pile(lab, ana), pile(poem, ben, ana), pile(quiz, ana), pile(essay, ben)];
  const door = { readInbox: () => ({ stacks: [], piles, taking: [] }) };
  const ask = reviewAt(toClassId('eng'), poem, door);
  expect(ask).toMatchObject({ assessmentId: poem, studentId: ben, studentIds: [ben, ana], isReview: true });
  expect(ask?.run?.map(({ assessmentId }) => assessmentId)).toEqual([poem, essay, lab]);
  expect(reviewAt(toClassId('eng'), quiz, door)).toBeNull();
});
