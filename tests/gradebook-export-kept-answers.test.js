/**
 * The Gradebook's Export, byte for byte: every folder, competency, Overall, Final %, letter, score and Class Average, in
 * all three grading styles. And that the page and the printed sheet give the same Overall and Class Averages, with
 * Missing, Excused and a column where everyone is Missing among them.
 *
 * The answers were recorded from the old computer app (teacher/) before it was deleted, on Dec 29, 2026, on the made-up
 * classes in tests/fixtures/old-answers/graded-classes.json. Never record them again from the new app.
 */
import './setup.js';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { answersOf, gradebookSays, newPages } from './helpers/kept-answers.js';
import { onThatDay, openToday } from './helpers/kept-class.js';

let pages;
beforeAll(async () => (pages = await newPages()));
beforeEach(onThatDay);
afterAll(() => vi.useRealTimers());

it.each(answersOf('gradebook-export'))('gives the old app’s file, and its averages: %s', (name, made, answers) => {
  const classId = openToday(`gradebook ${name}`, made);
  pages.showYear(classId);
  const said = gradebookSays(pages, classId, Object.keys(answers.shown), Object.keys(answers.overall));
  answers.rows.forEach((row, at) => expect(said.rows[at]).toBe(row));
  expect(said).toEqual(answers);
});
