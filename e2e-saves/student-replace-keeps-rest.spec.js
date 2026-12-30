// Replace Photos with a recording or a link handed in beside the photos: they stay in, and the teacher sees them in the
// Grader. The student's page, its routes and the server's function are the real ones, on a local database (student.js). The
// new layer only.
import { readFileSync } from 'node:fs';
import { cell, chooseCell, grader, openGrader } from '../e2e/new-grader.js';
import { madeUpPage } from '../e2e/student-photo.js';
import { ask, quoted } from './local-database.js';
import { expect, test } from './saves.js';
import { openStudent } from './student.js';
import { IS_NEW } from './where.js';

test.skip(!IS_NEW, 'The new layer only');

const LINK = 'https://example.com/made-up';
const WORDS = 'The bean plant leaned toward the window for nine days.';
const SLOW = { timeout: 30_000 };
const newId = () => crypto.randomUUID();
const picture = name => readFileSync(`assets/sample-work/${name}`);
const [PAGE, SMALL] = [picture('cell-lab-cece-1.jpg'), picture('cell-lab-cece-1-thumb.jpg')];

const shown = (on, name) => on.getByRole('button', { name, exact: true }).filter({ visible: true });
const card = (phone, title) => phone.getByRole('article', { name: title });
const act = (phone, what) => phone.locator(`[data-act="${what}"]:visible`).first();

/** Taken away after the file: the Gradebook draws only the columns near the screen, and these would push others' off it. */
const labs = [];
test.afterAll(async () => {
  if (labs.length) await ask(`delete from fv.assessment where id in (${labs.map(quoted)})`);
});

/** A piece that takes this, and Ada's phone, on Assignments. */
async function start({ page, database, browser }, title, takes) {
  const lab = await database.call('create_assessment', {
    p_course_id: database.course,
    p_title: title,
    p_score_mode: 'points',
    p_max_points: 10,
  });
  labs.push(lab);
  await ask(`update fv.class set student_page = true, send_work = true where id = ${quoted(database.course)};
    update fv.assessment set takes = ${quoted(`{${takes}}`)}::text[] where id = ${quoted(lab)}`);
  const phone = await openStudent(browser, database, { first: 'Ada', number: '9000001' });
  await expect(card(phone, title)).toBeVisible();
  return { page, course: database.course, lab, title, phone };
}

/** What is in now, the first handed in first. */
const isIn = async lab =>
  JSON.parse(
    await ask(`select coalesce(json_agg(json_build_object('link', h.link->>'url', 'ms', h.recording->'ms',
        'words', case when h.writing is not null then fv.writing_words(h.writing) end,
        'pages', (select json_agg(f.id order by f.position) from fv.file f where f.handin_id = h.id and f.kind = 'page' and f.gone_at is null),
        'sound', (select json_agg(f.audio->>'name' order by f.position) from fv.file f where f.handin_id = h.id and f.kind = 'audio' and f.gone_at is null))
        order by p.first_name), '[]')
      from fv.handin h join fv.student s on s.id = h.student_id join fv.person p on p.id = s.person_id
     where h.assessment_id = ${quoted(lab)} and h.gone_at is null`),
  );

/* ── By the page's own routes, as the iPhone app sends ────────── */

const call = (phone, route, body) =>
  phone.evaluate(([name, sent]) => window.StudentPage.askClass(name, sent), [route, body]);
const put = (phone, url, bytes, type) =>
  phone.evaluate(
    async ([to, data, kind]) => {
      const body = Uint8Array.from(atob(data), letter => letter.charCodeAt(0)).buffer;
      await fetch(to, { method: 'PUT', body, headers: { 'content-type': kind } });
    },
    [url, bytes.toString('base64'), type],
  );

