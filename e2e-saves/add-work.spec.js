// Work a teacher adds for the class, read back from the database and the file storage. The rules are docs/plans/
// add-work-parity.md's, named by their lines. Each test has a class of its own, with a quiz out of 10.
import { stored } from './files.js';
import { ask, quoted } from './local-database.js';
import { expect, test } from './saves.js';
import { IS_NEW } from './where.js';

const row = (page, name) =>
  page.locator('[data-student]').filter({ has: page.getByRole('rowheader', { name, exact: true }) });
const add = page => page.getByRole('button', { name: /^Add Work for \d+ Students?$/ });

/** A class of these students, first and last name, each with a 7 and a comment on the quiz. */
async function classOf(database, name, students) {
  const course = await database.call('create_course', { p_name: name, p_grade_level: '8' });
  const work = { p_course_id: course, p_title: 'Leaf Lab', p_score_mode: 'points', p_max_points: 10 };
  const lab = await database.call('create_assessment', work);
  const ids = {};
  for (const [p_first_name, p_last_name] of students) {
    const named = { p_course_id: course, p_first_name, p_last_name };
    const { enrollment_id } = await database.call('create_student_and_enroll', named);
    ids[p_first_name] = enrollment_id;
    const cell = { p_enrollment_id: enrollment_id, p_assessment_id: lab };
    await database.call('upsert_score', { ...cell, p_value: 7 });
    await database.call('save_score_comment', { ...cell, p_comment: 'Kept words' });
  }
  return { course, lab, ids };
}

/** A photo's file. Its width tells it from every other. */
async function photo(page, name, width) {
  const address = await page.evaluate(wide => {
    const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: 200 });
    canvas.getContext('2d').fillRect(10, 10, 50, 50);
    return canvas.toDataURL('image/jpeg');
  }, width);
  return { name, mimeType: 'image/jpeg', buffer: Buffer.from(address.split(',')[1], 'base64') };
}

async function choose(page, opener, files) {
  const chooser = page.waitForEvent('filechooser');
  await opener.click();
  await (await chooser).setFiles(files);
}

/** What the student has handed in, with who added each page and how wide the picture stored for it is, and their mark. */
async function workOf(page, { lab, ids }, first) {
  const holds = `enrollment_id = ${quoted(ids[first])} and assessment_id = ${quoted(lab)}`;
  const work = JSON.parse(
    await ask(`select coalesce(json_agg(json_build_object('state', s.state, 'by', s.sent_by, 'paper', s.on_paper, 'pages',
        (select coalesce(json_agg(json_build_array(f.added_by, f.path) order by f.page), '[]')
           from submission_file f where f.submission_id = s.id))), '[]') from submission s where ${holds}`),
  );
  for (const each of work)
    for (const sheet of each.pages) {
      const bytes = stored(`student-photos/${sheet[1]}`);
      // A student's own page is only a row here.
      sheet[1] = bytes && (await widthOf(page, bytes));
    }
  const [mark] = JSON.parse(
    await ask(`select coalesce(json_agg(json_build_array(value, comment)), '[]') from score where ${holds}`),
  );
  return { work, mark };
}
const widthOf = (page, bytes) =>
  page.evaluate(async text => {
    const picture = new Blob([Uint8Array.from(atob(text), each => each.charCodeAt(0))]);
    return (await createImageBitmap(picture)).width;
  }, bytes.toString('base64'));

/** A student hands in one photo, in place of what they had. Only their own page can, so it is written straight in. */
const handIn = async ({ course, lab, ids }, first) => {
  const who = quoted(ids[first]);
  const page = quoted('[{"width": 90, "height": 60}]');
  await ask(`delete from submission where enrollment_id = ${who}`);
  const id = await ask(`select public._work_begin(${quoted(course)}, ${quoted(lab)}, ${who}, 'student', 'new', null,
    ${page}, null, null, false, null, gen_random_uuid())`);
  await ask(`update submission set state = 'sent', sent_at = now() where id = ${quoted(id)}`);
  return id;
};

