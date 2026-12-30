// A save. Demo Mode never touches what a signed-in student has left on the device (live-faults.md, G47): Cece goes to
// a demo address in her own tab, signs out of the demo, and comes back to her page. Her own Sign Out clears it all.
import { expect, test } from '@playwright/test';
import { OMAR, WORK, fakeStudentSubmit, sampleCard, samplePage } from '../tests/helpers/fake-student-submit.js';
import { PHOTO } from './send-screens.js';
import { PHONE, TODAY, logOut, serve, signIn } from './student-card-fake.js';

test.use({ ...PHONE, serviceWorkers: 'block' });

const FORM = '00000091-0000-4000-8000-000000000000';
const about = { id: FORM, title: 'November Reflection', description: '', minutes: null, sent_at: null };
const ask = { id: 'q1', kind: 'text', prompt: 'How did it go?', options: {}, core_ids: [] };
const quizAsk = { id: 'q1', number: 1, kind: 'text', prompt: 'What do you see?', points: 3, multiple: false };
const attempt = { number: 1, sent: false, started_at: '2026-11-18T17:00:00Z', sent_at: null, reopened: false };
const ANSWERS = {
  forms: {
    ok: true,
    v: 1,
    reports: [],
    questionnaires: [{ ...about, state: 'open', opens_on: null, closes_on: '2099-11-30' }],
  },
  form: {
    ok: true,
    context: {},
    parts: [{ id: 'p1', kind: 'core_reflection', title: 'November Reflection', questions: [ask] }],
  },
  'quiz-list': {
    ok: true,
    quizzes: [{ assessment_id: WORK.quick, tries_left: 1, can_answer: true, closed: false, has_open_try: true }],
  },
  quiz: {
    ok: true,
    quiz: { tries: 1, tries_left: 0, closed: false, closes_on: null },
    try: attempt,
    sent_tries: 0,
    can_answer: true,
    can_try_again: false,
    questions: [{ ...quizAsk, choices: null }],
    answers: {},
  },
};
const omar = sampleCard(TODAY, {
  code: 'ABCDEFGH',
  enrollment: OMAR,
  first: 'Omar',
  birthday: null,
  number: '7654321',
  page: { ...samplePage(TODAY), student: { enrollment_id: OMAR, first_name: 'Omar' } },
});

/** Cece, signed in. Her answers and photos can't reach the server: they wait on the device. */
async function cece(page) {
  const takes = { photos: true, files: true, writing: true, recording: false, link: false };
  const fn = fakeStudentSubmit({
    cards: [sampleCard(TODAY), omar],
    sendWork: { [WORK.fair]: { open: true, students_send: 'photos_files', takes } },
  });
  const opts = {
    fail: ({ route }) => route === 'quiz-save' || route === 'send-start',
    answer: ({ route }) => (ANSWERS[route] ? { status: 200, json: ANSWERS[route] } : null),
  };
  const posts = await serve(page, fn, opts);
  await signIn(page);
  return { fn, posts, opts };
}
const seen = (page, sel) => page.locator(sel).locator('visible=true').first();
const openTab = (page, id) => seen(page, `.sp-tab[data-tab="${id}"]`).click();

async function openQuiz(page) {
  await openTab(page, 'assignments');
  await page.getByRole('button', { name: /^To Do/ }).click();
  await page.locator('.sp-piece', { hasText: 'Immune System' }).locator('[data-act="quiz-open"]').click();
  const carryOn = page.locator('[data-act="quiz-carry-on"]');
  await expect(carryOn.or(page.locator('textarea[data-kind="text"]')).first()).toBeVisible();
  if (await carryOn.isVisible()) await carryOn.click();
}
async function openForm(page) {
  await openTab(page, 'questionnaires');
  await seen(page, '[data-act="q-start"]').click();
}
async function openWork(page) {
  await page.getByRole('button', { name: 'Coming Up 1' }).click();
  const fair = page.locator('.sp-piece', { hasText: 'Science Fair Proposal' });
  await fair.getByRole('button', { name: 'Hand In Work' }).click();
  await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
}

