/**
 * Grades and saves: tests/quizzes-kept-answers.test.js on the live site's data layer (data-api/). The scores are read back from
 * the server, as another device would have them. The answers were recorded from the old computer app before it was deleted
 * (Dec 29, 2026).
 */
import './setup.js';
import { afterAll, beforeAll, vi } from 'vitest';
import { holdByHand } from './helpers/kept-quiz-by-hand.js';
import { holdToOldAnswers } from './helpers/kept-quiz-checks.js';
import { acceptedOnServer, gradesOnDoor, marksOnServer, openDoor, sendTry } from './helpers/kept-quiz-door.js';
import { setLevel, setPoints } from '../data-api/marks.ts';

// As scripts/new-door.mjs has them in the live site's build.
vi.mock('../data-api/access.ts', () => import('../data-api/access.ts'));
vi.mock('../data-api/changes.ts', () => import('../data-api/changes.ts'));
vi.mock('../data-api/quizModel.ts', () => import('../data-api/quizModel.ts'));
vi.mock('../data-api/quizSaves.ts', () => import('../data-api/quizSaves.ts'));
vi.mock('../data-api/returns.ts', () => import('../data-api/returns.ts'));
vi.mock('../data-api/waiting.ts', () => import('../data-api/waiting.ts'));

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-18T12:00:00-07:00'));
});
afterAll(() => vi.useRealTimers());

const app = {
  open: openDoor,
  marksOn: marksOnServer,
  gradesOf: gradesOnDoor,
  sendTry,
  acceptedOn: acceptedOnServer,
  setLevel,
  setPoints,
};

holdToOldAnswers('quizzes', app);
holdToOldAnswers('quizzes-made-up', app);
holdToOldAnswers('quizzes-golden-class', app);
holdByHand(app);