/** A photo. `meanwhile`: after it is up, and before it is handed in. Answers with the photo's id, and what was said. */
async function sendPhoto(phone, lab, route, meanwhile = () => {}) {
  const pages = [{ width: 800, height: 1000, bytes: PAGE.length, thumb_bytes: SMALL.length, from: 'photo' }];
  const started = await call(phone, route, { assessment_id: lab, request_id: newId(), pages, note: null });
  if (!started.ok) return { photo: null, said: started };
  const [{ file_id: photo, upload_url: whole, thumb_upload_url: small }] = started.files;
  await put(phone, whole, PAGE, 'image/jpeg');
  await put(phone, small, SMALL, 'image/jpeg');
  await meanwhile();
  return {
    photo,
    said: await call(phone, 'send-finish', { submission_id: started.submission_id, files: [photo] }),
  };
}
async function sent(...asked) {
  const { photo, said } = await sendPhoto(...asked);
  expect(said.ok, JSON.stringify(said)).toBe(true);
  return photo;
}
async function record(phone, lab, name) {
  const bytes = Buffer.from(`RIFF1234WAVE${newId()}`);
  const about = { name, ms: 9000, peaks: [], mime: 'audio/wav', bytes: bytes.length };
  const part = await call(phone, 'rec-part-start', { assessment_id: lab, ...about, request_id: newId() });
  await put(phone, part.upload_url, bytes, 'audio/wav');
  expect((await call(phone, 'rec-part-finish', { part_id: part.part_id })).ok).toBe(true);
}
async function sendLink(phone, lab, url) {
  expect((await call(phone, 'rec-link', { assessment_id: lab, url, request_id: newId() })).ok).toBe(true);
}

/* ── By hand ──────────────────────────────────────────────────── */

async function pressHandIn(phone) {
  await shown(phone, 'Hand In').click();
  await expect(shownHeading(phone)).toBeVisible(SLOW);
}
const shownHeading = phone =>
  phone.getByRole('heading', { name: 'Handed In', exact: true }).filter({ visible: true }).first();
async function writeAndHandIn({ phone, title, lab }) {
  await shown(card(phone, title), 'Hand In Work').click();
  await shown(phone, 'Write in FullVision').click();
  await phone.getByRole('textbox', { name: 'Your writing' }).pressSequentially(WORDS);
  const draft = () => ask(`select fv.writing_words(body) from fv.draft where assessment_id = ${quoted(lab)}`);
  await expect.poll(draft, SLOW).toBe(WORDS);
  await act(phone, 'writing-back').click();
  await pressHandIn(phone);
}
async function replaceWithPhoto({ phone, title }) {
  await phone.reload();
  await shown(card(phone, title), 'View or Change Work').click();
  await act(phone, 'send-replace').click();
  await act(phone, 'send-ask-yes').click();
  await expect(phone.locator('#sp-send-title')).toBeVisible();
  const { file } = await madeUpPage(phone);
  await phone.locator('input.sp-send-input:not([capture])').first().setInputFiles(file);
  await expect(phone.locator('[data-act="send-remove"]').first()).toBeAttached();
  await pressHandIn(phone);
}

/** What the teacher sees in the Grader, opened afresh: these, and nothing of the other kinds. */
async function teacherSees({ page, course, title }, { photos, words, link, parts }) {
  await page.goto(`/gradebook?course=${course}`);
  await openGrader(page, 'Ada Birch', title).catch(async error => {
    // A group's is under the group's name.
    if (!(await grader(page).count())) throw error;
  });
  const work = page.getByRole('region', { name: 'Student Work' });
  const pictures = work.getByRole('img', { name: /^Page \d+ of \d+$/ });
  await expect(pictures).toHaveCount(photos, SLOW);
  for (const each of await pictures.all())
    await expect.poll(() => each.evaluate(img => img.naturalWidth), SLOW).toBeGreaterThan(0);
  if (words) await expect(work).toContainText(words, SLOW);
  else await expect(work.locator('[data-sheet="writing"]')).toHaveCount(0);
  const web = work.getByRole('link', { name: 'Open in a New Tab' });
  if (link) await expect(web).toHaveAttribute('href', link);
  else await expect(web).toHaveCount(0);
  await expect(work.getByRole('button', { name: 'Play', exact: true })).toHaveCount(parts ? 1 : 0);
  for (const part of parts ?? []) await expect(work.getByRole('group', { name: 'Parts' })).toContainText(part);
}

test('a link beside writing: a photo handed in with Replace goes beside both, and the teacher sees all three', async ({
  page,
  database,
  browser,
}) => {
  test.setTimeout(150_000);
  const at = await start({ page, database, browser }, 'Rest Link', 'photos,writing,link');
  await writeAndHandIn(at);
  await sendLink(at.phone, at.lab, LINK);
  await teacherSees(at, { photos: 0, words: WORDS, link: LINK });
  await replaceWithPhoto(at);
  const [now, ...more] = await isIn(at.lab);
  expect([now.link, now.words, now.pages?.length, more]).toEqual([LINK, WORDS, 1, []]);
  await teacherSees(at, { photos: 1, words: WORDS, link: LINK });

  // Another link takes the first one's place, and taken back it leaves the rest in.
  const second = `${LINK}/${newId()}`;
  await sendLink(at.phone, at.lab, second);
  await teacherSees(at, { photos: 1, words: WORDS, link: second });
  expect((await call(at.phone, 'rec-unsend', { assessment_id: at.lab })).unsent).toBe(true);
  expect(await isIn(at.lab)).toEqual([{ ...now, link: null }]);
  await teacherSees(at, { photos: 1, words: WORDS });
  await at.phone.context().close();
});

