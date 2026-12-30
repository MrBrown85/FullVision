// The teacher's marks on the pages of a student's work, and Unsubmit, from the phone app's grading screen: each mark is
// stored once on its own page however the connection goes, a student sees them only once the work is returned, and
// Unsubmit takes back one student's work and no one else's. Each test has a class of its own, that returns grades When I
// Return Them.
import { ask, quoted } from './local-database.js';
import { answerPage, expect, signOut, test as base } from './saves.js';
import { openStudent } from './student.js';
import { openUsualNext } from './usual-class.js';
import { IS_NEW, SERVER, STUDENT_PAGE, TEACHER } from './where.js';

const APP = `${STUDENT_PAGE}/teacher-mobile/index.html`;
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' };
const STUDENTS = [
  ['Nora', 'Pike', '9100001', 2],
  ['Owen', 'Quinn', '9100002', 1],
];
const SLOW = { timeout: 25_000 };

const test = base.extend({
  /** A class with one piece, and photos in from both students: two pages of Nora's, one of Owen's. */
  place: async ({ database }, use, info) => {
    const name = `Phone ${info.title.slice(0, 20)} ${Date.now().toString(36)}`;
    const course = await database.call('create_course', { p_name: name, p_grade_level: '8' });
    const work = { p_course_id: course, p_title: 'Leaf Lab', p_score_mode: 'points', p_max_points: 10 };
    const lab = await database.call('create_assessment', work);
    const ids = {};
    for (const [p_first_name, p_last_name, p_student_number] of STUDENTS) {
      const named = { p_course_id: course, p_first_name, p_last_name, p_student_number };
      ids[p_first_name] = (await database.call('create_student_and_enroll', named)).enrollment_id;
    }
    await ask(
      IS_NEW
        ? `update fv.class set student_page = true, send_work = true, returns = 'on_return' where id = ${quoted(course)};
           update fv.assessment set takes = array['photos'] where id = ${quoted(lab)}`
        : `update course set student_page_enabled = true, send_work = true, return_grades = 'on_return'
            where id = ${quoted(course)};
           update assessment set students_send = 'photos' where id = ${quoted(lab)}`,
    );
    for (const [first, , , pages] of STUDENTS) await handIn({ course, lab }, ids[first], pages);
    await use({ name, course, lab, ids, student: async first => ids[first] });
    await openUsualNext(database);
  },
  /** The phone, signed in, on the class's Grade tab. */
  phone: async ({ browser, contextOptions, saves, place }, use, info) => {
    const context = await browser.newContext({ ...contextOptions, ...PHONE });
    const page = await context.newPage();
    await answerPage(page, saves);
    await page.goto(APP);
    await page.locator('#m-si-email').fill(TEACHER);
    await page.locator('#m-si-password').fill(SERVER.password);
    await page.locator('#m-si-submit').click();
    await page.locator('[data-action="m-class-switch"]').first().click();
    await page.locator('.m-class-row', { hasText: place.name }).click();
    await expect(page.locator('#m-app .m-tabbar-name').first()).toHaveText(place.name);
    await use(page);
    await signOut(page, info);
    await context.close();
  },
});

/** Only a student's own page can send photos, so theirs are written straight in, with no picture behind them. */
async function handIn({ course, lab }, student, pages) {
  const sheets = JSON.stringify(Array(pages).fill({ width: 300, height: 400 }));
  const id =
    await ask(`select public._work_begin(${quoted(course)}, ${quoted(lab)}, ${quoted(student)}, 'student', 'new',
    null, ${quoted(sheets)}, null, null, false, null, gen_random_uuid())`);
  await ask(`update submission set state = 'sent', sent_at = now() where id = ${quoted(id)}`);
}

/* ── What is stored ───────────────────────────────────────────── */