const MARK = [7, 'Kept words'];
const saved = page => expect(page.getByRole('button', { name: 'All changes saved' })).toBeAttached({ timeout: 45_000 });
/** Opens the class, which this device hasn't heard of yet, then Add Work on its quiz. */
async function open(page, name, { course, lab }) {
  await page.goto('/gradebook');
  await page.getByRole('combobox', { name: 'Select course' }).selectOption({ label: name });
  await expect(page.getByRole('row').filter({ hasText: 'Kept' }).or(page.getByText('Leaf Lab')).first()).toBeVisible();
  await page.goto(`/add-work?course=${course}&assessment=${lab}`);
}

test('a pile of files goes to the students it names, its pages in order, once each though the connection drops (F11 R2 U3 U5)', async ({
  page,
  database,
  saves,
}) => {
  const place = await classOf(database, 'Add Work', [
    ['Nora', 'Pike'],
    ['Owen', 'Quinn'],
    ['Petra', 'Reed'],
    ['Sami', 'Tate'],
  ]);
  // The first picture is cut off as it goes up, and the answer to the first hand-in is lost on its way back.
  let cut = 0;
  await page.route('**/storage/v1/object/student-photos/**', route =>
    route.request().method() === 'POST' && ++cut === 1 ? route.abort('connectionreset') : route.fallback(),
  );
  let finishes = 0;
  saves.onSave = async ({ name, route: sent, land }) => {
    const tell = await land();
    if (name === 'finish_work_upload' && ++finishes === 1) return sent.abort('connectionreset');
    await tell();
  };
  await open(page, 'Add Work', place);
  const files = [
    ['Nora Pike 10.jpg', 310],
    ['Owen Quinn.jpg', 320],
    ['Nora Pike 2.jpg', 330],
  ];
  const made = [];
  for (const [name, width] of files) made.push(await photo(page, name, width));
  await choose(page, page.getByRole('button', { name: 'Choose Files…', exact: true }), made);
  await expect(row(page, 'Nora Pike').locator('[data-placed]')).toHaveCount(2);
  await expect(row(page, 'Owen Quinn').locator('[data-placed]')).toHaveCount(1);
  await row(page, 'Petra Reed').getByRole('button', { name: 'On Paper', exact: true }).click();
  await add(page).click();
  await expect.poll(() => finishes, { timeout: 45_000 }).toBeGreaterThan(2);
  // Petra's turn comes after the photos, so the page's own word that everyone is done.
  await expect(page.getByRole('heading', { name: 'Added Work for 2 Students' })).toBeVisible({ timeout: 45_000 });
  await saved(page);
  const sent = { state: 'sent', by: 'teacher', paper: false };
  const pages = (...widths) => widths.map(width => ['teacher', width]);
  expect(await workOf(page, place, 'Nora')).toEqual({ work: [{ ...sent, pages: pages(330, 310) }], mark: MARK });
  expect(await workOf(page, place, 'Owen')).toEqual({ work: [{ ...sent, pages: pages(320) }], mark: MARK });
  expect(await workOf(page, place, 'Petra')).toEqual({ work: [{ ...sent, paper: true, pages: [] }], mark: MARK });
  expect(await workOf(page, place, 'Sami')).toEqual({ work: [], mark: MARK });
});

test('more pages go on the end of what a student handed in, and Replace Them takes only the work the teacher saw (D1 D7 V7)', async ({
  page,
  database,
}) => {
  const place = await classOf(database, 'Add to Work', [
    ['Tomas', 'Usher'],
    ['Uma', 'Vance'],
    ['Viktor', 'Webb'],
  ]);
  for (const first of ['Tomas', 'Uma', 'Viktor']) await handIn(place, first);
  await open(page, 'Add to Work', place);
  let width = 410;
  for (const [who, choice] of [
    ['Tomas Usher', 'Add as More Pages'],
    ['Uma Vance', 'Replace Them'],
    ['Viktor Webb', 'Replace Them'],
  ]) {
    const own = row(page, who);
    await expect(own).toContainText('1 Photo');
    await choose(page, own.getByRole('button', { name: /^Choose files for / }), [
      await photo(page, 'page.jpg', (width += 10)),
    ]);
    await own.getByRole('button', { name: choice, exact: true }).click();
  }
  await add(page).click();
  // Viktor hands in again while the page asks if the teacher is sure.
  const yes = page.getByRole('button', { name: 'Replace Photos', exact: true });
  await expect(yes).toBeVisible();
  const newer = await handIn(place, 'Viktor');
  await yes.click();
  // Over either way: his were not added, or all three were. What his row says before its own turn can be gone too soon to see.
  const asked = row(page, 'Viktor Webb').getByText('Not added. Work from Viktor came in first.');
  await expect(asked.or(page.getByRole('heading', { name: 'Added Work for 3 Students' }))).toBeVisible({
    timeout: 30_000,
  });
  await saved(page);
  const sent = { state: 'sent', paper: false };
  expect(await workOf(page, place, 'Tomas')).toEqual({
    work: [
      {
        ...sent,
        by: 'student',
        pages: [
          ['student', null],
          ['teacher', 420],
        ],
      },
    ],
    mark: MARK,
  });
  expect(await workOf(page, place, 'Uma')).toEqual({
    work: [{ ...sent, by: 'teacher', pages: [['teacher', 430]] }],
    mark: MARK,
  });
  expect(await workOf(page, place, 'Viktor')).toEqual({
    work: [{ ...sent, by: 'student', pages: [['student', null]] }],
    mark: MARK,
  });
  expect(await ask(`select id from submission where enrollment_id = ${quoted(place.ids.Viktor)}`)).toBe(newer);
});

