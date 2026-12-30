/**
 * Download All My Data: the new app's file is the one the old computer app made of the same made-up classes, sheet by sheet
 * and cell by cell, with the colour behind each grade. The old file was recorded before the old app was deleted (Dec 29,
 * 2026). There is a class in each grading style, one of them archived, and one of everything a sheet is made of.
 */
import './setup.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { fileFrom, openFileClasses } from './helpers/kept-file-class.js';
import { keptAnswers } from './helpers/kept-quiz-checks.js';
import { makeFile } from '../data-api/allMyDataFile.ts';
import { noteChoice } from '../data-api/changes.ts';
import { confirmQuiz } from '../data-api/quizConfirm.ts';

const { classes, file: old } = keptAnswers('all-my-data');
const wasDemo = window.isDemoMode;
let file;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-02T21:00:00-08:00')); // already Dec 3 in London
  openFileClasses(classes);
  noteChoice();
  confirmQuiz('sci8', 'p5', []);
  file = await fileFrom(makeFile);
});
afterAll(() => {
  vi.useRealTimers();
  window.isDemoMode = wasDemo;
  localStorage.clear();
});

it('has the same name and the same sheets, and says how far it is', () => {
  expect(file.name).toBe(old.name);
  expect(file.sheets.map(({ name }) => name)).toEqual(old.sheets.map(({ name }) => name));
  const each = [1, 2, 3].map(number => `Loading class ${number} of 3…`);
  expect(file.said).toEqual(['Loading classes…', ...each, 'Building the file…', '']);
});

it.each(old.sheets.map(sheet => [sheet.name, sheet]))('%s holds the same rows', (name, sheet) => {
  expect(file.sheets.find(each => each.name === name)).toEqual(sheet);
});
