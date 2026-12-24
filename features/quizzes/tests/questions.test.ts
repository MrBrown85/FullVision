import { expect, it } from 'vitest';
import { toQuestionId } from '../../../data-api/ids.ts';
import type { QuizQuestion } from '../../../data-api/quizQuestions.ts';
import { dropAsk } from '../model/asks.ts';
import { fixedPoints, questionFigure, rightWords, rowPointsWords } from '../model/questions.ts';

const question: QuizQuestion = {
  id: toQuestionId('q1'),
  number: 3,
  prompt: 'Ask',
  worth: 2,
  isByLevel: false,
  descriptors: [],
  picture: null,
  passage: null,
  forEveryone: 'nothing',
  waiting: 0,
  assessed: 10,
  right: 7,
  answered: 12,
  rows: [],
  once: [],
  mostPicked: null,
  ifDropped: { outOf: 12, tooFew: { competency: 'Data Patterns', left: 0 } },
};

it('says how a question stands, and what dropping it leaves (R1 R3 R23 S4 S5)', () => {
  expect(questionFigure({ ...question, waiting: 2 })).toEqual({ words: '2 to Assess', isChip: true });
  expect(questionFigure({ ...question, forEveryone: 'fullPoints' }).words).toBe('Full Points');
  expect([questionFigure(question).words, rightWords(question)]).toEqual(['7 / 10', '7 of 10 right']);
  expect(fixedPoints({ ...question, forEveryone: 'fullPoints' })).toBe('2 / 2');
  expect(dropAsk(question).message).toMatch(/out of 12\. Data Patterns would have 0 questions left/);
  const did = { questionId: question.id, points: 1.5, worth: 2, count: 4, words: 'Roots' };
  expect(rowPointsWords(did)).toBe('1.5 of 2 for all 4 who gave “Roots”.');
});
