// The teacher's comments on a student's work, made on the phone app's Grade card: one pinned to words of their writing, and
// one at a moment of their recording. Each is there once, on that student's own work, however the phone is left. When the
// student has them is held on the server: database/tests/student-send.test.mjs and student-sound.test.mjs.
import { ask, quoted } from './local-database.js';
import { answerPage, expect, signOut, test as base } from './saves.js';
import { IS_NEW, SERVER, STUDENT_PAGE, TEACHER } from './where.js';

const APP = `${STUDENT_PAGE}/teacher-mobile/index.html`;
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' };
const TODAYS_SAVES = ['save_writing_comments', 'save_recording_comments'];
const isComment = ({ name }) => (IS_NEW ? name.startsWith('markup ') : TODAYS_SAVES.includes(name));
/** The comments pinned to one writing: a row for each, or all of them in one. */
const PINNED = IS_NEW
  ? `select coalesce(jsonb_agg(text), '[]') from writing_comments`
  : `select coalesce(jsonb_agg(c->>'text'), '[]') from writing_comments, jsonb_array_elements(working->'comments') c`;
const HEARD = `select coalesce(jsonb_agg(c->>'text'), '[]') from recording_comments, jsonb_array_elements(comments) c`;

const fresh = words => `${words} ${Date.now().toString(36)}`;

/** A class of two, with a paragraph and a minute's recording from each on its one piece of work. Only a student's own page
    can send them, so they are written straight in. */
async function makeTalk(database) {
  const name = fresh('Phone Talk');
  const course = await database.call('create_course', { p_name: name, p_grade_level: '8' });
  const about = { p_course_id: course, p_title: 'Bridge Talk', p_score_mode: 'points', p_max_points: 10 };
  const work = await database.call('create_assessment', about);
  const ids = [];
  for (const [p_first_name, p_last_name] of [
    ['Ben', 'Cedar'],
    ['Cleo', 'Dale'],
  ]) {
    const named = { p_course_id: course, p_first_name, p_last_name };
    ids.push((await database.call('create_student_and_enroll', named)).enrollment_id);
  }
  await ask(
    IS_NEW
      ? `update fv.class set student_page = true, send_work = true where id = ${quoted(course)};
         update fv.assessment set takes = array['writing', 'recording'] where id = ${quoted(work)}`
      : `update course set student_page_enabled = true, send_work = true where id = ${quoted(course)};
         update assessment set students_send = 'photos', takes_recording = true where id = ${quoted(work)}`,
  );
  const body = JSON.stringify({ v: 1, blocks: [{ t: 'p', c: [{ x: 'We saw it bend. Then it broke.' }] }] });
  const sent = JSON.parse(
    await ask(`
    with sent as (
        insert into submission (course_id, assessment_id, enrollment_id, state, sent_by, sent_at)
        select ${quoted(course)}, ${quoted(work)}, student::uuid, 'sent', 'student', now()
          from unnest(array[${ids.map(quoted)}]) student
        returning id, course_id, assessment_id, enrollment_id),
      writing as (
        insert into submission_writing (submission_id, body, plain, chars)
        select id, ${quoted(body)}::jsonb, 'We saw it bend. Then it broke.', 30 from sent returning submission_id),
      parts as (
        insert into recording_part (id, course_id, assessment_id, enrollment_id, position, ms, keep, speakers, mime,
                                    declared_bytes, bytes, status, path, request_id, ready_at, created_at)
        select x, course_id, assessment_id, enrollment_id, 1, 60000, '[[0,60000]]', array[enrollment_id], 'audio/webm',
               100, 100, 'ready', concat_ws('/', course_id, assessment_id, enrollment_id, x), gen_random_uuid(), now(), now()
          from sent, lateral (select md5(id::text)::uuid as x) made returning id, enrollment_id),
      recordings as (
        insert into submission_recording (submission_id, course_id, parts, ms, sent_by, request_id, sent_at)
        select s.id, s.course_id,
               jsonb_build_array(jsonb_build_object('id', p.id, 'by', p.enrollment_id, 'ms', 60000,
                 'keep', '[[0,60000]]'::jsonb, 'speakers', jsonb_build_array(p.enrollment_id))),
               60000, s.enrollment_id, gen_random_uuid(), now()
          from sent s join parts p using (enrollment_id) returning submission_id)
    select json_object_agg(enrollment_id, id) from sent;`),
  );
  /** What is stored on one student's writing and on their recording. */
  const on = async id => {
    const where = `where submission_id = ${quoted(sent[id])}`;
    return [JSON.parse(await ask(`${PINNED} ${where}`)), JSON.parse(await ask(`${HEARD} ${where}`))];
  };
  const [ben, cleo] = ids;
  return { name, cleo, onCleo: () => on(cleo), onBen: () => on(ben) };
}

const test = base.extend({
  /** Each test has a class of its own. */
  talk: async ({ database }, use) => use(await makeTalk(database)),
  /** The teacher's phone, signed in once the work is in, on Cleo's card. */
  phone: async ({ browser, contextOptions, saves, talk }, use, info) => {
    const context = await browser.newContext({ ...contextOptions, ...PHONE });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    await answerPage(page, saves);
    await page.goto(APP);
    await page.locator('#m-si-email').fill(TEACHER);
    await page.locator('#m-si-password').fill(SERVER.password);
    await page.locator('#m-si-submit').click();
    await page.locator('[data-action="m-class-switch"]').first().click();
    await page.locator('.m-class-row', { hasText: talk.name }).click();
    await openCard(page, talk);
    await use(page);
    await signOut(page, info);
    await context.close();
  },
});

