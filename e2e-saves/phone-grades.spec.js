// Marks given on the phone app's grading screen, read back from the database: a level, a points score and a rubric level
// are each there once however the app is left, a group's mark is each member's, and a student sees a grade only once it is
// returned.
import { ask, quoted } from './local-database.js';
import { expect, test as base } from './saves.js';
import { answerPage, signOut } from './saves.js';
import { openStudent } from './student.js';
import { SERVER, STUDENT_PAGE, TEACHER } from './where.js';

const APP = `${STUDENT_PAGE}/teacher-mobile/index.html`;
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' };
const CLEO = { first: 'Cleo', number: '9000003' };
const POINTS = 'Points Quiz';
const LAB = 'Rubric Lab';

const test = base.extend({
  phone: async ({ browser, contextOptions, saves }, use, info) => {
    const context = await browser.newContext({ ...contextOptions, ...PHONE });
    const page = await context.newPage();
    await answerPage(page, saves);
    await page.goto(APP);
    await page.locator('#m-si-email').fill(TEACHER);
    await page.locator('#m-si-password').fill(SERVER.password);
    await page.locator('#m-si-submit').click();
    await expect(tab(page, 'grade')).toBeVisible();
    await use(page);
    await signOut(page, info);
    await context.close();
  },
  /** Makes a piece of work for one test, which goes when the test is over. Answers with its title and id. */
  makeWork: async ({ database }, use) => {
    const made = [];
    await use(async about => {
      const title = `Phone Work ${fresh()}`;
      const id = await database.call('create_assessment', { p_course_id: database.course, p_title: title, ...about });
      made.push(id);
      return { title, id };
    });
    for (const p_id of made) await database.call('delete_assessment', { p_id });
    for (const { id, deleted_at } of await database.call('list_deleted_assessments', { p_course_id: database.course }))
      if (made.includes(id)) await database.call('delete_assessment_forever', { p_id: id, p_deleted_at: deleted_at });
  },
});

const fresh = () => Date.now().toString(36);
const anyBut = (before, values) => {
  const left = values.filter(each => each !== before);
  return left[Math.floor(Math.random() * left.length)];
};

/* ── The phone's screens ──────────────────────────────────────── */

const tab = (page, name) => page.locator(`.m-tab-item[data-tab="${name}"]`);
const card = (page, id) => page.locator(`.m-swiper-card[data-sid="${id}"]`);
const level = (within, number) => within.locator(`.m-score-btn[data-score="${number}"]`);
const criterion = (within, id) => within.locator(`.m-crit-group[data-critid="${id}"]`);

/** Opens the app again, with what was made in the class since it was opened. */
async function openAgain(page) {
  await page.reload();
  await expect(tab(page, 'grade')).toBeVisible();
}
/** Opens a piece of work at a student's card. */
async function openCard(page, title, name, id) {
  await tab(page, 'grade').click();
  await page.locator('.m-seg-btn[data-val="all"]').click();
  await page.locator('#m-grade-list .m-tg-row', { hasText: title }).click();
  await expect(page.locator('#m-screen-grade-swiper')).not.toHaveClass(/m-push-enter-active|m-screen-hidden/);
  await page.locator('#m-nav-bar-grade-swiper .m-nav-title-btn').click();
  await page.locator('#m-sheet-container .m-roster-row', { hasText: name }).click();
  await expect(page.locator('#m-sheet-container .m-roster')).toHaveCount(0);
  await expect(card(page, id)).toBeInViewport({ ratio: 0.9 });
}
const goBack = async page => {
  await page.locator('#m-nav-bar-grade-swiper .m-nav-bar-back').click();
  await expect(page.locator('#m-screen-grade-swiper')).toHaveCount(0);
};
/** Taps the points box and types over what it holds. */
async function type(page, id, score) {
  await card(page, id).locator('.m-pts-input').tap();
  await page.keyboard.type(String(score));
}

/* ── What is stored ───────────────────────────────────────────── */

const criterionOf = async (database, name) => {
  const { rubric_id } = await database.only('assessment', { id: await database.work(LAB) });
  return (await database.only('criterion', { rubric_id, name })).id;
};

/** Ada's points on the quiz: what is there, a new score, and how many times it has changed. */
async function pointsOf(database) {
  const holds = { enrollment_id: await database.student('Ada'), assessment_id: await database.work(POINTS) };
  const read = async () => (await database.rows('score', holds)).map(({ value }) => Number(value));
  const changes = async () => (await database.rows('score_audit', holds)).length;
  const [before = null] = await read();
  return { id: holds.enrollment_id, read, before, changes, score: anyBut(before, [11, 12, 13, 14, 15, 16, 17, 18]) };
}