/** The photo as a phone takes it, saying where it was taken. */
function takenAt(place, { buffer, ...file }) {
  const note = Buffer.from(`Exif\0\0${place}`);
  const size = Buffer.alloc(2);
  size.writeUInt16BE(note.length + 2);
  const [start, rest] = [buffer.subarray(0, 2), buffer.subarray(2)];
  return { ...file, buffer: Buffer.concat([start, Buffer.from([0xff, 0xe1]), size, note, rest]) };
}

test('a photo is stored without the place it was taken', async ({ page, database }) => {
  const place = await classOf(database, 'Photo Taken at Home', [['Wilhelmina', 'Yates']]);
  await open(page, 'Photo Taken at Home', place);
  const home = `TAKEN-AT-HOME-${Date.now()}`;
  const file = takenAt(home, await photo(page, 'home.jpg', 510));
  expect(file.buffer.includes(home)).toBe(true);
  await choose(page, row(page, 'Wilhelmina Yates').getByRole('button', { name: /^Choose files for / }), [file]);
  await add(page).click();
  await saved(page);
  await expect.poll(async () => (await workOf(page, place, 'Wilhelmina')).work[0]?.pages).toEqual([['teacher', 510]]);
  const paths = await ask(`select string_agg(f.path, ' ') from submission_file f join submission s
    on s.id = f.submission_id where s.enrollment_id = ${quoted(place.ids.Wilhelmina)}`);
  const kept = paths.split(' ').map(path => stored(`student-photos/${path}`));
  expect(kept.map(bytes => bytes.includes(home))).toEqual([false]);
});

