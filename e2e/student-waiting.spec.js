// A save. What a student's own browser still held when FullVision moved (Dec 29 2026), opened by the page as it is now: a
// photo handed in with no internet, and an answer to a quiz. Each is sent once and lands, and the device keeps neither.
// Writing isn't here: a draft waits only while its page is open (s/writing-drafts.ts), so a device holds none.
import { expect, test } from '@playwright/test';
import { CECE, WORK, fakeStudentSubmit, id, sampleCard } from '../tests/helpers/fake-student-submit.js';
import { readBrowser } from './browser-holds.js';
import { PHOTO } from './send-screens.js';
import { PHONE, TODAY, serve, signIn } from './student-card-fake.js';

test.use({ ...PHONE, serviceWorkers: 'block' });

const STORAGE = 'https://e2e-test.supabase.co/storage/v1';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'GET, PUT, OPTIONS',
};
/** As a page wrote it on Dec 28 (recordOf, s/send.ts). */
const RECORD = [
  ...['enrollment', 'file_id', 'finish_by', 'followed', 'from', 'height', 'id', 'kind', 'landed', 'note', 'order'],
  ...['piece', 'replace', 'request', 'revision', 'saved_at', 'submission', 'width'],
];
const kept = async page =>
  ((await page.evaluate(readBrowser)).databases['fv-s-send']?.stores.meta.rows ?? []).map(([row]) => row);

test('a photo handed in with no internet is sent once', async ({ page }) => {
  const fn = fakeStudentSubmit({
    cards: [sampleCard(TODAY)],
    sendWork: { [WORK.fair]: { students_send: 'photos_files', open: true } },
    storeBase: STORAGE,
  });
  let isDown = true;
  const posts = await serve(page, fn, { fail: ({ route }) => isDown && route === 'send-start' });
  await page.route(STORAGE + '/**', route => {
    const request = route.request();
    if (request.method() !== 'PUT') return route.fulfill({ status: 204, headers: CORS });
    const bytes = new Uint8Array(request.postDataBuffer());
    const status = fn.world.phoneUpload(request.url(), bytes, request.headers()['content-type']);
    return route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: '{}' });
  });
  // Playwright can't read a Blob that WebKit sends: it goes up as its bytes.
  await page.addInitScript(() => {
    const { fetch } = window;
    window.fetch = async (url, init) =>
      fetch(url, init?.body instanceof Blob ? { ...init, body: await init.body.arrayBuffer() } : init);
  });
  await signIn(page);
  await page.getByRole('button', { name: 'Coming Up 1' }).click();
  const piece = page.locator('.sp-piece', { hasText: 'Science Fair Proposal' });
  await piece.getByRole('button', { name: 'Hand In Work' }).click();
  await page.locator('input.sp-send-input:not([capture])').setInputFiles(PHOTO);
  await page.getByRole('button', { name: 'Hand In', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Not Handed In Yet' })).toBeVisible();
  const waiting = await kept(page);
  expect(waiting.map(({ enrollment, piece: work }) => [enrollment, work])).toEqual([[CECE, WORK.fair]]);
  expect(RECORD.filter(name => !(name in waiting[0]))).toEqual([]);
  expect(fn.world.subs.size).toBe(0);

  isDown = false;
  const before = posts.length;
  await page.goto('about:blank');
  await page.goto('/s/');
  await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible();
  await expect.poll(() => kept(page)).toEqual([]);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
  const sent = posts.slice(before).map(({ body }) => body.route);
  expect(sent.filter(route => /^send-(start|finish)$/.test(route))).toEqual(['send-start', 'send-finish']);
  expect([...fn.world.subs.values()].map(({ state, files }) => [state, files.length])).toEqual([['sent', 1]]);
});

test('an answer to a quiz that had not gone is sent once', async ({ page }) => {
  const QUESTION = id(61);
  const answers = {};
  const quiz = () => ({
    ok: true,
    quiz: { tries: 1, tries_left: 0, closed: false, closes_on: null },
    try: { number: 1, sent: false, started_at: `${TODAY}T16:00:00Z` },
    questions: [{ id: QUESTION, kind: 'short', prompt: 'What do plants make their food with?', points: 1 }],
    answers: { ...answers },
    sent_tries: 0,
    can_answer: true,
    can_try_again: false,
  });
  const reply = {
    'quiz-list': () => ({
      ok: true,
      quizzes: [{ assessment_id: WORK.fair, tries_left: 0, can_answer: true, closed: false, has_open_try: true }],
    }),
    quiz,
    'quiz-save': ({ question_id: question, answer }) => {
      answers[question] = answer;
      return { ok: true, question_id: question, saved_at: new Date().toISOString() };
    },
  };
  const posts = await serve(page, fakeStudentSubmit({ cards: [sampleCard(TODAY)] }), {
    answer: body => reply[body.route] && { status: 200, json: reply[body.route](body) },
  });
  await signIn(page);
  const name = `fv-s-quiz-${CECE}-${WORK.fair}`;
  const waiting = JSON.stringify({ [QUESTION]: { value: 'Chlorophyll' } });
  await page.evaluate(([key, text]) => sessionStorage.setItem(key, text), [name, waiting]);
  const saves = () => posts.filter(({ body }) => body.route === 'quiz-save').map(({ body }) => body.answer);

  await page.reload();
  await page.getByRole('button', { name: 'Coming Up 1' }).click();
  await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
  await expect.poll(() => answers).toEqual({ [QUESTION]: 'Chlorophyll' });
  await expect.poll(() => page.evaluate(key => sessionStorage.getItem(key), name)).toBe(null);
  await page.reload();
  await page.getByRole('button', { name: 'Coming Up 1' }).click();
  await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
  await expect(page.getByRole('textbox')).toHaveValue('Chlorophyll');
  expect(saves()).toEqual(['Chlorophyll']);
});
