import { expect, it } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import { newQuestion, newQuiz } from '../../../data-api/quizMade.ts';
import type { Making } from '../model/making.ts';
import {
  added,
  copied,
  makingOf,
  moved,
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
