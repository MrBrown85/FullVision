import { test, expect, openTab, pieceCard } from '../helpers/student-page.js';
import { makeCard, setupStudentClass } from '../helpers/student.js';

/**
 * A quiz, against the live server: the teacher saves a two-question quiz (saveQuiz → save_quiz); the student starts
 * it on the real page, answers both and sends (quiz, quiz-save, quiz-send); the teacher's quiz card has the try
 * (QuizTries.load → list_quiz_tries). The teacher grades and returns it; the student opens See Your Quiz
 * (quiz-result) and sees each answer marked.
 */

const TITLE = 'Water Cycle Check';
const QUESTIONS = [
  { prompt: 'Where does most evaporation happen?', choices: ['The ocean', 'Mountains'], right: 0, pick: 0 },
  { prompt: 'Which gas do plants take in?', choices: ['Oxygen', 'Carbon dioxide'], right: 1, pick: 0 },
];

/** The Quiz Creator's Save: two Choice questions, in order, not shuffled. Resolves the question and choice ids. */
async function saveQuiz(page, ctx, aid) {
  const out = await page.evaluate(
    async ({ cid, aid, Q }) => {
      if (!(await window.probeQuizzes(cid))) return { ok: false, step: 'not offered' };
      const read = await window.loadQuiz(cid, aid);
      if (!read) return { ok: false, step: 'read' };
      const questions = Q.map(q => {
        const choices = q.choices.map(text => ({ id: window.quizNewId(), text }));
        return {
          kind: 'choice',
          prompt: q.prompt,
          choices,
          multiple: false,
          points: 1,
          tag_id: null,
          key: { answer: [choices[q.right].id], why: null },
        };
      });
      const payload = Object.assign(window.quizDefaults(), {
        shuffle_questions: false,
        shuffle_choices: false,
        updated_at: read.quiz ? read.quiz.updated_at : null,
        passages: [],
        questions,
      });
      const problem = window.quizPayloadProblem(payload, []);
      if (problem) return { ok: false, step: 'payload', problem };
      const saved = window.saveQuiz(cid, aid, payload, []);
      await window.waitForPendingSyncs(15_000);
      const back = await window._supabase.rpc('list_quiz', { p_assessment_id: aid });
      if (back.error) return { ok: false, step: 'list_quiz', error: back.error.message };
      return { ok: !!(saved && saved.ok), saved, questions: back.data.questions };
    },
    { cid: ctx.courseId, aid, Q: QUESTIONS },
  );
  expect(out, 'quiz saved: ' + JSON.stringify(out)).toMatchObject({ ok: true });
  expect(out.questions).toHaveLength(2);
  return out.questions;
}

test('a quiz: answered and sent on the page, the teacher has the try, the student sees it returned', async ({
  page,
  openStudent,
}) => {
  const ctx = await setupStudentClass(page, 'quiz', { titles: [TITLE], sendWork: false });
  const aid = ctx.pieces[TITLE];
  const saved = await saveQuiz(page, ctx, aid);
  const { page: s, errors } = await openStudent(await makeCard(page, ctx.courseId, ctx.enrollmentId), ctx.first);

  const card = await pieceCard(s, TITLE);
  await card.getByRole('button', { name: 'Start the Quiz' }).click();
  await expect(s.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
  const asked = s.locator('.sp-quiz-q');
  await expect(asked).toHaveCount(2);
  for (const [i, q] of QUESTIONS.entries()) {
    await asked.nth(i).locator('[data-act="quiz-pick"]', { hasText: q.choices[q.pick] }).click();
  }
  await expect(s.locator('#sp-quiz-count')).toHaveText('2 of 2 answered');
  await s.locator('[data-act="quiz-send-ask"]').click();
  await expect(s.getByRole('heading', { level: 1, name: 'Ready to Send' })).toBeVisible();
  await s.getByRole('button', { name: 'Send Answers' }).click();
  await expect(s.locator('#sp-quiz-sent')).toBeVisible();

  // The teacher's quiz card: one try, with the choices picked.
  const tries = await page.evaluate(
    async ({ cid, aid, sid }) => {
      await window.probeQuizzes(cid);
      await window.loadQuiz(cid, aid);
      const t = await window.QuizTries.load(cid, aid);
      const row = t && t.students.find(x => x.enrollment_id === sid);
      return row ? row.tries : null;
    },
    { cid: ctx.courseId, aid, sid: ctx.enrollmentId },
  );
  expect(tries, 'one try sent').toHaveLength(1);
  const picked = Object.fromEntries(tries[0].answers.map(a => [a.question_id, a.answer]));
  saved.forEach((q, i) => {
    const want = q.choices.find(c => c.text === QUESTIONS[i].choices[QUESTIONS[i].pick]).id;
    expect(picked[q.id], `answer ${i + 1}`).toEqual([want]);
  });

  // The quiz card's Confirm (the try's marks kept in the grade's copy; a piece on no competency has no level to
  // suggest, so the teacher sets one), then Return.
  const returned = await page.evaluate(
    async ({ cid, aid, sid }) => {
      const rows = window.QuizResults.confirmRows(window.QuizResults.model(cid, aid));
      window.Grader.confirmQuiz(cid, aid, window.GraderWork.quizConfirmPlan(cid, aid, rows));
      window.Grader.setLevel(cid, sid, aid, 'overall', 3, 0);
      await window.waitForPendingSyncs(15_000);
      return window.Grader.returnGrades(cid, aid, [sid]);
    },
    { cid: ctx.courseId, aid, sid: ctx.enrollmentId },
  );
  expect(returned.returned, 'one student returned').toBe(1);
  // Assignments asks quiz-result for a returned quiz as it draws; See Your Quiz is offered once it answers.
  const result = s.waitForResponse(r => (r.request().postData() || '').includes('"route":"quiz-result"'));
  await s.reload();
  const back = await (await result).json();
  expect(back, 'quiz-result: ' + JSON.stringify(back)).toMatchObject({ ok: true, returned: true });
  await openTab(s, 'learning');
  await s.locator('.sp-ml-row', { hasText: TITLE }).click();
  await s.getByRole('button', { name: 'See Your Quiz' }).first().click();
  await expect(s.locator('.sp-quiz-ra-yours')).toHaveText(['You chose: The ocean', 'You chose: Oxygen']);
  await expect(s.locator('.sp-quiz-ra-key')).toHaveText(['Right Answer: Carbon dioxide']);
  expect(errors).toEqual([]);
});
