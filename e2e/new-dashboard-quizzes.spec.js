// The rebuilt Dashboard (features/dashboard/) left open, signed in, on a stand-in server: when it asks for quiz answers.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { id, server, workSeed } from './work-stand-in.js';

const cards = page => page.getByRole('region', { name: 'Class at a Glance' });
const card = (page, title) => cards(page).getByRole('link').filter({ hasText: title });

/** Opens a class with one quiz and one piece marked “no quiz”, on a clock the test moves. `answer` sends in a quiz answer,
 * `change` is a change to the class, and `asked` is what has been asked about each piece. */
async function openWithQuiz(page) {
  const seed = workSeed(2);
  const [quiz, plain] = [id(1901), id(1902)];
  const added = [quiz, plain].map(each => ({ ...seed.assessments[0], id: each, title: 'Exit Quiz' }));
  await page.clock.install();
  await server(page, { ...seed, assessments: [...seed.assessments, ...added] }, 0);
  await page.addInitScript(
    ([quiz, plain, student]) => {
      const [ask, ok] = [window._supabase.rpc, data => ({ data, error: null })];
      const sent = { attempt_id: quiz, try: 1, sent_at: '2026-11-05T18:05:00Z', question_order: null, marked: null };
      Object.assign(window, { __asked: [], __answers: [] });
      window._supabase.rpc = async (name, params) => {
        const piece = params?.p_assessment_id;
        if (name === 'list_course_feedback') return ok({ markup: [], reflections: [] });
        if (['list_quiz', 'list_quiz_tries'].includes(name) && [quiz, plain].includes(piece))
          window.__asked.push(`${name} ${piece === quiz ? 'quiz' : 'plain'}`);
        if (name === 'list_quiz')
          return ok({ quiz: piece === quiz ? { tries: 1, counts: 'best' } : null, questions: [], archived: [] });
        if (name === 'list_quiz_tries') return ok({ students: window.__answers });
        const answer = await ask(name, params);
        if (name === 'list_course_submissions_since')
          for (const each of answer.data.assessments)
            if ([quiz, plain].includes(each.id)) each.students_send = 'nothing';
        return answer;
      };
      window.__answer = () =>
        (window.__answers = [{ enrollment_id: student, sent: 1, tries: [{ ...sent, answers: [] }] }]);
    },
    [quiz, plain, seed.students[0].id],
  );
  await page.goto(NEW_APP + '/dashboard');
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^4 to grade, /);
  return {
    answer: () => page.evaluate(() => window.__answer()),
    change: async () => {
      await page.evaluate(() => window._invalidateAndRerender());
      await page.clock.runFor(1000);
    },
    asked: () => page.evaluate(() => window.__asked.splice(0).sort()),
  };
}

test('left open, it counts a quiz answered since as the class changes (C8)', async ({ page }) => {
  const { answer, change } = await openWithQuiz(page);
  await answer();
  // Not asked for yet, so not counted.
  await change();
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^4 to grade, /);
  await page.clock.fastForward(125_000);
  await change();
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^5 to grade, /);
});

test('left open, it asks about quizzes no more often than today’s, however often the class changes', async ({
  page,
}) => {
  const { change, asked } = await openWithQuiz(page);
  const quiz = ['list_quiz quiz', 'list_quiz_tries quiz'];
  // Opening asks about each once.
  expect(await asked()).toEqual(['list_quiz plain', ...quiz]);
  const changes = async () => {
    for (let i = 0; i < 8; i++) await change();
    return asked();
  };
  expect(await changes()).toEqual([]);
  // A quiz every two minutes, and a piece with none every three.
  await page.clock.fastForward(125_000);
  expect(await changes()).toEqual(quiz);
  await page.clock.fastForward(60_000);
  expect(await changes()).toEqual(['list_quiz plain']);
  // Left, it asks nothing.
  await page.getByRole('navigation').getByRole('link', { name: 'Reporting' }).click();
  await page.clock.fastForward(400_000);
  expect(await changes()).toEqual([]);
});
