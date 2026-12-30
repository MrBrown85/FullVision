// Work the phone app adds, read back from the database and the file storage: photos taken for a student, and a class scan
// split between students. Each page is in once, on the right student and in order; more pages go on the end, and Replace
// Them takes only the work the teacher was shown. Each test has a class of its own.
import { pagesPdf } from '../tests/fixtures/pdf-fixtures.mjs';
import { stored } from './files.js';
import { ask, quoted } from './local-database.js';
import { answerPage, expect, signOut, test as base } from './saves.js';
import { openUsualNext } from './usual-class.js';
import { IS_NEW, SERVER, STUDENT_PAGE, TEACHER } from './where.js';

const APP = `${STUDENT_PAGE}/teacher-mobile/index.html`;
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' };
const STUDENTS = [
  ['Nora', 'Pike'],
  ['Owen', 'Quinn'],
  ['Petra', 'Reed'],
  ['Sami', 'Tate'],
];

const test = base.extend({
  /** A class whose students can send photos, with one piece and nothing in. */
  place: async ({ database }, use, info) => {
    const name = `Phone ${info.title.slice(0, 20)} ${Date.now().toString(36)}`;
    const course = await database.call('create_course', { p_name: name, p_grade_level: '8' });
    const work = { p_course_id: course, p_title: 'Leaf Lab', p_score_mode: 'points', p_max_points: 10 };
    const lab = await database.call('create_assessment', work);
    const ids = {};
    for (const [p_first_name, p_last_name] of STUDENTS) {
      const named = { p_course_id: course, p_first_name, p_last_name };
      ids[p_first_name] = (await database.call('create_student_and_enroll', named)).enrollment_id;
    }
    await ask(
      IS_NEW
        ? `update fv.class set student_page = true, send_work = true where id = ${quoted(course)};
           update fv.assessment set takes = array['photos'] where id = ${quoted(lab)}`
        : `update course set student_page_enabled = true, send_work = true where id = ${quoted(course)};
           update assessment set students_send = 'photos' where id = ${quoted(lab)}`,
    );
    await use({ name, course, lab, ids });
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
    await page.locator('.m-tab-item[data-tab="grade"]').click();
    await page.locator('.m-seg-btn[data-val="all"]').click();
    await use(page);
    await signOut(page, info);
    await context.close();
  },
});

/** A photo's file. Its width tells it from every other. */
async function photo(page, width) {
  const address = await page.evaluate(wide => {
    const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: 200 });
    canvas.getContext('2d').fillRect(10, 10, 50, 50);
    return canvas.toDataURL('image/jpeg');
  }, width);
  return { name: 'IMG_0042.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(address.split(',')[1], 'base64') };
}

