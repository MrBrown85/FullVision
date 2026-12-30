/**
 * One student's grades: the card on their name in the Gradebook (the grade, how it moved in a month, each category's share
 * and mark, what each missing piece adds and the grade with all of it in), the grade at the top of their page, and on the
 * Grades tab each rubric row's average, where a Factor of 4 counts four times. In all three grading styles.
 *
 * The answers were recorded from the old computer app (teacher/) before it was deleted, on Dec 29, 2026, on the made-up
 * classes in tests/fixtures/old-answers/graded-classes.json. Never record them again from the new app.
 */
import './setup.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { answersOf, cardSays, headerSays, newPages, rubricsSay } from './helpers/kept-answers.js';
import { onThatDay, openToday } from './helpers/kept-class.js';

let pages;
beforeAll(async () => (pages = await newPages()));
beforeEach(onThatDay);
afterAll(() => vi.useRealTimers());

const KEPT = answersOf('student-page-grades');
/** Points left by work since deleted are only asked about at the top of the page, which must not call 17 a level. */
const WHOLE = KEPT.filter(([, made]) => !made.isTodaysOnly);

/** What the new app says of each student, beside what the old one did. */
function eachStudent(name, made, answers, says, of) {
  const classId = openToday(`student ${name}`, made);
  pages.showYear(classId);
  for (const [student, kept] of Object.entries(answers))
    expect(says(pages, classId, student), student).toEqual(kept[of]);
}

describe('as the old app had it', () => {
  it.each(WHOLE)('the card on a student’s name: %s', (name, made, answers) =>
    eachStudent(name, made, answers, cardSays, 'card'),
  );
  it.each(KEPT)('the grade at the top of a student’s page: %s', (name, made, answers) =>
    eachStudent(name, made, answers, headerSays, 'header'),
  );
  it.each(WHOLE.filter(([, made]) => made.rubrics))('a rubric row’s average, with Factor: %s', (name, made, answers) =>
    eachStudent(name, made, answers, rubricsSay, 'rubrics'),
  );
});
