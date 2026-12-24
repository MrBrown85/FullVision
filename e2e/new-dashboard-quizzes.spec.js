// The rebuilt Dashboard (features/dashboard/) left open, signed in, on a stand-in server: when it asks for quiz answers.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { CID, id, server, workSeed } from './work-stand-in.js';

const cards = page => page.getByRole('region', { name: 'Class at a Glance' });
const card = (page, title) => cards(page).getByRole('link').filter({ hasText: title });

/** Opens a class with one quiz and one piece marked “no quiz”, on a clock the test moves. `answer` sends in a quiz answer,
 * `change` is a change to the class, and `asked` is what has been asked about each piece. `isWaiting`: a quiz
 * answer is in from the start, and the server's reply about it waits for `__reply`. `isKnown`: this device has marked
 * every piece “no quiz” a moment ago. */
async function openWithQuiz(page, { isWaiting = false, hasWork = true, sendWork = true, isKnown = false } = {}) {
  const seed = workSeed(2);
  const [quiz, plain] = [id(1901), id(1902)];
  const added = [quiz, plain].map(each => ({ ...seed.assessments[0], id: each, title: 'Exit Quiz' }));
  await page.clock.install();
  const submissions = hasWork ? seed.submissions : [];
  await server(page, { ...seed, submissions, assessments: [...seed.assessments, ...added] }, 0);
  await page.addInitScript(
    ([quiz, plain, student, cid, isWaiting, sendWork, isKnown]) => {
      const [ask, ok] = [window._supabase.rpc, data => ({ data, error: null })];
      const sent = { attempt_id: quiz, try: 1, sent_at: '2026-11-05T18:05:00Z', question_order: null, marked: null };
      Object.assign(window, { __asked: [], __answers: [], __seen: [] });
      const none = Object.fromEntries([quiz, plain].map(each => [each, [0, Date.now()]]));
      if (isKnown) localStorage.setItem(`fv-quiz-seen-${cid}`, JSON.stringify(none));
      const wait = isWaiting && new Promise(done => (window.__reply = done));
      new MutationObserver(() => window.__seen.push(document.body?.innerText ?? '')).observe(document, {
        ...{ characterData: true, childList: true, subtree: true },
      });
      window._supabase.rpc = async (name, params) => {
        const piece = params?.p_assessment_id;
        if (name === 'list_course_feedback') return ok({ markup: [], reflections: [] });
        if (['list_quiz', 'list_quiz_tries'].includes(name) && [quiz, plain].includes(piece))
          window.__asked.push(`${name} ${piece === quiz ? 'quiz' : 'plain'}`);
        if (name.startsWith('list_quiz') && window.__isDown)
          return { data: null, error: { message: 'Failed to fetch' } };
        if (name === 'list_quiz')
          return ok({ quiz: piece === quiz ? { tries: 1, counts: 'best' } : null, questions: [], archived: [] });
        if (name === 'list_quiz_tries') await wait;
        if (name === 'list_quiz_tries') return ok({ students: window.__answers });
        const answer = await ask(name, params);
        if (name === 'get_class_bundle' && answer.data?.gradebook) answer.data.gradebook.course.send_work = sendWork;
        if (name === 'list_course_submissions_since') answer.data.course.send_work = sendWork;
        if (name === 'list_course_submissions_since')
          for (const each of answer.data.assessments)
            if ([quiz, plain].includes(each.id)) each.students_send = 'nothing';
        return answer;
      };
      window.__answer = () =>
        (window.__answers = [{ enrollment_id: student, sent: 1, tries: [{ ...sent, answers: [] }] }]);
      if (isWaiting) window.__answer();
    },
    [quiz, plain, seed.students[0].id, CID, isWaiting, sendWork, isKnown],
  );
  await page.goto(NEW_APP + '/dashboard');
  if (sendWork && !isWaiting) await expect(card(page, 'To Grade')).toHaveAccessibleName(/^4 to grade, /);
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

test('a quiz answer waiting on its own is asked for and counted, never All Caught Up (C8 C9)', async ({ page }) => {
  const { asked } = await openWithQuiz(page, { isWaiting: true, hasWork: false });
  await expect.poll(asked).toContain('list_quiz_tries quiz');
  await expect(cards(page).getByText('Loading the work…')).toBeVisible();
  await page.evaluate(() => window.__reply());
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^1 to grade, /);
  const seen = await page.evaluate(() => window.__seen);
  expect(seen.some(words => words.includes('Loading the work…'))).toBe(true);
  expect(seen.filter(words => words.includes('All Caught Up'))).toEqual([]);
});

const titles = page => cards(page).getByRole('link');
const NO_TO_GRADE = [/^Class Average/, /^Missing and Late/];

test('with Send Work off a quiz answer waiting is counted, alone, and nothing shows before it', async ({ page }) => {
  // Work is in as well, from when Send Work was on.
  const { asked } = await openWithQuiz(page, { isWaiting: true, sendWork: false });
  await expect.poll(asked).toContain('list_quiz_tries quiz');
  await expect(titles(page)).toHaveText(NO_TO_GRADE);
  await page.evaluate(() => window.__reply());
  await expect(card(page, 'To Grade')).toHaveText(/^To Grade10 Not Returned$/);
  const seen = await page.evaluate(() => window.__seen);
  expect(seen.filter(words => /Loading the work|All Caught Up|To Grade\s*[^1\s]/.test(words))).toEqual([]);
});

test('with Send Work off, To Grade still says how many grades in the class are not returned', async ({ page }) => {
  const { answer, change } = await openWithQuiz(page, { sendWork: false });
  await page.evaluate(
    ([cid, student, piece, tag]) => window.upsertScore(cid, student, piece, tag, 3, '2026-11-06', 'summative', ''),
    [CID, id(11), id(1000), id(51)],
  );
  await answer();
  await page.clock.fastForward(125_000);
  await change();
  await expect(card(page, 'To Grade')).toHaveText(/^To Grade11 Not Returned$/);
});

test('with Send Work off and no quiz answer waiting there is no To Grade, until one comes', async ({ page }) => {
  const { answer, change, asked } = await openWithQuiz(page, { sendWork: false });
  await expect.poll(asked).toContain('list_quiz_tries quiz');
  await change();
  await expect(titles(page)).toHaveText(NO_TO_GRADE);
  const seen = await page.evaluate(() => window.__seen);
  expect(seen.filter(words => /To Grade|Loading the work|All Caught Up/.test(words))).toEqual([]);
  await answer();
  await page.clock.fastForward(125_000);
  await change();
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^1 to grade, /);
});

test('with Send Work off, quizzes that don’t load say so and can be tried again', async ({ page }) => {
  await page.addInitScript(() => (window.__isDown = true));
  await openWithQuiz(page, { sendWork: false });
  await expect(cards(page).getByText('The Work Didn’t Load')).toBeVisible();
  await page.evaluate(() => {
    window.__isDown = false;
    window.__answer();
  });
  await page.getByRole('button', { name: 'Try Again' }).click();
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^1 to grade, /);
});

test('with Send Work off, a class known to have no quizzes says nothing when they don’t load', async ({ page }) => {
  await page.addInitScript(() => (window.__isDown = true));
  const { change } = await openWithQuiz(page, { sendWork: false, isKnown: true });
  await expect(titles(page)).toHaveText(NO_TO_GRADE);
  // Four minutes on it asks again, and that is lost too.
  await page.getByRole('navigation').getByRole('link', { name: 'Reporting' }).click();
  await page.clock.fastForward(240_000);
  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click();
  await change();
  await expect(titles(page)).toHaveText(NO_TO_GRADE);
});
