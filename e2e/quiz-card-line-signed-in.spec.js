import { test, expect } from '@playwright/test';
import { mockAuth } from './helpers.js';

/* The line on a quiz's card ("1 Answered · Confirm Levels"), signed in, on a
   page that opens straight on Assignments.

   A teacher made a quiz, a student sent it, and the card showed nothing: no
   count and no way into the answers (Dec 4, 2026). Signed in, the quizzes
   are offered only once the page has asked the class's server whether it
   keeps them, and only the Quiz card on the assessment form asked. Demo Mode
   asks nothing, so e2e/quiz-results.spec.js passed all along.

   Here Supabase is faked in the page: a server that keeps quizzes, one piece
   that is a quiz with one student's answers, one piece that is not. Nothing
   is opened first. The line draws, and opens the results. */

test.use({ serviceWorkers: 'block', viewport: { width: 1366, height: 900 } });

const id = n => 'e2e00000-0000-4000-8000-' + String(n).padStart(12, '0');
const CID = id(1);
const ALICE = id(11);
const BOB = id(12);
const QUIZ = id(31);
const ESSAY = id(32);
const SUBJECT = id(40);
const SECTION = id(41);
const TAG = id(51);
const Q1 = id(61);
const C1 = id(62);
const C2 = id(63);
const PROBE = '00000000-0000-4000-8000-000000000000';

const student = (sid, first, last) => ({
  id: sid,
  firstName: first,
  lastName: last,
  preferred: first,
  pronouns: '',
  studentNumber: '',
  email: '',
  dateOfBirth: '',
  designations: [],
  enrolledDate: '',
  attendance: [],
  sortName: last + ' ' + first,
});

const piece = (aid, title) => ({
  id: aid,
  title,
  date: '2026-12-01',
  type: 'summative',
  tagIds: [TAG],
  evidenceType: '',
  notes: '',
  coreCompetencyIds: [],
  rubricId: '',
  scoreMode: '',
  maxPoints: 0,
  weight: 1,
  dueDate: '',
  collaboration: 'individual',
  moduleId: '',
  pairs: [],
  groups: [],
  excludedStudents: [],
});

const SEED = {
  cid: CID,
  probe: PROBE,
  quizId: QUIZ,
  course: { id: CID, name: 'Law 12', gradingSystem: 'proficiency', calcMethod: 'mostRecent' },
  students: [student(ALICE, 'Alice', 'Anderson'), student(BOB, 'Bob', 'Baker')],
  assessments: [piece(QUIZ, 'Charter Basics Quiz'), piece(ESSAY, 'Essay')],
  learningMap: {
    _flatVersion: 2,
    subjects: [{ id: SUBJECT, name: 'Law 12', color: '#0891b2' }],
    sections: [
      {
        id: SECTION,
        subject: SUBJECT,
        name: 'Legal Reasoning',
        shortName: 'Reasoning',
        color: '#0891b2',
        tags: [{ id: TAG, label: 'Legal Reasoning', text: '', color: '#0891b2', subject: SUBJECT }],
      },
    ],
  },
  quiz: {
    quiz: {
      shuffle_questions: true,
      shuffle_choices: true,
      tries: 1,
      counts: 'best',
      shows: 'answers',
      add_total: false,
      after_due: 'keep',
      accept_until: null,
      updated_at: '2026-12-01T18:00:00Z',
    },
    questions: [
      {
        id: Q1,
        position: 1,
        kind: 'choice',
        prompt: 'Which section of the Charter protects freedom of expression?',
        choices: [
          { id: C1, text: 'Section 2' },
          { id: C2, text: 'Section 7' },
        ],
        multiple: false,
        points: 1,
        tag_id: TAG,
        answered: true,
        archived_at: null,
        key: { answer: [C1], tolerance: null, why: null },
      },
    ],
    archived: [],
  },
  tries: {
    students: [
      {
        enrollment_id: ALICE,
        sent: 1,
        in_progress: false,
        reopened: false,
        tries: [
          {
            attempt_id: id(71),
            try: 1,
            started_at: '2026-12-02T18:00:00Z',
            sent_at: '2026-12-02T18:05:00Z',
            reopened_at: null,
            question_order: { questions: [Q1], choices: { [Q1]: [C1, C2] } },
            marked: null,
            marked_at: null,
            answers: [
              { question_id: Q1, answer: [C1], saved_at: '2026-12-02T18:04:00Z', given_points: null, note: null },
            ],
          },
        ],
      },
      { enrollment_id: BOB, sent: 0, in_progress: false, reopened: false, tries: [] },
    ],
  },
};