/** Ada's level for Method in the lab. */
async function methodOf(database) {
  const [enrollment_id, criterion_id] = [await database.student('Ada'), await criterionOf(database, 'Method')];
  const holds = { enrollment_id, assessment_id: await database.work(LAB), criterion_id };
  const read = async () => (await database.rows('rubric_score', holds)).map(({ value }) => Number(value));
  const [before = null] = await read();
  return { id: enrollment_id, criterion_id, read, before, given: anyBut(before, [1, 2, 3, 4]) };
}

/** Three marks for Ada, one of each kind, on three pieces of work. */
async function threeMarks(database, makeWork) {
  const { id: tag_id } = await database.only('tag', { label: 'Ask Questions' });
  const { title, id: assessment_id } = await makeWork({ p_tag_ids: [tag_id] });
  const [points, method] = [await pointsOf(database), await methodOf(database)];
  const given = anyBut(null, [1, 2, 3, 4]);
  const give = async page => {
    await openCard(page, POINTS, 'Ada Birch', points.id);
    await type(page, points.id, points.score);
    await page.keyboard.press('Enter');
    await goBack(page);
    await openCard(page, LAB, 'Ada Birch', points.id);
    await level(criterion(card(page, points.id), method.criterion_id), method.given).click();
    await goBack(page);
    await openCard(page, title, 'Ada Birch', points.id);
    await level(card(page, points.id), given).click();
  };
  /** Every row there is, so one stored twice shows. */
  const stored = async () => {
    const levels = await database.rows('tag_score', { enrollment_id: points.id, assessment_id, tag_id });
    return { points: await points.read(), criterion: await method.read(), level: levels.map(({ value }) => value) };
  };
  const all = { points: [points.score], criterion: [method.given], level: [given] };
  return { give, stored, all, title, points, method, given };
}

test('a level, a points score and a rubric level are each there once, and still there when the app is opened again', async ({
  phone,
  database,
  makeWork,
}) => {
  const { give, stored, all, title, points, method, given } = await threeMarks(database, makeWork);
  const before = await points.changes();
  await openAgain(phone);
  await give(phone);
  await expect.poll(stored).toEqual(all);
  await phone.close();

  const again = await phone.context().newPage();
  await again.goto(APP);
  await openCard(again, POINTS, 'Ada Birch', points.id);
  await expect(card(again, points.id).locator('.m-pts-input')).toHaveValue(String(points.score));
  await goBack(again);
  await openCard(again, LAB, 'Ada Birch', points.id);
  await expect(criterion(card(again, points.id), method.criterion_id)).toHaveAttribute('data-level', `${method.given}`);
  await goBack(again);
  await openCard(again, title, 'Ada Birch', points.id);
  await expect(level(card(again, points.id), given)).toHaveClass(/m-score-active/);
  expect(await stored()).toEqual(all);
  expect(await points.changes()).toBe(before + 1);
});

test('the same three given with no internet, and the app closed, are each there once when it is next open', async ({
  phone,
  database,
  makeWork,
}) => {
  const { give, stored, all, points } = await threeMarks(database, makeWork);
  const [before, changes] = [await stored(), await points.changes()];
  await openAgain(phone);
  await openCard(phone, POINTS, 'Ada Birch', points.id); // the class is on the phone
  await goBack(phone);
  await phone.context().setOffline(true);
  await give(phone);
  await phone.close();
  expect(await stored()).toEqual(before);

  const again = await phone.context().newPage();
  await phone.context().setOffline(false);
  await again.goto(APP);
  await expect.poll(stored, { timeout: 45_000 }).toEqual(all);
  expect(await points.changes()).toBe(changes + 1);
});

test('a score the server refuses is kept on the phone, and is there once when the app is next open', async ({
  phone,
  database,
  saves,
}) => {
  const { id, read, before, changes, score } = await pointsOf(database);
  const [was, count] = [await read(), await changes()];
  let refused = 0;
  saves.onSave = async ({ name, route, land }) => {
    if (name !== 'upsert_score') return (await land())();
    refused += 1;
    const headers = { 'access-control-allow-origin': '*' };
    await route.fulfill({ status: 400, headers, json: { code: 'P0001', message: 'Refused by the test' } });
  };
  await openCard(phone, POINTS, 'Ada Birch', id);
  await type(phone, id, score);
  await phone.keyboard.press('Enter');
  await expect.poll(() => refused).toBeGreaterThan(0);
  expect(await read(), `it was ${before}`).toEqual(was);
  saves.onSave = null;
  await phone.goto('about:blank');
  await phone.goto(APP);
  await expect.poll(read).toEqual([score]);
  expect(await changes()).toBe(count + 1);
});

