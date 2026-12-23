import { test, expect, openTab } from '../helpers/student-page.js';
import { makeCard, setupStudentClass, teacherRead } from '../helpers/student.js';
import { classToday } from '../helpers/fixtures.js';

/**
 * A reflection, against the live server: the teacher turns one on (Questionnaires.saveCustom →
 * upsert_questionnaire); the student opens it from Reflect on the real page, answers and sends it (forms, form,
 * answer); the teacher's own read (list_course_responses) has the answer.
 */

const PROMPT = 'What did you learn about cells this week?';
const ANSWER = 'Plant cells have a cell wall — animal cells don’t.';

test('a reflection: answered on the page, the teacher has the answer', async ({ page, openStudent }) => {
  const ctx = await setupStudentClass(page, 'reflect', { sendWork: false });
  const made = await page.evaluate(
    async ({ cid, today, prompt }) => {
      await window.Questionnaires.load(cid);
      return window.Questionnaires.saveCustom(cid, {
        title: 'Weekly Check In',
        theme: 'How the week went',
        opens_on: today,
        is_on: true,
        questions: [{ prompt, kind: 'text', options: {} }],
      });
    },
    { cid: ctx.courseId, today: classToday(), prompt: PROMPT },
  );
  expect(made && made.id, 'reflection saved').toBeTruthy();
  const { page: s, errors } = await openStudent(await makeCard(page, ctx.courseId, ctx.enrollmentId), ctx.first);

  await openTab(s, 'questionnaires');
  await expect(s.getByRole('heading', { level: 2, name: 'Weekly Check In' }).locator('visible=true')).toBeVisible();
  await s.getByRole('button', { name: 'Start' }).locator('visible=true').first().click();
  await s.getByLabel(PROMPT).fill(ANSWER);
  await s.getByRole('button', { name: 'Submit Reflection' }).click();
  await expect(s.getByRole('heading', { name: 'Submitted', exact: true })).toBeVisible();

  const responses = await teacherRead(page, 'list_course_responses', ctx.courseId);
  const mine = ((responses || {})[made.id] || {})[ctx.enrollmentId] || [];
  expect(mine, 'one answer from the student').toHaveLength(1);
  expect(JSON.stringify(mine[0].answers), 'the words the student typed').toContain(ANSWER);
  expect(errors).toEqual([]);
});
