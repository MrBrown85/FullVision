/** Points typed for one quiz answer (data-api/quizTyped.ts), and saved on it (data-api/quizGrading.ts), on Demo Mode. */
import './setup.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { noteChoice } from '../data-api/changes.ts';
import { giveAnswerPoints, quizPointsStepped, quizPointsTyped } from '../data-api/quizGrading.ts';
import { readQuizQuestions, setForEveryone } from '../data-api/quizQuestions.ts';
import { readQuiz } from '../data-api/quizzes.ts';

const CID = 'sci8';
const PLANT = 'sci8-quiz-plant-growth';
const { isDemoMode } = window;

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(FROZEN_AT));
  loadDemoClass({ quizzes: true });
  applyDemoStudentPage();
  noteChoice();
});
afterAll(() => {
  vi.useRealTimers();
  window.isDemoMode = isDemoMode;
  localStorage.clear();
});

it('keeps typed points to the half, between none and what the question is worth', async () => {
  expect(['1,3', '9', '-2', ''].map(typed => quizPointsTyped(typed, 2).points)).toEqual([1.5, 2, 0, null]);
  expect(quizPointsTyped('two', 2).isNumber).toBe(false);
  expect([quizPointsStepped('', 2, 1), quizPointsStepped('', 2, -1), quizPointsStepped('2', 2, 1)]).toEqual([
    0.5, 0, 2,
  ]);
  for (const { id } of readQuizQuestions(CID, PLANT))
    await setForEveryone({ classId: CID, assessmentId: PLANT, questionId: id }, 'nothing');
  const student = readQuiz(CID, PLANT).students.find(({ toAssess }) => toAssess);
  const toRead = ({ tries, firstTry }) => tries.find(({ number }) => number === firstTry).answers;
  const answer = toRead(student).find(({ id }) => id === student.toAssess.id);
  const at = { classId: CID, assessmentId: PLANT, attemptId: answer.work.attemptId, questionId: answer.id };
  await giveAnswerPoints(at, 1);
  const now = readQuiz(CID, PLANT).students.find(({ id }) => id === student.id);
  const all = now.tries.flatMap(({ answers }) => answers);
  expect(all.find(({ id, work }) => id === answer.id && work.attemptId === at.attemptId).work.given).toBe(1);
});