test('a group’s recording: each of them replaces their photo, and the teacher still hears it and sees the new photos', async ({
  page,
  database,
  browser,
}) => {
  test.setTimeout(150_000);
  const at = await start({ page, database, browser }, 'Rest Group', 'photos,recording');
  const group = [await database.student('Ada'), await database.student('Ben')];
  await ask(`update fv.assessment set way = 'group', group_work = 'group', groups = ${quoted(JSON.stringify([group]))}
    where id = ${quoted(at.lab)}`);
  const bens = await openStudent(browser, database, { first: 'Ben', number: '9000002' });
  await at.phone.reload();
  await sent(at.phone, at.lab, 'send-start');
  await sent(bens, at.lab, 'send-start');
  await record(at.phone, at.lab, 'Intro');
  await record(bens, at.lab, 'Outro');
  expect((await call(at.phone, 'rec-send', { assessment_id: at.lab, request_id: newId() })).ok).toBe(true);
  const [ada, ben] = await isIn(at.lab);
  expect([ada.ms, ada.sound, ben.sound]).toEqual([18000, ['Intro', 'Outro'], null]);
  await teacherSees(at, { photos: 2, parts: ['Intro', 'Outro'] });

  const bensNew = await sent(bens, at.lab, 'replace');
  expect(await isIn(at.lab)).toEqual([ada, { ...ben, pages: [bensNew] }]);
  const adasNew = await sent(at.phone, at.lab, 'replace');
  expect(await isIn(at.lab)).toEqual([
    { ...ada, pages: [adasNew] },
    { ...ben, pages: [bensNew] },
  ]);
  await teacherSees(at, { photos: 2, parts: ['Intro', 'Outro'] });
  for (const phone of [at.phone, bens]) {
    const { parts } = await call(phone, 'rec', { assessment_id: at.lab });
    expect(parts.map(({ name }) => name)).toEqual(['Intro', 'Outro']);
    await phone.context().close();
  }
});

test('graded, or closed, while the new photo is on its way: it is refused, and the teacher still sees what was in', async ({
  page,
  database,
  browser,
}) => {
  test.setTimeout(150_000);
  const at = await start({ page, database, browser }, 'Rest Graded', 'photos,link');
  await sent(at.phone, at.lab, 'send-start');
  await sendLink(at.phone, at.lab, LINK);
  const before = await isIn(at.lab);
  const isBegun = () =>
    ask(`select fv.is_begun(student_id, assessment_id) from fv.handin where assessment_id = ${quoted(at.lab)} limit 1`);
  const graded = await sendPhoto(at.phone, at.lab, 'replace', async () => {
    await page.goto(`/gradebook?course=${at.course}`);
    await chooseCell(await cell(page, 'Ada Birch', at.title));
    await page.keyboard.type('7');
    await page.keyboard.press('Enter');
    await expect.poll(isBegun, SLOW).toBe('t');
  });
  expect(graded.said.error).toBe('grading_started');
  expect(await isIn(at.lab)).toEqual(before);
  await teacherSees(at, { photos: 1, link: LINK });
  await at.phone.context().close();

  const shut = await start({ page, database, browser }, 'Rest Closed', 'photos,link');
  await sent(shut.phone, shut.lab, 'send-start');
  await sendLink(shut.phone, shut.lab, LINK);
  const was = await isIn(shut.lab);
  await ask(`update fv.assessment set assigned = current_date - 9, due = current_date - 3, after_due = 'stop'
    where id = ${quoted(shut.lab)}`);
  expect((await sendPhoto(shut.phone, shut.lab, 'replace')).said.error).toBe('work_closed');
  expect(await isIn(shut.lab)).toEqual(was);
  await teacherSees(shut, { photos: 1, link: LINK });
  await shut.phone.context().close();
});