test('a rubric level still on its way when the teacher leaves is there once', async ({ phone, database, saves }) => {
  const { id, criterion_id, read, given } = await methodOf(database);
  const was = await read();
  let isAsked = () => {};
  const asked = new Promise(resolve => (isAsked = resolve));
  saves.onSave = async ({ name, land }) => (name === 'upsert_rubric_score' ? isAsked() : (await land())());
  await openCard(phone, LAB, 'Ada Birch', id);
  await level(criterion(card(phone, id), criterion_id), given).click();
  await asked;
  await phone.goto('about:blank');
  expect(await read()).toEqual(was);
  saves.onSave = null;
  await phone.goto(APP);
  await expect.poll(read).toEqual([given]);
});

test('a score sent twice, its first answer lost, counts once', async ({ phone, database, saves }) => {
  const { id, read, changes, score } = await pointsOf(database);
  const before = await changes();
  let sent = 0;
  saves.onSave = async ({ name, route, land }) => {
    const tell = await land();
    if (name !== 'upsert_score') return tell();
    sent += 1;
    return sent === 1 ? route.abort('connectionreset') : tell();
  };
  await openCard(phone, POINTS, 'Ada Birch', id);
  await type(phone, id, score);
  await phone.keyboard.press('Enter');
  await expect.poll(() => sent, { timeout: 40_000 }).toBeGreaterThan(1);
  expect(await read()).toEqual([score]);
  expect(await changes()).toBe(before + 1);
});

test('a score typed and not entered is kept when the phone’s own Back leaves the screen', async ({
  phone,
  database,
}) => {
  const { id, read, score } = await pointsOf(database);
  await openCard(phone, POINTS, 'Ada Birch', id);
  await type(phone, id, score);
  await phone.goBack();
  await expect(phone.locator('#m-screen-grade-swiper')).toHaveCount(0);
  await expect.poll(read).toEqual([score]);
});

/* ── A group's work ───────────────────────────────────────────── */

/** Work three students do together: Method is the group's, and Question is each student's own. */
async function groupWork(database, makeWork) {
  const { rubric_id } = await database.only('assessment', { id: await database.work(LAB) });
  const [method, question] = [await criterionOf(database, 'Method'), await criterionOf(database, 'Question')];
  const ids = [await database.student('Ada'), await database.student('Ben'), await database.student('Cleo')];
  const { title, id } = await makeWork({ p_rubric_id: rubric_id });
  const p_config = { groups: [ids], eachStudent: [question] };
  await database.call('save_collab', { p_id: id, p_mode: 'groups', p_config });
  /** [level, comment] for Ada, Ben and Cleo. No row, or one with nothing in it, is []. */
  const on = async criterion_id => {
    const rows = await database.rows('rubric_score', { assessment_id: id, criterion_id });
    const held = rows.filter(({ value, comment }) => value !== null || comment);
    expect(held.length).toBe(new Set(held.map(row => row.enrollment_id)).size);
    return ids.map(one => {
      const row = held.find(({ enrollment_id }) => enrollment_id === one);
      return row ? [row.value === null ? null : Number(row.value), row.comment || null] : [];
    });
  };
  return { title, ids, method, question, onMethod: () => on(method), onQuestion: () => on(question) };
}
const group = page => page.locator('.m-swiper-card').first().locator('.m-gr-part').first();
const member = (page, id) => page.locator(`.m-gr-member[data-sid="${id}"]`);

/** Gives the group a 3 for Method, and Ben a 2 of his own for it. */
async function gradeBenApart(page, { title, ids, method, onMethod }) {
  await openAgain(page);
  await tab(page, 'grade').click();
  await page.locator('.m-seg-btn[data-val="all"]').click();
  await page.locator('#m-grade-list .m-tg-row', { hasText: title }).click();
  await level(criterion(group(page), method), 3).click();
  await expect.poll(onMethod).toEqual([
    [3, null],
    [3, null],
    [3, null],
  ]);
  await group(page).locator('.m-gr-more').click();
  await page.locator(`#m-sheet-container [data-action="m-gr-apart"][data-sid="${ids[1]}"]`).click();
  await level(criterion(member(page, ids[1]), method), 2).click();
  await expect.poll(async () => (await onMethod())[1]).toEqual([2, null]);
}

test('a group’s mark is stored for each member, and one member’s own mark stays theirs alone', async ({
  phone,
  database,
  makeWork,
}) => {
  const work = await groupWork(database, makeWork);
  await gradeBenApart(phone, work);
  // What each student is graded on is Ben's too.
  await level(criterion(member(phone, work.ids[1]), work.question), 4).click();
  await level(criterion(group(phone), work.method), 4).click();
  await expect.poll(work.onMethod).toEqual([
    [4, null],
    [2, null],
    [4, null],
  ]);
  await expect.poll(work.onQuestion).toEqual([[], [4, null], []]);
});

