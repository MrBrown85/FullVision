/**
 * Grades and saves: every quiz grade the new app shows and writes is the one the old computer app did. Its answers, on
 * made-up classes in every grading style, were recorded from the old app's quiz card and Results Screen before it was
 * deleted (Dec 29, 2026): each student's total, levels, score and tries, which answers are one row and for how many points,
 * what Confirm and Update write, the grades after, and Undo. tests/quizzes-kept-answers-door.test.js holds the live
 * site's data layer to the same.
 */
import './setup.js';
import { afterAll, beforeAll, vi } from 'vitest';
import { acceptedToday, gradesToday, marksToday, openToday, sendTryToday } from './helpers/kept-quiz-class.js';
import { holdByHand } from './helpers/kept-quiz-by-hand.js';
import { holdToOldAnswers } from './helpers/kept-quiz-checks.js';
import { noteChoice } from '../data-api/changes.ts';
import { setLevel, setPoints } from '../data-api/marks.ts';

const wasDemo = window.isDemoMode;
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-18T12:00:00-07:00'));
});
afterAll(() => {
  vi.useRealTimers();
  window.isDemoMode = wasDemo;
  localStorage.clear();
});

const app = {
  open(told) {
    openToday(told);
    noteChoice();
  },
  marksOn: marksToday,
  gradesOf: gradesToday,
  sendTry(sent) {
    sendTryToday(sent);
    noteChoice();
  },
  acceptedOn: acceptedToday,
  setLevel,
  setPoints,
};

holdToOldAnswers('quizzes', app);
holdToOldAnswers('quizzes-made-up', app);
holdToOldAnswers('quizzes-golden-class', app);
holdByHand(app);
