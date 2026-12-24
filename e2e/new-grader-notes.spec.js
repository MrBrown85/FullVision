// What a student said about the feedback, the teacher's answer, and the Note for the Report, in the new Grader. Demo
// Mode's made-up class.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { foot, grader, nameShown, openGradebook, openGrader, step } from './new-grader.js';

const LAB = 'Cell Microscope Lab';

/** Turns the students' page and Reflect on Feedback on. */
function withReflect() {
  const config = JSON.parse(localStorage.getItem('gb-courseconfig-sci8'));
  const on = { student_page_enabled: true, reflect_on_feedback: true };
  localStorage.setItem('gb-courseconfig-sci8', JSON.stringify({ ...config, ...on }));
}

/** What is kept on the lab for the student whose question waits in the sample class. */
const kept = page =>
  page.evaluate(() => {
    const cid = 'sci8';
    const { id: aid } = window.getAssessments(cid).find(each => each.title === 'Cell Microscope Lab');
    const { id: sid } = window.getStudents(cid).find(each => each.id === 'st10');
    const reflection = window
      ._classReflections(cid)
      .find(each => each.enrollment_id === sid && each.assessment_id === aid);
    return { answer: reflection?.answer ?? null, note: window.getScoreReportNote(cid, sid, aid) };
  });

test('an answer half written waits for its student, goes to them alone, and the Note for the Report is theirs (N28 N30 N34 N35)', async ({
  page,
}) => {
  await openDemo(page);
  await openGradebook(page, withReflect);
  await openGrader(page, 'Jordan Kim', LAB);
  await page.setViewportSize({ width: 1440, height: 900 });
  const said = grader(page).getByRole('region', { name: 'Jordan’s Reflection' });
  const answer = said.getByLabel('Your answer to Jordan');
  await expect(said).toContainText('How do I know which cell is which?');
  await answer.fill('The hard edge.');
  await step(page, 'Next').click();
  await expect(nameShown(page)).toHaveText('Ines Larsen');
  await expect(grader(page).getByText('How do I know which cell is which?')).toHaveCount(0);
  expect((await kept(page)).answer).toBe(null);
  await step(page, 'Previous').click();
  await expect(answer).toHaveValue('The hard edge.');
  await said.getByRole('button', { name: 'Send Answer' }).click();
  await expect(said).toContainText(/You answered .+:/);
  expect((await kept(page)).answer).toBe('The hard edge.');

  await grader(page).getByText('Note for the Report').click();
  await grader(page).getByRole('textbox', { name: 'Note for the Report' }).fill('Drew two kinds of cell');
  await step(page, 'Next').click();
  await expect(grader(page).getByRole('textbox', { name: 'Note for the Report' })).toBeHidden();
  expect((await kept(page)).note).toBe('Drew two kinds of cell');
  await expect(foot(page)).toBeVisible();
});
