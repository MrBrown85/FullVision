import { expect, it } from 'vitest';
import { newQuestion, newQuiz } from '../../../data-api/quizMade.ts';
import { madeHead } from '../model/makingWords.ts';

it('heads the quiz with its questions, points and who has sent it (B1)', () => {
  const quiz = newQuiz(newQuestion('choice', null));
  expect([madeHead(quiz, 0), madeHead(quiz, 12)]).toEqual(['1 Question, 1 Point', '1 Question, 1 Point · 12 Answered']);
});