/* A signed-in teacher whose server keeps quizzes. `keeps: false` is a server
   from before the quizzes migration: it has no list_quiz. */
async function server(page, keeps) {
  await mockAuth(page);
  await page.addInitScript(
    ({ seed, keeps }) => {
      const cid = seed.cid;
      if (!localStorage.getItem('gb-courses')) {
        localStorage.setItem('gb-courses', JSON.stringify({ [cid]: seed.course }));
        localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
        localStorage.setItem('gb-lastActiveCourse', cid);
        localStorage.setItem('gb-learningMaps-' + cid, JSON.stringify(seed.learningMap));
        localStorage.setItem('gb-students-' + cid, JSON.stringify(seed.students));
        localStorage.setItem('gb-assessments-' + cid, JSON.stringify(seed.assessments));
        localStorage.setItem('gb-scores-' + cid, JSON.stringify({}));
      }
      localStorage.setItem('fv-build-quizzes', '1');
      const ok = data => Promise.resolve({ data, error: null });
      const log = (name, params) => window.__e2eRpcLog.push({ name, params, at: Date.now() });
      const client = window._supabase;
      const real = client.rpc;
      client.rpc = function (name, params) {
        params = params || {};
        if (name === 'get_class_bundle') {
          return real(name, { p_course_id: params.p_course_id, p_if_version: null }).then(res => {
            if (res.data && res.data.gradebook) {
              Object.assign(res.data.gradebook.course, { student_page_enabled: true, return_grades: 'on_return' });
            }
            return res;
          });
        }
        if (name === 'list_quiz') {
          log(name, params);
          if (!keeps) {
            return Promise.resolve({
              data: null,
              error: { code: 'PGRST202', message: 'Could not find the function public.list_quiz' },
            });
          }
          if (params.p_assessment_id === seed.probe) {
            return Promise.resolve({ data: null, error: { code: 'P0002', message: 'not found' } });
          }
          return ok(params.p_assessment_id === seed.quizId ? seed.quiz : { quiz: null, questions: [], archived: [] });
        }
        if (name === 'list_quiz_tries') {
          log(name, params);
          return ok(params.p_assessment_id === seed.quizId ? seed.tries : { students: [] });
        }
        return real(name, params);
      };
    },
    { seed: SEED, keeps },
  );
}

const asked = (page, name) =>
  page.evaluate(n => window.__e2eRpcLog.filter(c => c.name === n).map(c => c.params.p_assessment_id), name);

async function openAssignments(page) {
  await page.goto('/assignments?course=' + CID);
  await expect(page.locator('#app-loading')).toHaveCount(0);
  await page.waitForSelector('[data-action="showNewForm"]');
}

test('a page that opens on Assignments draws the quiz card’s line and opens its results', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await server(page, true);
  await openAssignments(page);

  const line = page.locator('[data-action="openQuizResults"][data-aid="' + QUIZ + '"]');
  await expect(line).toHaveText(/^1 Answered/);
  // The piece that is not a quiz says nothing.
  await expect(page.locator('[data-quiz-line="' + ESSAY + '"]')).toBeHidden();
  await expect(page.locator('[data-action="openQuizResults"]')).toHaveCount(1);

  // One ask for the class; tries read only for the quiz.
  expect((await asked(page, 'list_quiz')).filter(a => a === PROBE)).toHaveLength(1);
  expect(await asked(page, 'list_quiz_tries')).toEqual([QUIZ]);

  await line.click();
  // With the quizCard switch on the line opens the quiz's card, and its Results Screen opens the results.
  if (await page.evaluate(() => BuildFlags.on('quizCard'))) {
    await expect(page.locator('#ac-' + QUIZ + ' .quiz-grade')).toBeVisible();
    await page.getByRole('button', { name: 'Results Screen' }).click();
  }
  await expect(page.locator('.quiz-results-overlay')).toBeVisible();
  await expect(page.locator('#quiz-results-title')).toHaveText('Charter Basics Quiz');
  expect(errors).toEqual([]);
});

test('a server without quizzes is asked once and no card gets a line', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await server(page, false);
  await openAssignments(page);
  await expect.poll(() => asked(page, 'list_quiz')).toEqual([PROBE]);
  await expect(page.locator('[data-action="openQuizResults"]')).toHaveCount(0);
  expect(await asked(page, 'list_quiz_tries')).toEqual([]);
  expect(errors).toEqual([]);
});
