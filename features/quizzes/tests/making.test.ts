import { expect, it } from 'vitest';
import { toAssessmentId, toClassId, toCompetencyId, toQuestionId } from '../../../data-api/ids.ts';
import { newQuestion, newQuiz } from '../../../data-api/quizMade.ts';
import type { Making } from '../model/making.ts';
import {
  added,
  canMove,
  changeQuestion,
  closed,
  copied,
  isFull,
  makingOf,
  moved,
  opened,
  passageAdded,
  passageMoved,
  passageRemoved,
  removed,
  undone,
} from '../model/making.ts';
import type { MadeOn } from '../model/problems.ts';

const on: MadeOn = {
  classId: toClassId('c1'),
  scoring: 'points',
  competencyIds: [],
  isAlone: true,
  due: '',
  answered: [],
};
const kinds = ({ quiz }: Making) => quiz.questions.map(({ kind }) => kind).join(' ');
const keyAt = ({ quiz }: Making, at: number) => quiz.questions[at]?.key ?? '';

it('copies, moves and removes a question, each with an Undo that puts all back (C9 C10)', () => {
  const start = added(makingOf(newQuiz(newQuestion('choice', null))), 'text', on);
  for (const next of [
    copied(start, keyAt(start, 0)),
    moved(start, keyAt(start, 1), -1),
    removed(start, keyAt(start, 0)),
  ]) {
    expect(next.quiz).not.toEqual(start.quiz);
    expect(undone(next).quiz).toEqual(start.quiz);
  }
  expect(moved(start, keyAt(start, 1), -1).undo?.words).toBe('Question 2 moved up to 1.');
  expect(moved(start, keyAt(start, 1), 1)).toBe(start);
});

it('keeps a passage’s questions together, and leaves them when it goes (H5 H6)', () => {
  const one = passageAdded(makingOf(newQuiz(newQuestion('choice', null))));
  const id = one.quiz.passages[0]?.id ?? '';
  const under = added(added(one, 'text', on, id), 'number', on, id);
  const all = added(under, 'order', on);
  expect(kinds(all)).toBe('choice text number order');
  expect(kinds(moved(all, keyAt(all, 0), 1))).toBe('text number choice order');
  expect(moved(all, keyAt(all, 2), 1)).toBe(all);
  expect(kinds(passageMoved(all, id, 1))).toBe('choice order text number');
  const gone = passageRemoved(all, id);
  expect([gone.quiz.passages.length, kinds(gone)]).toEqual([0, 'choice text number order']);
  expect(gone.quiz.questions.every(({ passageId }) => passageId === null)).toBe(true);
});

it('starts a question on the competency with the fewest, and takes no 101st (C4 C12)', () => {
  const [first, second] = [toCompetencyId('t1'), toCompetencyId('t2')];
  const both = { ...on, competencyIds: [first, second] };
  const start = makingOf(newQuiz(newQuestion('choice', first)));
  const all = added(added(start, 'text', both), 'text', both);
  expect(all.quiz.questions.map(({ competencyId }) => competencyId)).toEqual([first, second, first]);
  let full = start;
  while (!isFull(full.quiz)) full = added(full, 'text', both);
  expect(full.quiz.questions).toHaveLength(100);
  expect([added(full, 'text', both), copied(full, keyAt(full, 0))]).toEqual([full, full]);
  expect([canMove(full, keyAt(full, 0), -1), canMove(full, keyAt(full, 0), 1)]).toEqual([false, true]);
});

it('says an answered question’s points changed, and Undo puts them back (K5)', () => {
  const question = { ...newQuestion('choice', null), id: toQuestionId('q1') };
  const answered = { ...on, answered: [question] };
  const start = opened(makingOf(newQuiz(question)), question.key);
  const done = closed(changeQuestion(start, { ...question, points: '3' }), answered, toAssessmentId('a1'));
  expect(done.undo?.words).toMatch(/^Question 1 points changed\./);
  expect(undone(done).quiz.questions[0]?.points).toBe('1');
  expect(closed(changeQuestion(start, { ...question, points: '3' }), on, toAssessmentId('a1')).undo).toBeNull();
});
