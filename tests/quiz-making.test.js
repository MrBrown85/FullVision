/**
 * Making a quiz through the door (data-api/quizMade.ts, quizMadeSave.ts, quizMaking.ts): a saved quiz opened and saved
 * again is the same quiz, whatever kinds of question it has, and one changed somewhere else is never written over.
 */
import './setup.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { noteChoice } from '../data-api/changes.ts';
import { newerQuiz, openQuiz, saveMadeQuiz, scoresMoved, studentsWhoAnswered } from '../data-api/quizMaking.ts';

const CID = 'sci8';
const wasDemo = window.isDemoMode;

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(FROZEN_AT));
  loadDemoClass({ quizzes: true });
  applyDemoStudentPage();
  noteChoice();
});
afterAll(() => {
  vi.useRealTimers();
  window.isDemoMode = wasDemo;
  localStorage.clear();
});

const quizzes = () => getAssessments(CID).filter(({ id }) => QuizData.get(CID, id)?.quiz);
/* When it was saved apart, and a key the server keeps with nothing in it. */
const saved = id => {
  const { quiz, questions, passages } = JSON.parse(JSON.stringify(QuizData.get(CID, id)));
  delete quiz.updated_at;
  return { quiz, questions, passages };
};

it('saves every kind of question as it was opened', async () => {
  const kinds = new Set();
  for (const { id } of quizzes()) {
    const before = saved(id);
    const { quiz, savedAt } = await openQuiz(CID, id);
    const at = saveMadeQuiz(CID, id, quiz, savedAt);
    expect(at).not.toBe(savedAt);
    expect(saved(id)).toEqual(before);
    for (const { kind } of quiz.questions) kinds.add(kind);
  }
  expect(kinds.size).toBe(8);
});

it('never writes over a quiz changed somewhere else', async () => {
  const [{ id }] = quizzes();
  const opened = await openQuiz(CID, id);
  const [first, ...rest] = opened.quiz.questions;
  saveMadeQuiz(CID, id, { ...opened.quiz, questions: [{ ...first, prompt: 'Theirs' }, ...rest] }, opened.savedAt);
  const newer = newerQuiz(CID, id, opened);
  expect([newer.isStale, newer.theirs.questions[0].prompt]).toEqual([true, 'Theirs']);
  saveMadeQuiz(CID, id, { ...opened.quiz, questions: [{ ...first, prompt: 'Mine' }, ...rest] }, opened.savedAt);
  expect(QuizData.get(CID, id).questions[0].prompt).toBe('Theirs');
  // Keep Mine: made from theirs now.
  saveMadeQuiz(CID, id, { ...opened.quiz, questions: [{ ...first, prompt: 'Mine' }, ...rest] }, newer.theirsAt);
  expect(QuizData.get(CID, id).questions[0].prompt).toBe('Mine');
});

it('counts the students whose total a new key moves', async () => {
  const id = 'sci8-quiz-plant-growth';
  const { quiz } = await openQuiz(CID, id);
  const [first, ...rest] = quiz.questions;
  const wrong = first.choices.find(choice => !first.right.includes(choice.id));
  const answered = studentsWhoAnswered(CID, id, first.id);
  expect(answered).toBeGreaterThan(5);
  expect(scoresMoved(CID, id, quiz.questions, quiz.questions)).toBe(0);
  const moved = scoresMoved(CID, id, quiz.questions, [{ ...first, right: [wrong.id] }, ...rest]);
  expect(moved).toBeGreaterThan(5);
});
