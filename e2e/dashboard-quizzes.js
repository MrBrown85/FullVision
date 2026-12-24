// The rebuilt Dashboard's class with quizzes, signed in, on a stand-in server. For e2e/new-dashboard-*quizzes.spec.js.
import { expect } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { CID, id, server, workSeed } from './work-stand-in.js';

export const cards = page => page.getByRole('region', { name: 'Class at a Glance' });
export const card = (page, title) => cards(page).getByRole('link').filter({ hasText: title });

/** Opens a class with one quiz and one piece marked “no quiz”, on a clock the test moves. `answer` sends in a quiz answer,
 * `change` is a change to the class, and `asked` is what has been asked about each piece. `isWaiting`: a quiz
 * answer is in from the start, and the server's reply about it waits for `__reply`. `isKnown`: this device has marked
 * every piece “no quiz” a moment ago. `others`: how many more pieces have no quiz, whose day is
 * `quizDay`. They are of Nov 3. */
export async function openWithQuiz(
  page,
  { isWaiting = false, hasWork = true, sendWork = true, isKnown = false, others = 0, quizDay = '2026-10-01' } = {},
) {
  const seed = workSeed(2);
  const [quiz, plain] = [id(1901), id(1902)];
  const more = Array.from({ length: others }, (_, n) => id(2000 + n));
  const added = [quiz, plain, ...more].map(each => ({ ...seed.assessments[0], id: each, title: 'Exit Quiz' }));
  added[0].date = quizDay;
  await page.clock.install();
  const submissions = hasWork ? seed.submissions : [];
  await server(page, { ...seed, submissions, assessments: [...seed.assessments, ...added] }, 0);
  await page.addInitScript(
    ([quiz, plains, student, cid, isWaiting, sendWork, isKnown]) => {
      const [ask, ok] = [window._supabase.rpc, data => ({ data, error: null })];
      const sent = { attempt_id: quiz, try: 1, sent_at: '2026-11-05T18:05:00Z', question_order: null, marked: null };
      Object.assign(window, { __asked: [], __answers: [], __seen: [] });
      const none = Object.fromEntries([quiz, ...plains].map(each => [each, [0, Date.now()]]));
      if (isKnown) localStorage.setItem(`fv-quiz-seen-${cid}`, JSON.stringify(none));
      const wait = isWaiting && new Promise(done => (window.__reply = done));
      new MutationObserver(() => window.__seen.push(document.body?.innerText ?? '')).observe(document, {
        ...{ characterData: true, childList: true, subtree: true },
      });
      window._supabase.rpc = async (name, params) => {
        const piece = params?.p_assessment_id;
        if (name === 'list_course_grade_returns') return ok(window.__grades ?? {});
        if (name === 'list_course_feedback') return ok({ markup: [], reflections: [] });
        if (['list_quiz', 'list_quiz_tries'].includes(name) && [quiz, ...plains].includes(piece))
          window.__asked.push(`${name} ${piece === quiz ? 'quiz' : 'plain'}`);
        if (name.startsWith('list_quiz') && window.__isDown) window.__downs = (window.__downs ?? 0) + 1;
        if (name.startsWith('list_quiz') && window.__isDown)
          return { data: null, error: { message: 'Failed to fetch' } };
        if (name === 'list_quiz' && window.__isLost && [quiz, ...plains].includes(piece))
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
            if ([quiz, ...plains].includes(each.id)) each.students_send = 'nothing';
        return answer;
      };
      window.__answer = () =>
        (window.__answers = [{ enrollment_id: student, sent: 1, tries: [{ ...sent, answers: [] }] }]);
      if (isWaiting) window.__answer();
    },
    [quiz, [plain, ...more], seed.students[0].id, CID, isWaiting, sendWork, isKnown],
  );
  await page.goto(NEW_APP + '/dashboard');
  if (sendWork && hasWork && !isWaiting) await expect(card(page, 'To Grade')).toHaveAccessibleName(/^4 to grade/);
  return {
    answer: () => page.evaluate(() => window.__answer()),
    change: async () => {
      await page.evaluate(() => window._invalidateAndRerender());
      await page.clock.runFor(1000);
    },
    asked: () => page.evaluate(() => window.__asked.splice(0).sort()),
  };
}