test('a comment on one member’s own row is stored for them and no one else', async ({ phone, database, makeWork }) => {
  const { title, ids, question } = await groupWork(database, makeWork);
  const words = `You found the turning point ${fresh()}`;
  await openAgain(phone);
  await tab(phone, 'grade').click();
  await phone.locator('.m-seg-btn[data-val="all"]').click();
  await phone.locator('#m-grade-list .m-tg-row', { hasText: title }).click();
  const row = criterion(member(phone, ids[1]), question);
  await row.locator('.m-crit-comment-btn').click();
  await row.locator('.m-crit-own-input').fill(words);
  await row.locator('.m-crit-own-input').blur();
  // Wherever else those words were kept, this would find them.
  const kept = () =>
    ask(`select string_agg(part || ' ' || student_id || ' ' || criterion_id, ', ') from fv.mark_part
          where words like ${quoted(`%${words}%`)}`);
  await expect.poll(kept).toBe(`own ${ids[1]} ${question}`);
});

test('Back to Group Grade gives a member the group’s mark and comment, and Undo gives back only what they had', async ({
  phone,
  database,
  makeWork,
}) => {
  const work = await groupWork(database, makeWork);
  const words = `For the three of you ${fresh()}`;
  await gradeBenApart(phone, work);
  await criterion(group(phone), work.method).locator('.m-crit-comment-btn').click();
  await criterion(group(phone), work.method).locator('.m-crit-comment').fill(words);
  await criterion(group(phone), work.method).locator('.m-crit-comment').blur();
  const apart = [
    [3, words],
    [2, null],
    [3, words],
  ];
  await expect.poll(work.onMethod).toEqual(apart);

  await criterion(member(phone, work.ids[1]), work.method).locator('.m-gr-more').click();
  await phone.locator('#m-sheet-container [data-action="m-gr-back"]').click();
  await phone.locator('.m-confirm-ok').click();
  await expect.poll(work.onMethod).toEqual([
    [3, words],
    [3, words],
    [3, words],
  ]);
  await phone.locator('[data-action="m-toast-undo"]').click();
  await expect.poll(work.onMethod).toEqual(apart);
});

/* ── What the student sees ────────────────────────────────────── */

/** Opens a student's page again, and answers with all that it was sent. */
async function pageSentTo(student) {
  const sent = student.waitForResponse(answer => answer.request().postData()?.includes('"route":"page"'));
  await student.reload();
  return (await sent).text();
}

test('a student sees a grade once it is returned, not what changes after, and nothing once it is taken back', async ({
  phone,
  database,
  browser,
}) => {
  test.setTimeout(90_000);
  const id = await database.student('Cleo');
  const holds = { enrollment_id: id, assessment_id: await database.work(LAB) };
  const [first, later] = [`Neat table ${fresh()}`, `Changed since ${fresh()}`];
  const method = await criterionOf(database, 'Method');
  const [before] = await database.rows('rubric_score', { ...holds, criterion_id: method });
  const comment = async words => {
    await card(phone, id).locator('.m-overall-comment').fill(words);
    await card(phone, id).locator('.m-overall-comment').blur();
    await expect.poll(async () => (await database.rows('score', holds))[0]?.comment).toBe(words);
  };
  await openCard(phone, LAB, 'Cleo Dale', id);
  await level(criterion(card(phone, id), method), anyBut(Number(before?.value), [1, 2, 3, 4])).click();
  await comment(first);
  const cleo = await openStudent(browser, database, CLEO);
  expect(await pageSentTo(cleo)).not.toContain(first);

  await phone.locator('[data-action="m-grade-return-next"]').click();
  await goBack(phone); // the return is held for Undo until the teacher leaves the screen
  await expect.poll(() => pageSentTo(cleo)).toContain(first);
  await cleo.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
  await cleo.locator('.sp-ml-row').filter({ hasText: LAB }).click();
  await expect(cleo.getByText(first).locator('visible=true')).toBeVisible();

  await openCard(phone, LAB, 'Cleo Dale', id);
  await comment(later);
  const still = await pageSentTo(cleo);
  expect(still).toContain(first);
  expect(still).not.toContain(later);
  await comment(first); // as it was returned
  await phone.locator('#m-grade-return').getByRole('button', { name: 'Take Back' }).click();
  await expect
    .poll(async () => (await database.rows('grade_return', holds))[0].taken_back_at, { timeout: 20_000 })
    .not.toBeNull();
  const after = await pageSentTo(cleo);
  expect(after).toContain(LAB); // the work itself is still on their list
  expect(after).not.toContain(first);
});