/* ── The phone's screens ──────────────────────────────────────── */

const cardOf = (page, { cleo }) => page.locator(`.m-swiper-card[data-sid="${cleo}"]`);

/** Cleo's card on the piece, once the class is on the phone. */
async function openCard(page, talk) {
  await expect(page.locator('#m-app .m-tabbar-name').first()).toHaveText(talk.name);
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await page.locator('.m-seg-btn[data-val="all"]').click();
  await page.locator('#m-grade-list .m-tg-row', { hasText: 'Bridge Talk' }).click();
  await expect(page.locator('#m-screen-grade-swiper')).not.toHaveClass(/m-push-enter-active|m-screen-hidden/);
  await page.locator('#m-nav-bar-grade-swiper .m-nav-title-btn').click();
  await page.locator('#m-sheet-container .m-roster-row', { hasText: 'Cleo Dale' }).click();
  await expect(page.locator('#m-sheet-container .m-roster')).toHaveCount(0);
  await expect(cardOf(page, talk)).toBeInViewport({ ratio: 0.9 });
}

const box = page => page.locator('#m-sheet-container textarea');
const press = async (page, name) => {
  await page.locator('#m-sheet-container').getByRole('button', { name, exact: true }).click();
  await expect(box(page)).toHaveCount(0);
};

/** Types a comment on the first words of the writing, and leaves its box open. */
async function typeOnWriting(page, talk, words) {
  await cardOf(page, talk)
    .locator('.m-wr-sheet p')
    .click({ position: { x: 20, y: 10 } });
  await cardOf(page, talk).locator('.m-wr-comment-btn').click();
  await box(page).fill(words);
}
/** The same at the start of the recording. */
async function typeOnRecording(page, talk, words) {
  await cardOf(page, talk).locator('.m-ra-comment').click();
  await box(page).fill(words);
}
async function commentOnBoth(page, talk, [pinned, heard]) {
  await typeOnWriting(page, talk, pinned);
  await press(page, 'Comment');
  await typeOnRecording(page, talk, heard);
  await press(page, 'Save');
}

const said = () => [fresh('Which one bent?'), fresh('Slow down here')];
const inBoth = ([pinned, heard]) => [[pinned], [heard]];

/* ── The saves ────────────────────────────────────────────────── */

test('a comment on writing and one on a recording, sent twice when the answer is lost, are each there once, and on that student’s work alone', async ({
  phone,
  saves,
  talk,
}) => {
  const words = said();
  const lost = new Set();
  let again = 0;
  saves.onSave = async ({ name, body, route, land }) => {
    const tell = await land();
    if (!isComment({ name })) return tell();
    const what = IS_NEW ? name : body.p_idempotency_key;
    if (lost.has(what)) again += 1;
    if (lost.has(what)) return tell();
    lost.add(what);
    return route.abort('connectionreset');
  };
  await commentOnBoth(phone, talk, words);
  await expect.poll(() => again, { timeout: 40_000 }).toBeGreaterThan(IS_NEW ? 0 : 1);
  await expect.poll(talk.onCleo).toEqual(inBoth(words));
  expect(await talk.onBen()).toEqual([[], []]);

  saves.onSave = null;
  await phone.goto('about:blank');
  await phone.goto(APP);
  await openCard(phone, talk);
  await expect(cardOf(phone, talk).locator('.m-wr-c-text')).toHaveText([words[0]]);
  await cardOf(phone, talk).locator('.aw-pin').click();
  await expect(box(phone)).toHaveValue(words[1]);
});

test('both made with no internet, and the app closed, are each there once when it is next open', async ({
  phone,
  talk,
}) => {
  const words = said();
  await phone.context().setOffline(true);
  await commentOnBoth(phone, talk, words);
  await phone.close();
  expect(await talk.onCleo()).toEqual([[], []]);
  const again = await phone.context().newPage();
  await phone.context().setOffline(false);
  await again.goto(APP);
  await expect.poll(talk.onCleo, { timeout: 45_000 }).toEqual(inBoth(words));
});

test('both refused by the server are kept on the phone, and are each there once when the app is next open', async ({
  phone,
  saves,
  talk,
}) => {
  const words = said();
  let refused = 0;
  saves.onSave = async ({ name, route, land }) => {
    if (!isComment({ name })) return (await land())();
    refused += 1;
    const headers = { 'access-control-allow-origin': '*' };
    await route.fulfill({ status: 400, headers, json: { code: 'P0001', message: 'Refused by the test' } });
  };
  await commentOnBoth(phone, talk, words);
  await expect.poll(() => refused).toBeGreaterThan(IS_NEW ? 0 : 1);
  expect(await talk.onCleo()).toEqual([[], []]);
  saves.onSave = null;
  await phone.goto('about:blank');
  await phone.goto(APP);
  await expect.poll(talk.onCleo).toEqual(inBoth(words));
});

test('a comment still being typed when the teacher leaves the app is there once', async ({ phone, talk }) => {
  const words = said();
  await typeOnWriting(phone, talk, words[0]);
  await phone.goto('about:blank');
  await phone.goto(APP);
  await expect.poll(talk.onCleo).toEqual([[words[0]], []]);
  await openCard(phone, talk);
  await typeOnRecording(phone, talk, words[1]);
  await phone.goto('about:blank');
  await phone.goto(APP);
  await expect.poll(talk.onCleo).toEqual(inBoth(words));
});
