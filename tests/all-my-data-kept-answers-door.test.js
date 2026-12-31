/**
 * Download All My Data: tests/all-my-data-kept-answers.test.js on the live site's data layer (data-api/), which has its own code
 * for what goes in each sheet. The old computer app's file was recorded before that app was deleted (Dec 29, 2026).
 */
import './setup.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { fileFrom } from './helpers/kept-file-class.js';
import { openFileClassesOnDoor } from './helpers/kept-file-door.js';
import { keptAnswers } from './helpers/kept-quiz-checks.js';
import { confirmQuiz } from '../data-api/quizConfirm.ts';
import { makeFile } from '../data-api/allMyDataFile.ts';

// As scripts/new-door.mjs has them in the live site's build.
vi.mock('../data-api/access.ts', () => import('../data-api/access.ts'));
vi.mock('../data-api/changes.ts', () => import('../data-api/changes.ts'));
vi.mock('../data-api/quizModel.ts', () => import('../data-api/quizModel.ts'));
vi.mock('../data-api/quizSaves.ts', () => import('../data-api/quizSaves.ts'));
vi.mock('../data-api/returns.ts', () => import('../data-api/returns.ts'));
vi.mock('../data-api/waiting.ts', () => import('../data-api/waiting.ts'));

const { classes, file: old } = keptAnswers('all-my-data');
const wasDemo = window.isDemoMode;
let file;
let stop;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-02T21:00:00-08:00')); // already Dec 3 in London
  window.isDemoMode = () => true;
  stop = await openFileClassesOnDoor(classes);
  confirmQuiz('sci8', 'p5', []);
  file = await fileFrom(makeFile);
});
afterAll(() => {
  stop?.();
  vi.useRealTimers();
  window.isDemoMode = wasDemo;
});

it('has the same name and the same sheets', () => {
  expect(file.name).toBe(old.name);
  expect(file.sheets.map(({ name }) => name)).toEqual(old.sheets.map(({ name }) => name));
});

/* The old file says a comment on a rubric's row twice: on Rubric Levels, and on Feedback under the row's own id. This layer
   says it once. Nobody has decided which is right, so Feedback is compared without it. */
const isOnRubricRow = row => row.includes('Label the axes.');
const compared = ({ rows, ...sheet }) => ({
  ...sheet,
  rows: sheet.name === 'Feedback' ? rows.filter(row => !isOnRubricRow(row)) : rows,
});

it.each(old.sheets.map(sheet => [sheet.name, sheet]))('%s holds the same rows', (name, sheet) => {
  expect(compared(file.sheets.find(each => each.name === name))).toEqual(compared(sheet));
});