/** A scan of so many pages, page 1 narrower than a letter page is by 10 points, page 2 by 20 and so on. */
function scanOf(pages) {
  let page = 0;
  const text = Buffer.from(pagesPdf(pages)).toString('latin1');
  const buffer = Buffer.from(
    text.replace(/MediaBox \[0 0 612/g, () => `MediaBox [0 0 ${612 - 10 * (page += 1)}`),
    'latin1',
  );
  return { name: 'Block C 0832.pdf', mimeType: 'application/pdf', buffer };
}
/** Which page of the scan a picture is, by its shape. */
const pageOfScan = ({ width, height }) => Math.round((612 - (792 * width) / height) / 10);
const widthOf = ({ width }) => width;

/** What a student has in: whose it is, and who added each page, with what `tell` makes of the picture stored for it. A
    student's own page is only a row here. */
async function workOf(page, { lab, ids }, first, tell = widthOf) {
  const work = JSON.parse(
    await ask(`select coalesce(json_agg(json_build_object('state', s.state, 'by', s.sent_by, 'pages',
        (select coalesce(json_agg(json_build_array(f.added_by, f.path) order by f.page), '[]')
           from submission_file f where f.submission_id = s.id))), '[]')
      from submission s where enrollment_id = ${quoted(ids[first])} and assessment_id = ${quoted(lab)}`),
  );
  for (const each of work)
    for (const sheet of each.pages) {
      const bytes = stored(`student-photos/${sheet[1]}`);
      sheet[1] = bytes && tell(await sizeOf(page, bytes));
    }
  return work;
}
const sizeOf = (page, bytes) =>
  page.evaluate(async text => {
    const picture = new Blob([Uint8Array.from(atob(text), each => each.charCodeAt(0))]);
    const { width, height } = await createImageBitmap(picture);
    return { width, height };
  }, bytes.toString('base64'));
/** What everyone has in, by first name. */
async function everyone(page, place, tell) {
  const all = {};
  for (const [first] of STUDENTS) all[first] = await workOf(page, place, first, tell);
  return all;
}
const NOBODY = { Nora: [], Owen: [], Petra: [], Sami: [] };
const added = (...pages) => [{ state: 'sent', by: 'teacher', pages: pages.map(page => ['teacher', page]) }];
const SLOW = { timeout: 25_000 };

/** A student hands in one photo, in place of what they had. Only their own page can, so it is written straight in. */
async function handIn({ course, lab, ids }, first) {
  const who = quoted(ids[first]);
  await ask(`delete from submission where enrollment_id = ${who}`);
  const id = await ask(`select public._work_begin(${quoted(course)}, ${quoted(lab)}, ${who}, 'student', 'new', null,
    '[{"width": 90, "height": 60}]', null, null, false, null, gen_random_uuid())`);
  await ask(`update submission set state = 'sent', sent_at = now() where id = ${quoted(id)}`);
}
const THEIRS = ['student', null];

const camera = page => page.locator('#m-addwork');
const name = page => camera(page).locator('.m-addwork-name');
const press = (page, what) => camera(page).locator(`[data-aw="${what}"]`).click();
/** From the piece, its first student with nothing in. */
async function openAddWork(page, { lab }) {
  await page.locator(`#m-grade-list .m-tg-row[data-aid="${lab}"]`).click();
  await page.locator('.m-swiper-card [data-action="m-add-work"]').first().click();
  await expect(name(page)).toHaveText('Nora Pike');
}
async function take(page, ...widths) {
  const [files, taken] = [[], camera(page).locator('.m-addwork-taken')];
  const before = await taken.count();
  for (const width of widths) files.push(await photo(page, width));
  await camera(page).locator('.m-addwork-input').setInputFiles(files);
  await expect(taken).toHaveCount(before + widths.length);
}

test('photos taken for one student after another are in once each, in order, though the connection drops and answers are lost', async ({
  phone,
  place,
  saves,
}) => {
  // The first picture is cut off as it goes up. The answer to one start, and to one hand-in, is lost on its way back.
  let cut = 0;
  await phone.route('**/storage/v1/object/student-photos/**', route =>
    route.request().method() === 'POST' && ++cut === 1 ? route.abort('connectionreset') : route.fallback(),
  );
  const lost = new Set();
  saves.onSave = async ({ name: save, route, land }) => {
    const tell = await land();
    if (!/^(start|finish)_work_upload$/.test(save) || lost.has(save)) return tell();
    lost.add(save);
    return route.abort('connectionreset');
  };
  await openAddWork(phone, place);
  await take(phone, 310, 320);
  await take(phone, 330);
  await press(phone, 'save');
  await expect(name(phone)).toHaveText('Owen Quinn', SLOW);
  await take(phone, 340);
  await press(phone, 'save');
  await expect(name(phone)).toHaveText('Petra Reed', SLOW);
  await press(phone, 'close');
  await expect
    .poll(() => everyone(phone, place), SLOW)
    .toEqual({ ...NOBODY, Nora: added(310, 320, 330), Owen: added(340) });
  expect(lost.size).toBe(IS_NEW ? 1 : 2);
});

test('photos taken with no internet go up when the app is next open, each to its student', async ({ phone, place }) => {
  await openAddWork(phone, place);
  await phone.context().setOffline(true);
  await take(phone, 350, 360);
  await press(phone, 'save');
  await expect(name(phone)).toHaveText('Owen Quinn', SLOW);
  await take(phone, 370);
  await press(phone, 'close'); // Done saves what was taken
  await expect(camera(phone)).toHaveCount(0, SLOW);
  await phone.close();

  const again = await phone.context().newPage();
  await phone.context().setOffline(false);
  await again.goto(`${STUDENT_PAGE}/teacher-mobile/entry.js`); // a page to measure with, and not the app yet
  expect(await everyone(again, place)).toEqual(NOBODY);
  await again.goto(APP);
  await expect.poll(() => everyone(again, place), SLOW).toEqual({ ...NOBODY, Nora: added(350, 360), Owen: added(370) });
});

test('photos the server refuses stay on the screen, and are in once when they are saved again', async ({
  phone,
  place,
}) => {
  const [table, student] = IS_NEW ? ['fv.handin', 'student_id'] : ['public.submission', 'enrollment_id'];
  const refuse = `alter table ${table} drop constraint if exists refused_by_the_test`;
  await ask(
    `alter table ${table} add constraint refused_by_the_test check (${student} <> ${quoted(place.ids.Nora)}) not valid`,
  );
  try {
    await openAddWork(phone, place);
    await take(phone, 380, 390);
    await press(phone, 'save');
    await expect(camera(phone).locator('.m-addwork-msg')).toHaveText("The photos couldn't be kept. Try again.", SLOW);
    await expect(name(phone)).toHaveText('Nora Pike');
    expect(await everyone(phone, place)).toEqual(NOBODY);
  } finally {
    await ask(refuse);
  }
  await press(phone, 'save');
  await expect(name(phone)).toHaveText('Owen Quinn', SLOW);
  await expect.poll(() => everyone(phone, place), SLOW).toEqual({ ...NOBODY, Nora: added(380, 390) });
});

test('more pages go on the end of what a student sent meanwhile, and Replace Them takes only what the teacher was shown', async ({
  phone,
  place,
}) => {
  await openAddWork(phone, place);
  const sheet = camera(phone).locator('.m-addwork-conflict');
  const next = async (who, width) => {
    await expect(name(phone)).toHaveText(who, SLOW);
    await handIn(place, who.split(' ')[0]);
    await take(phone, width);
    await press(phone, 'save');
    await expect(sheet).toBeVisible(SLOW);
  };
  await next('Nora Pike', 410);
  await press(phone, 'add');
  await next('Owen Quinn', 420);
  await press(phone, 'replace');
  await next('Petra Reed', 430);
  // Petra hands in again while the teacher is asked.
  await handIn(place, 'Petra');
  const newer = await ask(`select id from submission where enrollment_id = ${quoted(place.ids.Petra)}`);
  await press(phone, 'replace');
  // It asks again, about the newer work.
  await expect(sheet.locator('[data-aw="replace"]')).toBeEnabled(SLOW);
  await press(phone, 'skip');
  await expect(name(phone)).toHaveText('Sami Tate');
  await expect
    .poll(() => everyone(phone, place), SLOW)
    .toEqual({
      Nora: [{ state: 'sent', by: 'student', pages: [THEIRS, ['teacher', 410]] }],
      Owen: added(420),
      Petra: [{ state: 'sent', by: 'student', pages: [THEIRS] }],
      Sami: [],
    });
  expect(await ask(`select id from submission where enrollment_id = ${quoted(place.ids.Petra)}`)).toBe(newer);
});

const syncDot = page => page.locator('.tb-sync-dot').first();
/** Photos saved for Nora while the connection is down, and turned down once the teacher has gone on. `meanwhile`: what makes
    the server refuse them. */
async function turnedDown(page, place, saves, widths, meanwhile) {
  let isCut = true;
  let answers = 0;
  saves.onSave = async ({ name: save, route, land }) => {
    if (save === 'handin here' && isCut) return route.abort('connectionreset').catch(() => {});
    const tell = await land();
    await tell();
    if (save === 'handin here') answers += 1;
  };
  await openAddWork(page, place);
  await take(page, ...widths);
  await press(page, 'save');
  await expect(name(page)).toHaveText('Owen Quinn', SLOW);
  await press(page, 'close');
  await expect(camera(page)).toHaveCount(0);
  await meanwhile();
  isCut = false;
  await expect.poll(() => answers, { timeout: 60_000 }).toBeGreaterThan(0);
  await expect(syncDot(page)).toHaveClass(/error/, SLOW);
}
/** Nora's card, on the Students tab: its row for photos this phone still has. */
async function keptRow(page) {
  await page.locator('.m-tab-item[data-tab="students"]').click();
  const card = page.locator('.m-scard').filter({ has: page.locator('.m-sc-name', { hasText: 'Nora Pike' }) });
  await expect(card.first()).toBeAttached();
  return card.locator('.m-scard-tograde-row', { hasText: 'Not added.' });
}
/** The card may be behind another in the stack: its row is pressed where it is. */
const openKept = async page => (await keptRow(page)).dispatchEvent('click');
const NORAS = { state: 'sent', by: 'student' };

test('photos turned down after the teacher has gone on are on their student’s card, stay through Skip, Cancel and a reload, and go in once as more pages', async ({
  phone,
  place,
  saves,
}) => {
  test.skip(!IS_NEW, 'The new layer only');
  await turnedDown(phone, place, saves, [610, 620], () => handIn(place, 'Nora'));
  const sheet = camera(phone).locator('.m-addwork-conflict');
  const isThere = async () => {
    await expect(await keptRow(phone)).toContainText('Not added. Work from Nora came in first.');
    await openKept(phone);
    await expect(camera(phone).locator('.m-addwork-taken')).toHaveCount(2, SLOW);
    await expect(sheet).toContainText('Nora already sent');
    await expect(sheet.locator('.m-addwork-msg')).toHaveText('Not added. Work from Nora came in first.');
  };
  await isThere();
  await press(phone, 'skip');
  await expect(camera(phone)).toHaveCount(0);
  await phone.reload();
  await isThere();
  await press(phone, 'close');
  await isThere();
  expect(await everyone(phone, place)).toEqual({ ...NOBODY, Nora: [{ ...NORAS, pages: [THEIRS] }] });

  await press(phone, 'add');
  await expect
    .poll(() => everyone(phone, place), SLOW)
    .toEqual({ ...NOBODY, Nora: [{ ...NORAS, pages: [THEIRS, ['teacher', 610], ['teacher', 620]] }] });
  await phone.goto(APP);
  await expect(syncDot(phone)).toHaveClass(/idle/, SLOW);
  await expect(await keptRow(phone)).toHaveCount(0);
});

test('photos turned down take the place of what came in first, once the teacher says Replace Them', async ({
  phone,
  place,
  saves,
}) => {
  test.skip(!IS_NEW, 'The new layer only');
  await turnedDown(phone, place, saves, [630], () => handIn(place, 'Nora'));
  await openKept(phone);
  await expect(camera(phone).locator('.m-addwork-taken')).toHaveCount(1, SLOW);
  await press(phone, 'replace');
  await expect.poll(() => everyone(phone, place), SLOW).toEqual({ ...NOBODY, Nora: added(630) });
  await phone.goto(APP);
  await expect(syncDot(phone)).toHaveClass(/idle/, SLOW);
  await expect(await keptRow(phone)).toHaveCount(0);
});

test('photos turned down with nothing in are back in the camera, and in once when they are saved again', async ({
  phone,
  place,
  saves,
}) => {
  test.skip(!IS_NEW, 'The new layer only');
  const drop = 'alter table fv.handin drop constraint if exists refused_by_the_test';
  try {
    await turnedDown(phone, place, saves, [640, 650], () =>
      ask(`${drop}; alter table fv.handin add constraint refused_by_the_test
        check (student_id <> ${quoted(place.ids.Nora)}) not valid`),
    );
  } finally {
    await ask(drop);
  }
  // From the grader's card with nothing in too, where the next student not in follows.
  await phone.reload();
  await phone.locator('.m-tab-item[data-tab="grade"]').click();
  await phone.locator('.m-seg-btn[data-val="all"]').click();
  await openAddWork(phone, place);
  await expect(camera(phone).locator('.m-addwork-taken')).toHaveCount(2, SLOW);
  await expect(camera(phone).locator('.m-addwork-msg')).toHaveText("Not added. The photos couldn't be saved.");
  await press(phone, 'save');
  await expect(name(phone)).toHaveText('Owen Quinn', SLOW);
  await expect(camera(phone).locator('.m-addwork-taken')).toHaveCount(0);
  await expect.poll(() => everyone(phone, place), SLOW).toEqual({ ...NOBODY, Nora: added(640, 650) });
  await phone.goto(APP);
  await expect(syncDot(phone)).toHaveClass(/idle/, SLOW);
  await expect(await keptRow(phone)).toHaveCount(0);
});

for (const how of ['before they reach the server', 'before the answer comes'])
  test(`photos turned down and added again are in once, though the app closes ${how}`, async ({
    phone,
    place,
    saves,
  }) => {
    test.skip(!IS_NEW, 'The new layer only');
    await turnedDown(phone, place, saves, [610, 620], () => handIn(place, 'Nora'));
    await openKept(phone);
    await expect(camera(phone).locator('.m-addwork-taken')).toHaveCount(2, SLOW);
    let sent = 0;
    saves.onSave = async ({ name: save, route, land }) => {
      if (how === 'before the answer comes') await land();
      else await route.abort('connectionreset').catch(() => {});
      if (save === 'file here') sent += 1;
    };
    await press(phone, 'add');
    await expect.poll(() => sent, SLOW).toBeGreaterThan(0);
    saves.onSave = null;
    await phone.reload();
    const once = { ...NOBODY, Nora: [{ ...NORAS, pages: [THEIRS, ['teacher', 610], ['teacher', 620]] }] };
    await expect.poll(() => everyone(phone, place), SLOW).toEqual(once);
    // Offered again, they would go in again.
    await expect(syncDot(phone)).toHaveClass(/idle/, SLOW);
    await expect(await keptRow(phone)).toHaveCount(0);
    expect(await everyone(phone, place)).toEqual(once);
  });

test('photos turned down a second time, at once, are still on the phone and are in once when they are saved again', async ({
  phone,
  place,
  saves,
}) => {
  test.skip(!IS_NEW, 'The new layer only');
  const drop = 'alter table fv.handin drop constraint if exists refused_by_the_test';
  const taken = camera(phone).locator('.m-addwork-taken');
  try {
    await turnedDown(phone, place, saves, [640, 650], () =>
      ask(`${drop}; alter table fv.handin add constraint refused_by_the_test
        check (student_id <> ${quoted(place.ids.Nora)}) not valid`),
    );
    await openKept(phone);
    await expect(taken).toHaveCount(2, SLOW);
    await press(phone, 'save');
    await expect(camera(phone).locator('[data-aw="save"]')).toBeEnabled(SLOW);
    await expect(camera(phone).locator('.m-addwork-msg')).not.toHaveText('');
    await expect(taken).toHaveCount(2);
    await phone.reload();
    await expect(await keptRow(phone)).toHaveCount(1);
    await openKept(phone);
    await expect(taken).toHaveCount(2, SLOW);
  } finally {
    await ask(drop);
  }
  await press(phone, 'save');
  await expect.poll(() => everyone(phone, place), SLOW).toEqual({ ...NOBODY, Nora: added(640, 650) });
  await phone.goto(APP);
  await expect(syncDot(phone)).toHaveClass(/idle/, SLOW);
  await expect(await keptRow(phone)).toHaveCount(0);
});

test('more pages for work that is turned down come back with it, and are in once', async ({ phone, place, saves }) => {
  test.skip(!IS_NEW, 'The new layer only');
  let isCut = true;
  saves.onSave = async ({ route, land }) => (isCut ? route.abort('connectionreset').catch(() => {}) : (await land())());
  await openAddWork(phone, place);
  await take(phone, 610, 620);
  await press(phone, 'save');
  await expect(name(phone)).toHaveText('Owen Quinn', SLOW);
  await press(phone, 'close');
  // As the class scan does, onto work the phone has still to send.
  await phone.evaluate(
    ([course, lab, nora]) => window.MAddWork.open(course, lab, nora, { then: 'grade' }),
    [place.course, place.lab, place.ids.Nora],
  );
  await take(phone, 630);
  await press(phone, 'save');
  await expect(camera(phone).locator('.m-addwork-conflict')).toBeVisible(SLOW);
  await press(phone, 'add');
  await expect(camera(phone)).toHaveCount(0, SLOW);
  await handIn(place, 'Nora');
  isCut = false;
  await expect(syncDot(phone)).toHaveClass(/error/, { timeout: 60_000 });
  await openKept(phone);
  await expect(camera(phone).locator('.m-addwork-taken')).toHaveCount(3, SLOW);
  await press(phone, 'add');
  const pages = [THEIRS, ['teacher', 610], ['teacher', 620], ['teacher', 630]];
  await expect.poll(() => everyone(phone, place), SLOW).toEqual({ ...NOBODY, Nora: [{ ...NORAS, pages }] });
  await phone.goto(APP);
  await expect(syncDot(phone)).toHaveClass(/idle/, SLOW);
  await expect(await keptRow(phone)).toHaveCount(0);
});

const splitter = page => page.locator('#m-splitscan');
/** From the piece's own menu, cut into pieces of so many pages. */
async function openScan(page, { lab }, pages, each) {
  await page.locator(`#m-grade-list .m-tg-more[data-aid="${lab}"]`).click();
  await page.getByRole('button', { name: /Split a Scan/ }).click();
  await splitter(page).locator('.m-ss-input').setInputFiles(scanOf(pages));
  await expect(splitter(page).locator('.m-ss-card').first()).toBeVisible(SLOW);
  const per = Number(await splitter(page).locator('.m-ss-per').innerText());
  for (let more = per; more < each; more += 1)
    await splitter(page).getByRole('button', { name: 'One more page per student' }).click();
  await expect(splitter(page).locator('.m-ss-card')).toHaveCount(pages / each);
}
async function nameThe(page, piece, who) {
  await splitter(page).locator(`#m-ss-name-${piece}`).fill(who);
  await splitter(page).locator(`#m-ss-name-${piece}`).press('Enter');
  await expect(splitter(page).locator(`#m-ss-name-${piece}`)).toHaveValue(who);
}
const choice = (page, { ids }, first, words) =>
  splitter(page).locator(`.m-ss-row[data-sid="${ids[first]}"]`).getByRole('button', { name: words }).click();

test('each student’s pages of a class scan are in once, in order, after a wrong name is put right', async ({
  phone,
  place,
  saves,
}) => {
  await handIn(place, 'Owen');
  await handIn(place, 'Petra');
  await phone.reload();
  let finishes = 0;
  saves.onSave = async ({ name: save, route, land }) => {
    const tell = await land();
    if (save === 'finish_work_upload' && ++finishes === 1) return route.abort('connectionreset');
    await tell();
  };
  await openScan(phone, place, 8, 2);
  await nameThe(phone, 0, 'Sami Tate');
  await nameThe(phone, 1, 'Owen Quinn');
  await nameThe(phone, 2, 'Petra Reed');
  await nameThe(phone, 0, 'Nora Pike');
  await splitter(phone).getByRole('button', { name: 'Check the 3 Pieces' }).click();
  await choice(phone, place, 'Petra', 'Replace Them');
  await splitter(phone).getByRole('button', { name: 'Add Work for 3 Students' }).click();
  await expect(splitter(phone).locator('.m-ss-done')).toHaveText('Work added for 3 students.', SLOW);
  await expect
    .poll(() => everyone(phone, place, pageOfScan), SLOW)
    .toEqual({
      Nora: added(1, 2),
      Owen: [{ state: 'sent', by: 'student', pages: [THEIRS, ['teacher', 3], ['teacher', 4]] }],
      Petra: added(5, 6),
      Sami: [],
    });
  await expect.poll(() => finishes, SLOW).toBeGreaterThan(3); // the one whose answer was lost, asked again
});

test('photos still waiting to go up stay, when a scan is split for the same student', async ({
  phone,
  place,
  saves,
}) => {
  test.skip(IS_NEW, 'Today’s server alone answers so late that a class is full');
  // The answer comes once the teacher has gone on: the class has no room. It stays full until later.
  let isFull = true;
  saves.onSave = async ({ name: save, route, land }) => {
    if (save !== 'start_work_upload' || !isFull) return (await land())();
    await new Promise(later => setTimeout(later, 9000));
    const headers = { 'access-control-allow-origin': '*' };
    return route.fulfill({ status: 200, headers, contentType: 'application/json', body: '{"result":"class_full"}' });
  };
  await openAddWork(phone, place);
  await take(phone, 440);
  await press(phone, 'save');
  await expect(name(phone)).toHaveText('Owen Quinn', SLOW);
  await press(phone, 'close');
  await expect.poll(() => saves.sent.filter(({ name: save }) => save === 'start_work_upload').length).toBe(1);
  await phone.waitForTimeout(2500); // the late answer
  await phone.locator('.m-nav-bar-back').click();
  await openScan(phone, place, 1, 1);
  await nameThe(phone, 0, 'Nora Pike');
  await splitter(phone).getByRole('button', { name: 'Check the 1 Piece' }).click();
  isFull = false;
  await splitter(phone).getByRole('button', { name: 'Add Work for 1 Student' }).click();
  await expect(splitter(phone).locator('.m-ss-row-note')).toBeVisible(SLOW);
  // A tap on the red dot tries again.
  await splitter(phone).locator('.m-ss-cancel').click();
  await splitter(phone).getByRole('button', { name: 'Leave', exact: true }).click();
  await phone.locator('[data-action="m-sync-dot"]').click();
  await expect.poll(() => everyone(phone, place), SLOW).toEqual({ ...NOBODY, Nora: added(440) });
});