/** Every page of the class's work, "Nora 1", with the marks on it: a tick by where it is, a note by its words. */
async function marksIn({ ids }) {
  const marks = IS_NEW
    ? `select coalesce(jsonb_agg(m.put order by (m.put->>'place')::integer), '[]') from fv.markup m
        where m.file_id = f.id and m.gone_at is null`
    : `select coalesce((select m.working->'marks' from markup m where m.file_id = f.id), '[]')`;
  const rows = JSON.parse(
    await ask(`select coalesce(json_agg(json_build_array(s.enrollment_id, f.page, (${marks}))), '[]')
      from submission_file f join submission s on s.id = f.submission_id
      where s.enrollment_id in (${Object.values(ids).map(quoted).join(',')})`),
  );
  const nameOf = id => Object.entries(ids).find(([, each]) => each === id)[0];
  const tell = ({ type, text, x, y }) => (type === 'note' ? text : `${type} at ${x.toFixed(1)}, ${y.toFixed(1)}`);
  return Object.fromEntries(rows.map(([id, page, all]) => [`${nameOf(id)} ${page}`, all.map(tell)]));
}
/** The pages of work whose marks a request saves, by their files. The new layer sends both in one. */
function pagesMarkedBy(request) {
  const { p_file_id, p_changes = [] } = request.postDataJSON() ?? {};
  if (request.url().endsWith('/save_markup')) return [p_file_id];
  const edits = p_changes.flatMap(change => change.edits);
  return edits.filter(({ thing, part }) => thing === 'markup' && part === 'file').map(({ put }) => put);
}
const UNMARKED = { 'Nora 1': [], 'Nora 2': [], 'Owen 1': [] };

/* ── The phone's screens ──────────────────────────────────────── */

const card = (page, id) => page.locator(`.m-swiper-card[data-sid="${id}"]`);
const markUp = page => page.locator('#m-markup');
async function openCard(page, { lab, ids }, first) {
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await page.locator('.m-seg-btn[data-val="all"]').click();
  await page.locator(`#m-grade-list .m-tg-row[data-aid="${lab}"]`).click();
  await expect(page.locator('#m-screen-grade-swiper')).not.toHaveClass(/m-push-enter-active|m-screen-hidden/);
  await page.locator('#m-nav-bar-grade-swiper .m-nav-title-btn').click();
  await page.locator('#m-sheet-container .m-roster-row', { hasText: first }).click();
  await expect(card(page, ids[first])).toBeInViewport({ ratio: 0.9 });
}
/** Gives points, and stays on the card (Enter goes to the next student). */
async function score(page, id, points) {
  await card(page, id).locator('.m-pts-input').fill(points);
  await card(page, id).locator('.m-pts-input').blur();
}
/** Puts a mark on the page with a tool that takes one tap. */
async function tap(page, tool, across, down) {
  await markUp(page).locator(`[data-tool="${tool}"]`).click();
  const box = await markUp(page).locator('.m-markup-layer').boundingBox();
  await page.mouse.click(box.x + box.width * across, box.y + box.height * down);
}
async function write(page, words, across, down) {
  await tap(page, 'note', across, down);
  await markUp(page).locator('#m-markup-note').fill(words);
  await markUp(page).locator('[data-mk="note-save"]').click();
}
const openMarkUp = (page, id) => card(page, id).locator('[data-action="m-markup-open"]').click();
async function done(page) {
  await markUp(page).locator('[data-mk="done"]').click();
  await expect(markUp(page)).toHaveCount(0);
}

test('marks made with no internet, whose first answer is lost, are each stored once on their own page, and there again later', async ({
  phone,
  place,
  saves,
}) => {
  test.setTimeout(90_000);
  const words = `Label the veins ${Date.now().toString(36)}`;
  await openCard(phone, place, 'Nora');
  await phone.context().setOffline(true);
  await openMarkUp(phone, place.ids.Nora);
  await tap(phone, 'tick', 0.3, 0.2);
  await tap(phone, 'cross', 0.7, 0.8);
  await tap(phone, 'eraser', 0.7, 0.8); // a mark rubbed out before it is kept is never sent
  await markUp(phone).locator('[data-mk="next"]').click();
  await expect(markUp(phone).locator('.m-markup-sub')).toHaveText('Nora Pike · Page 2 of 2');
  await tap(phone, 'cross', 0.6, 0.7);
  await write(phone, words, 0.4, 0.5);
  await done(phone);
  expect(await marksIn(place)).toEqual(UNMARKED);
  await phone.close();

  // The first answer about each page is lost, once the marks on it are stored. Each request is known by the pages it
  // carries: others go at the same moment, and an answer of theirs lost in its place would prove nothing.
  const lost = new Set();
  const storedByThen = [];
  let timesAgain = 0;
  saves.onSave = async ({ route, land }) => {
    const pages = pagesMarkedBy(route.request());
    const tell = await land();
    if (pages.every(page => lost.has(page))) {
      timesAgain += pages.length;
      return tell();
    }
    pages.forEach(page => lost.add(page));
    storedByThen.push(await marksIn(place));
    return route.abort('connectionreset');
  };
  const again = await phone.context().newPage();
  await phone.context().setOffline(false);
  await again.goto(APP);
  const stored = { 'Nora 1': ['tick at 0.3, 0.2'], 'Nora 2': ['cross at 0.6, 0.7', words], 'Owen 1': [] };
  await expect.poll(() => storedByThen, SLOW).toContainEqual(stored); // both pages', with no word of it on the phone
  await expect(again.locator('#m-app .tb-sync-dot').first()).toHaveClass(/idle/, SLOW); // sent again, and answered
  expect(timesAgain).toBeGreaterThanOrEqual(2);
  expect(await marksIn(place)).toEqual(stored);

  await openCard(again, place, 'Nora');
  await openMarkUp(again, place.ids.Nora);
  await expect(markUp(again).locator('.m-markup-marks svg > g > *, .m-markup-marks svg > *')).not.toHaveCount(0);
  await markUp(again).locator('[data-mk="next"]').click();
  await expect(markUp(again).locator('.m-mk-note-text')).toHaveText(words);
  await done(again);
  expect(await marksIn(place)).toEqual(stored);
});