for (const how of ['goes to another page', 'closes the page'])
  test(`photos turned down after the teacher ${how} are back on their student, still there after a reload, and go in when added again`, async ({
    page,
    database,
    saves,
  }) => {
    test.skip(!IS_NEW, 'The new layer only');
    const isClosed = how === 'closes the page';
    const name = isClosed ? 'Turned Down, Closed' : 'Turned Down, Left';
    const place = await classOf(database, name, [
      ['Zora', 'Abbey'],
      ['Yusuf', 'Birch'],
    ]);
    await open(page, name, place);
    const own = row(page, 'Zora Abbey');
    await expect(own).toContainText('Nothing in');
    const made = [await photo(page, 'first.jpg', 610), await photo(page, 'second.jpg', 620)];
    await choose(page, own.getByRole('button', { name: /^Choose files for / }), made);
    await expect(own.locator('[data-placed]')).toHaveCount(2);

    // The connection drops, so the server has yet to answer when the teacher leaves. The student hands in first.
    let isCut = true;
    let isAnswered = false;
    saves.onSave = async ({ name: save, route: sent, land }) => {
      const isWork = save === 'handin here';
      if (isWork && isCut) return sent.abort('connectionreset').catch(() => {});
      await (
        await land()
      )();
      isAnswered ||= isWork;
    };
    await add(page).click();
    await expect(own).toContainText('Adding…');
    if (isClosed) await page.goto('about:blank');
    else {
      // The page can be left once it has stopped waiting for this answer.
      await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeEnabled();
      await page.getByRole('link', { name: 'Assignments' }).click();
      await expect(page).toHaveURL(/\/assignments/);
      await expect(own).toHaveCount(0);
    }
    await handIn(place, 'Zora');
    isCut = false;
    if (isClosed) await page.goto(`/gradebook?course=${place.course}`);
    await expect.poll(() => isAnswered, { timeout: 45_000 }).toBe(true);
    const problem = page.getByRole('button', { name: "Some changes couldn't be saved" });
    await expect(problem.first()).toBeAttached();
    const theirs = { state: 'sent', by: 'student', paper: false };
    expect((await workOf(page, place, 'Zora')).work).toEqual([{ ...theirs, pages: [['student', null]] }]);

    const isBack = async () => {
      await expect(own).toContainText('Not added. Work from Zora came in first.');
      await expect(own.locator('[data-placed]')).toContainText('2 Pages');
      await expect(row(page, 'Yusuf Birch').locator('[data-placed]')).toHaveCount(0);
    };
    const address = `/add-work?course=${place.course}&assessment=${place.lab}`;
    if (isClosed) await page.goto(address);
    else await page.goBack();
    await isBack();
    await page.reload();
    await isBack();
    await own.getByRole('button', { name: 'Add as More Pages', exact: true }).click();
    await add(page).click();
    await expect(page.getByRole('heading', { name: 'Added Work for 1 Student' })).toBeVisible({ timeout: 45_000 });
    await saved(page);
    const pages = [
      ['student', null],
      ['teacher', 610],
      ['teacher', 620],
    ];
    expect(await workOf(page, place, 'Zora')).toEqual({ work: [{ ...theirs, pages }], mark: MARK });
    expect(await workOf(page, place, 'Yusuf')).toEqual({ work: [], mark: MARK });
    // Added, they are not offered again.
    await page.goto(address);
    await expect(own).toContainText('3 Photos');
    await expect(own.locator('[data-placed]')).toHaveCount(0);
  });

test('photos turned down and added again are in once, though the page closes before the answer comes', async ({
  page,
  database,
  saves,
}) => {
  test.skip(!IS_NEW, 'The new layer only');
  const place = await classOf(database, 'Turned Down, Added, Closed', [['Zora', 'Abbey']]);
  await open(page, 'Turned Down, Added, Closed', place);
  const own = row(page, 'Zora Abbey');
  await expect(own).toContainText('Nothing in');
  const made = [await photo(page, 'first.jpg', 610), await photo(page, 'second.jpg', 620)];
  await choose(page, own.getByRole('button', { name: /^Choose files for / }), made);
  await expect(own.locator('[data-placed]')).toHaveCount(2);
  let isCut = true;
  saves.onSave = async ({ name: save, route: sent, land }) =>
    save === 'handin here' && isCut ? sent.abort('connectionreset').catch(() => {}) : (await land())();
  await add(page).click();
  await expect(own).toContainText('Adding…');
  await page.goto('about:blank');
  await handIn(place, 'Zora');
  isCut = false;
  await page.goto(`/gradebook?course=${place.course}`);
  const problem = page.getByRole('button', { name: "Some changes couldn't be saved" });
  await expect(problem.first()).toBeAttached({ timeout: 45_000 });
  const address = `/add-work?course=${place.course}&assessment=${place.lab}`;
  await page.goto(address);
  await expect(own).toContainText('Not added. Work from Zora came in first.', { timeout: 45_000 });

  await own.getByRole('button', { name: 'Add as More Pages', exact: true }).click();
  let landed = 0;
  saves.onSave = async ({ name: save, land }) => {
    await land();
    if (save === 'file here') landed += 1;
  };
  await add(page).click();
  await expect.poll(() => landed, { timeout: 45_000 }).toBeGreaterThan(0);
  saves.onSave = null;
  await page.reload();
  const pages = [
    ['student', null],
    ['teacher', 610],
    ['teacher', 620],
  ];
  await expect.poll(async () => (await workOf(page, place, 'Zora')).work[0]?.pages, { timeout: 45_000 }).toEqual(pages);
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeAttached();
  await expect(own).toContainText('3 Photos');
  // Offered again, they would go in again.
  await expect(own.locator('[data-placed]')).toHaveCount(0);
});