/* Each thing she leaves, and how she finds it again. The demo address comes the moment it is typed. */
const LEFT = {
  'a quiz answer': {
    leave: async page => {
      await openQuiz(page);
      await page.locator('textarea[data-kind="text"]').fill('My own words.');
      await expect.poll(() => kept(page)).toContain('fv-s-quiz-');
    },
    find: async page => {
      await openQuiz(page);
      await expect(page.locator('textarea[data-kind="text"]')).toHaveValue('My own words.');
      await page.locator('[data-act="quiz-back"]').click();
    },
  },
  'a questionnaire’s answers': {
    leave: async page => {
      await openForm(page);
      await page.locator('#q-q1').fill('My own words.');
    },
    find: async page => {
      await openForm(page);
      await expect(page.locator('#q-q1')).toHaveValue('My own words.');
      await page.locator('[data-act="back"]').locator('visible=true').click();
    },
  },
  'a photo waiting to go': {
    leave: async page => {
      await openWork(page);
      await page.locator('.sp-send-start input.sp-send-input:not([capture])').setInputFiles(PHOTO);
      const anyway = page.getByRole('button', { name: 'Use It Anyway' });
      await expect(anyway.or(page.locator('.sp-send-page')).first()).toBeVisible();
      if (await anyway.isVisible()) await anyway.click();
      await page.getByRole('button', { name: 'Hand In', exact: true }).click();
      await page.getByRole('heading', { name: 'Not Handed In Yet' }).waitFor();
      await expect.poll(() => photos(page)).toBe(1);
    },
    find: async page => {
      await expect(page.getByRole('heading', { name: 'Not Handed In Yet' })).toBeVisible();
      await expect(page.locator('.sp-send-page')).toHaveCount(1);
      await page.getByRole('button', { name: 'Back to Assignments' }).click();
    },
  },
  'the last words she typed': {
    leave: async page => {
      await openWork(page);
      await page.getByRole('button', { name: 'Write in FullVision' }).click();
      await page.getByRole('textbox', { name: 'Your writing' }).click();
      await page.keyboard.type('My own words.');
    },
    // The server has them.
    find: async (page, posts) => {
      const saved = posts.filter(({ body }) => body.route === 'writing-save').pop();
      expect(JSON.stringify(saved?.body.body)).toContain('My own words.');
    },
  },
};

/** What the tab keeps in storage, and how many handed-in photos wait on the device. */
const kept = page => page.evaluate(() => JSON.stringify([{ ...sessionStorage }, { ...localStorage }]));
const photos = page =>
  page.evaluate(async () => {
    if (!(await indexedDB.databases()).some(d => d.name === 'fv-s-send')) return 0;
    const db = await new Promise((yes, no) => {
      const r = indexedDB.open('fv-s-send');
      r.onsuccess = () => yes(r.result);
      r.onerror = () => no(r.error);
    });
    if (!db.objectStoreNames.contains('meta')) return (db.close(), 0); // made by this look, just after the app's went
    const rows = db.transaction('meta', 'readonly').objectStore('meta').count();
    const n = await new Promise(yes => (rows.onsuccess = () => yes(rows.result)));
    db.close();
    return n;
  });

const goTo = (page, hash) => page.evaluate(h => void (location.hash = h), hash);
async function demoAndOut(page) {
  await goTo(page, 'demo-card');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(page.locator('.sp-view').first()).toBeVisible();
  await logOut(page);
  await expect(page.locator('.sp-view')).toHaveCount(0);
}
async function backToHers(page) {
  await page.goto('/s/manifest.json');
  await page.goto('/s/');
}

for (const [what, { leave, find }] of Object.entries(LEFT))
  test(`a demo opened in her tab, and signed out of, leaves ${what}; her own Sign Out doesn’t`, async ({ page }) => {
    const { posts } = await cece(page);
    await leave(page);
    await demoAndOut(page);
    await backToHers(page);
    await find(page, posts);
    await logOut(page);
    await expect.poll(() => kept(page)).not.toMatch(/My own words|fv-s-quiz-|fv-s-card-drafts|fv-s-session/);
    await expect.poll(() => photos(page)).toBe(0);
  });

test('Cece signs out in another tab while hers shows a demo: Omar’s sign-in there clears what she left', async ({
  page,
}) => {
  const { fn, opts } = await cece(page);
  await LEFT['a quiz answer'].leave(page);
  await page.locator('[data-act="quiz-back"]').click();
  await LEFT['a questionnaire’s answers'].leave(page);
  await goTo(page, 'demo-card');
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  const other = await page.context().newPage();
  await serve(other, fn, opts);
  await other.goto('/s/');
  await logOut(other);
  await goTo(page, 'ABCD-EFGH');
  await page.getByLabel('Student Number').fill('7654321');
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
  expect(await kept(page)).not.toMatch(/My own words|fv-s-quiz-|fv-s-card-drafts/);
});

test('the server ended her sign-in: a demo signed out of in another tab doesn’t close her work', async ({ page }) => {
  const { fn, opts } = await cece(page);
  await openWork(page);
  await page.locator('#sp-send-note').fill('My own words.');
  const other = await page.context().newPage();
  await serve(other, fn, opts);
  fn.state.sessions = {};
  await other.goto('/s/');
  await expect(other.locator('#sp-code')).toBeVisible();
  await demoAndOut(other);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('#sp-send-note')).toHaveValue('My own words.');
});
