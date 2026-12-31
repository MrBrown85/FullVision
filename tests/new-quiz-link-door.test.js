/**
 * A save: the New Quiz link (app/NewAssessmentPage.tsx, app/useQuizOn.tsx). It makes a new assessment's form a quiz, never one
 * already made; not before the class is here, when its scores can't be known; and not when the class's word comes after 5
 * seconds, when the teacher may be typing. On the new layer the live site runs on. The browser tests that held it run on the
 * old layer alone (e2e/new-quiz-making.spec.js, "signed in").
 */
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { draw, takeAway, usePage } from './helpers/live-page.js';
import { startLive, useLive } from './helpers/live-start.js';

/** The address, and what the page hands the form it draws. */
const at = vi.hoisted(() => ({ search: {}, given: null }));
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => at.search,
  useRouter: () => ({ history: { canGoBack: () => true, back: () => undefined, location: { state: {} } } }),
  useBlocker: () => undefined,
  Navigate: () => null,
}));
vi.mock('../features/new-assessment/web/NewAssessment.tsx', () => ({
  NewAssessment: given => {
    at.given = given;
    return null;
  },
}));
vi.mock('../features/quizzes/web/making/Maker.tsx', () => ({ Maker: () => null }));
vi.mock('../ui/useQuestion.tsx', () => ({ useQuestion: () => ({ box: null, ask: () => Promise.resolve(true) }) }));

let app;
beforeAll(async () => {
  usePage();
  useLive();
  app = {
    ...(await import('react')),
    ...(await import('../data-api/quizMaking.ts')),
    ...(await import('../data-api/parts.ts')),
    ...(await import('../data-api/sending.ts')),
    ...(await import('../features/quizzes/model/held.ts')),
    ...(await import('../app/NewAssessmentPage.tsx')),
  };
});

/** Past New Quiz's 5 seconds, when a test says so. */
let fiveSeconds;
beforeEach(() => {
  at.given = null;
  const { setTimeout } = globalThis;
  vi.stubGlobal('setTimeout', (go, ms, ...more) => (ms === 5000 ? (fiveSeconds = go) : setTimeout(go, ms, ...more)));
});
afterEach(() => {
  takeAway();
  vi.unstubAllGlobals();
});

/** A class with the Pond Check in it, made with no quiz. Another of the teacher's is open first, as the link may name any. */
async function openPage(n, { studentPage = true, ...search } = {}) {
  const course = `pond-${n}`;
  const { server, started } = await startLive([
    { id: `open-${n}`, fields: { name: 'Art 9', grade: '9' } },
    {
      id: course,
      fields: { name: 'Science 8', grade: '8', gradingStyle: 'letter', studentPage },
      things: [
        ['category', 'checks', { name: 'Checks', weight: 100 }],
        [
          'assessment',
          'pond',
          { title: 'Pond Check', assigned: '2026-11-01', category: 'checks', scoring: 'points', outOf: 5 },
        ],
        ...studentNamed('ash', 'Ash', 'Lake'),
      ],
    },
  ]);
  at.search = { course, quiz: '1', ...search };
  return { course, server, started };
}
const drawn = () => draw(app.createElement(app.NewAssessmentPage));

const formIsUp = () => vi.waitFor(() => expect(at.given).not.toBeNull());
const isQuiz = () => at.given.quiz.card !== null;
/** Long enough for what has come to be drawn. */
const settle = () => new Promise(done => setTimeout(done, 30));
/** What the server has of a piece of work: its fields, and how many questions are on it. */
async function kept({ server, course }, id) {
  const { things } = await server.read(course);
  const work = things.find(each => each.id === id)?.fields;
  return { ...work, questions: things.filter(({ fields }) => fields.work === id && 'prompt' in fields).length };
}

it('makes a new assessment’s form a quiz', async () => {
  const page = await openPage('new');
  await page.started;
  await drawn();
  await formIsUp();
  await vi.waitFor(() => expect(isQuiz()).toBe(true));
  expect(at.given.form.draft).toMatchObject({ title: 'Quiz', kind: 'quiz' });
});

it('never makes one already made a quiz, and saving that one saves no quiz', async () => {
  const page = await openPage('made', { edit: 'pond' });
  await page.started;
  await drawn();
  await formIsUp();
  await settle();
  expect(at.given.form.draft.title).toBe('Pond Check');
  expect(isQuiz()).toBe(false);

  at.given.form.change({ title: 'Pond Check 2' });
  await vi.waitFor(() => expect(at.given.form.draft.title).toBe('Pond Check 2'));
  expect(at.given.quiz.mayBeSaved()).toBe(true);
  const saved = await at.given.form.save('close');
  at.given.onSaved(saved, false);
  await app.sendNow(page.course);
  const now = await kept(page, 'pond');
  expect(now).toMatchObject({ title: 'Pond Check 2', scoring: 'points', outOf: 5, questions: 0 });
  expect([now.quiz ?? null, now.kind ?? '']).toEqual([null, '']);
  expect(JSON.stringify(page.server.sent)).not.toMatch(/quiz/);
});

it('nothing can be made before the class is here, and a quiz can’t be saved while its scores aren’t', async () => {
  const page = await openPage('coming');
  await page.started;
  const land = page.server.hold(page.course);
  await drawn();
  await settle();
  expect(at.given).toBeNull();
  const saveNow = () => {
    const making = app.startedQuiz({ competencyIds: [] });
    const on = { classId: page.course, competencyIds: [], isByCompetencies: false, answered: [] };
    return app.triedHeld({ ...app.NO_QUIZ, making }, on, 'pond');
  };
  expect(saveNow()).toMatchObject({ mayBeSaved: false, note: expect.stringContaining('scores are still loading') });
  land();
  await formIsUp();
  await vi.waitFor(() => expect(isQuiz()).toBe(true));
  expect(saveNow().note).toBe('');
  // Once it has a score, a quiz can't be added to it.
  app
    .layer()
    .marks.give(page.course, [{ student: 'ash', work: 'pond', part: 'score', put: { points: 4, outOf: null } }]);
  expect(saveNow()).toMatchObject({ mayBeSaved: false, note: expect.stringContaining('already has scores') });
});

it.each([
  ['within 5 seconds makes the form a quiz', false],
  ['after 5 seconds changes nothing', true],
])('word that the class takes quizzes %s', async (_what, isLate) => {
  const page = await openPage(isLate ? 'late' : 'soon', { studentPage: false });
  await page.started;
  await drawn();
  await formIsUp();
  await settle();
  expect(isQuiz()).toBe(false);
  if (isLate) fiveSeconds();
  // Its Student Page is turned on, on another device.
  await page.server.elsewhere(page.course, [{ thing: 'class', id: page.course, part: 'studentPage', put: true }]);
  await app.sendNow(page.course);
  await vi.waitFor(() => expect(app.mayMakeQuiz(page.course)).toBe(true));
  await settle();
  expect(isQuiz()).toBe(!isLate);
});