/** Opens a student's page again and their own work on it, and answers with the marks it was sent. */
async function marksSentTo(student) {
  await student.reload();
  await student.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
  const sent = student.waitForResponse(answer => answer.request().postData()?.includes('"route":"markup"'));
  await student.locator('.sp-ml-row').filter({ hasText: 'Leaf Lab' }).click();
  // The row opens the work itself until a grade is back; then it opens the grade, with a button for the work.
  const work = student.locator('[data-act="work"]').locator('visible=true').first();
  if (await Promise.race([sent.then(() => false), work.waitFor().then(() => true)])) await work.click();
  return (await sent).text();
}

test('a student sees the marks on their work once it is returned, not those made since, and never another student’s', async ({
  phone,
  place,
  browser,
}) => {
  test.setTimeout(120_000);
  const [first, later, owens] = ['Neat edges', 'Made since', 'For Owen'].map(each => `${each} ${Date.now()}`);
  const note = async (who, words, across) => {
    await openCard(phone, place, who);
    await openMarkUp(phone, place.ids[who]);
    await write(phone, words, across, 0.5);
    await done(phone);
    await expect.poll(async () => (await marksIn(place))[`${who} 1`], SLOW).toContain(words);
  };
  const leave = () => phone.locator('#m-nav-bar-grade-swiper .m-nav-bar-back').click();
  await note('Owen', owens, 0.3);
  await leave();
  await note('Nora', first, 0.3);
  await score(phone, place.ids.Nora, '7');
  const nora = await openStudent(browser, place, { first: 'Nora', number: '9100001' });
  expect(await marksSentTo(nora)).not.toContain(first);

  await phone.locator('[data-action="m-grade-return-next"]').click();
  await leave(); // the return is held for Undo until the teacher leaves the screen
  await expect.poll(() => marksSentTo(nora), SLOW).toContain(first);
  await note('Nora', later, 0.7);
  const after = await marksSentTo(nora);
  expect(after).toContain(first);
  expect(after).not.toContain(later);
  expect(after).not.toContain(owens);
});

test('Unsubmit takes back one student’s work, and leaves their mark and everyone else’s work', async ({
  phone,
  place,
  database,
}) => {
  const holds = { enrollment_id: place.ids.Nora, assessment_id: place.lab };
  const mark = async () => (await database.rows('score', holds)).map(({ value }) => Number(value));
  await openCard(phone, place, 'Nora');
  await score(phone, place.ids.Nora, '8');
  await expect.poll(mark).toEqual([8]);
  await phone.locator('[data-action="m-grade-more"]').locator('visible=true').click();
  await phone.locator('[data-action="m-work-unsubmit"]').click();
  await phone.locator('.m-confirm-ok').click();
  await expect.poll(() => marksIn(place), SLOW).toEqual({ 'Owen 1': [] });
  await expect(card(phone, place.ids.Nora)).toContainText('Nothing Handed In');
  expect(await mark()).toEqual([8]);
});
