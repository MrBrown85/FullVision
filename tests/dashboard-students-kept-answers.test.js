/**
 * The grades in the Dashboard's Students part: each student's overall grade, their level and its word on each competency
 * and folder, the arrow for how their marks are moving, what is Missing and not assessed, the Grid's cells and class
 * averages, and every order that goes by a grade. In all three grading styles.
 *
 * The answers were recorded from the old computer app (teacher/) before it was deleted, on Dec 29, 2026, on the made-up
 * classes in tests/fixtures/old-answers/graded-classes.json. Never record them again from the new app.
 */
import './setup.js';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { answersOf, dashboardSays, newPages } from './helpers/kept-answers.js';
import { onThatDay, openToday } from './helpers/kept-class.js';

let pages;
beforeAll(async () => (pages = await newPages()));
beforeEach(onThatDay);
afterAll(() => vi.useRealTimers());

it.each(answersOf('dashboard-students'))('gives the old app’s grades and levels: %s', (name, made, answers) => {
  const classId = openToday(`dashboard ${name}`, made);
  pages.showYear(classId);
  const said = dashboardSays(pages, classId, answers.orders);
  for (const [student, card] of Object.entries(answers.cards)) expect(said.cards[student], student).toEqual(card);
  expect(said).toEqual(answers);
});
