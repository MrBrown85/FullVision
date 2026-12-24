import { expect, it } from 'vitest';
import { toClassId, toQuestionId } from '../../../data-api/ids.ts';
import type { MadeQuestion } from '../../../data-api/quizMade.ts';
import { newChoice, newQuestion, newQuiz } from '../../../data-api/quizMade.ts';
import type { MadeOn } from '../model/problems.ts';
import { problemsOf, quizProblem } from '../model/problems.ts';

const on: MadeOn = {
  classId: toClassId('c1'),
  scoring: 'points',
  competencyIds: [],
  isAlone: true,
  due: '',
  answered: [],
};
const fields = (question: MadeQuestion, where = on) => problemsOf(question, where).map(({ field }) => field);

it('stops a question with no words, no right answer or points that aren’t whole (B14 C7 D5 D8)', () => {
  expect(fields(newQuestion('choice', null))).toEqual(['prompt', 'choices', 'answer']);
  const number = { ...newQuestion('number', null), prompt: 'How many?', points: '1.5' };
  expect(fields({ ...number, number: { ...number.number, answer: '1,5' } })).toEqual(['answer', 'points']);
});

it('stops an answered question gaining or losing a choice to put in order (K2)', () => {
  const start = { ...newQuestion('order', null), id: toQuestionId('q1'), prompt: 'Order these' };
  const saved = { ...start, choices: [newChoice('One'), newChoice('Two')] };
  const answered = { ...on, answered: [saved] };
  expect(fields({ ...saved, choices: [...saved.choices].reverse() }, answered)).toEqual([]);
  expect(fields({ ...saved, choices: [...saved.choices, newChoice('Three')] }, answered)).toEqual(['items']);
});

it('stops a quiz for groups, on a rubric, or worth nothing on Points (A11 A12 B8 B9)', () => {
  const quiz = newQuiz(newQuestion('choice', null));
  expect(quizProblem(quiz, on)).toBe('');
  expect(quizProblem(quiz, { ...on, isAlone: false })).toMatch(/working on their own/);
  expect(quizProblem(quiz, { ...on, scoring: 'other' })).toMatch(/scored by Competencies/);
  expect(quizProblem({ ...quiz, questions: [] }, on)).toMatch(/^Add a question/);
  const free = { ...quiz, questions: quiz.questions.map(question => ({ ...question, points: '0' })) };
  expect(quizProblem(free, on)).toMatch(/some points/);
});
