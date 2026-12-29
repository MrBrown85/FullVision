// Return from the phone app's lists: To Return on the Grade tab, for a whole class, and To Return on a student's card. Each
// gives the grades it says it will, once, and no other's. Read back from the database. Today's database only, until the
// phone app is built on the new layer.
import { expect, test as base } from './saves.js';
import { answerPage, signOut } from './saves.js';
import { openStudent } from './student.js';
import { IS_NEW, SERVER, STUDENT_PAGE, TEACHER } from './where.js';

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' };
const CLASS = ['Ada', 'Ben', 'Cleo', 'Dev'];

/** The teacher's phone, signed in, on one tab. What it has is what the database had as it opened. */
async function openPhone(page, tab) {
  await page.goto(`${STUDENT_PAGE}/teacher-mobile/index.html`);
  await page.locator('#m-si-email').fill(TEACHER);
  await page.locator('#m-si-password').fill(SERVER.password);
  await page.locator('#m-si-submit').click();
  await page.locator(`.m-tab-item[data-tab="${tab}"]`).click();
}

const test = base.extend({
  phone: async ({ browser, contextOptions, saves }, use, info) => {
    const context = await browser.newContext({ ...contextOptions, ...PHONE });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    await answerPage(page, saves);
    await use({ page, open: tab => openPhone(page, tab) });
    await signOut(page, info);
    await context.close();
  },
});
test.skip(IS_NEW, 'Today’s database only');

/** New work out of 20, with these scores on it, none of them returned. */
async function makeWork(database, title, scores) {
  const work = await database.call('create_assessment', {
    ...{ p_course_id: database.course, p_title: `${title} ${Date.now().toString(36)}` },
    ...{ p_score_mode: 'points', p_max_points: 20 },
  });
  for (const [first, p_value] of Object.entries(scores))
    await database.call('upsert_score', { ...(await cell(database, first, work)), p_value });
  return work;
}
const cell = async (database, first, work) => ({
  p_enrollment_id: await database.student(first),
  p_assessment_id: work,
});

/** Whose grade on it is returned, one for each time it is kept. */
async function returned(database, work) {
  const who = Object.fromEntries(await Promise.all(CLASS.map(async first => [await database.student(first), first])));
  const rows = await database.rows('grade_return', { assessment_id: work });
  return rows
    .filter(row => row.returned_at && !row.taken_back_at)
    .map(row => who[row.enrollment_id])
    .sort();
}

const row = (page, work) => page.locator(`.m-to-return-row[data-aid="${work}"]`);

/** To Return's button for a piece of work, and Yes to what it asks. */
async function returnAll(page, work, says) {
  await page.locator('.m-seg-btn[data-val="toreturn"]').click();
  await row(page, work).locator('.m-return-btn').click();
  await page.getByRole('button', { name: says, exact: true }).click();
}

test('Return from the Grade tab’s list gives every grade that waits on that work, and no one marked Missing', async ({
  phone,
  database,
}) => {
  const work = await makeWork(database, 'Return Quiz', { Ada: 7, Ben: 15, Dev: 14 });
  await database.call('set_score_status', { ...(await cell(database, 'Ada', work)), p_status: 'NS' });
  const other = await makeWork(database, 'Not Yet Quiz', { Ben: 11 });
  await phone.open('grade');
  await returnAll(phone.page, work, 'Return 2 Graded');
  // One is sent at a time, in the class's order, so Ada's would be in before these.
  await expect.poll(() => returned(database, work)).toEqual(['Ben', 'Dev']);
  expect(await returned(database, other)).toEqual([]);
});

test('Return from a student’s card gives their pair’s grade to both, and to no one else', async ({
  phone,
  database,
}) => {
  const work = await makeWork(database, 'Pair Talk', { Ada: 12, Ben: 9, Cleo: 12 });
  const pair = [await database.student('Ada'), await database.student('Cleo')];
  await database.call('save_collab', { p_id: work, p_mode: 'pairs', p_config: { pairs: [pair] } });
  await phone.open('students');
  await phone.page.locator(`[data-action="m-card-return"][data-aid="${work}"][data-sid="${pair[0]}"]`).click();
  await phone.page.getByRole('button', { name: 'Return 2 Graded', exact: true }).click();
  // Ben is between them in the class, so his would be in before Cleo's.
  await expect.poll(() => returned(database, work)).toEqual(['Ada', 'Cleo']);
});

const button = (within, name) => within.getByRole('button', { name, exact: true });

/** The teacher makes a quiz of one written question, and two students take it. */
async function takenQuiz({ page, database, browser }) {
  const title = `Bulb Quiz ${Date.now().toString(36)}`;
  await page.goto(`/assignments/new?course=${database.course}&quiz=1`);
  await page.getByLabel('Assignment Title').fill(title);
  await page.getByRole('combobox', { name: /Category/ }).selectOption({ label: 'Class Work' });
  await button(page, 'Points').click();
  const first = page.getByRole('group', { name: 'Question 1', exact: true });
  await first.getByRole('textbox', { name: 'Question', exact: true }).fill('What pushes current around a circuit?');
  await first.getByRole('textbox', { name: 'Choice A' }).fill('Voltage');
  await first.getByRole('textbox', { name: 'Choice B' }).fill('Resistance');
  await first.getByRole('radio', { name: 'Right answer: Voltage' }).click();
  await button(page.getByRole('group', { name: 'Add Question' }), 'Text').click();
  const second = page.getByRole('group', { name: 'Question 2', exact: true });
  await second.getByRole('textbox', { name: 'Question', exact: true }).fill('Explain why the bulb dims.');
  await button(page, 'Create Assessment').click();
  await expect.poll(() => database.rows('assessment', { title })).toHaveLength(1);
  for (const [name, number] of [
    ['Ada', '9000001'],
    ['Ben', '9000002'],
  ]) {
    const student = await openStudent(browser, database, { first: name, number });
    await student.locator('[data-segment="upcoming"]').click();
    const piece = student.locator('.sp-piece').filter({ hasText: title }).locator('visible=true');
    await piece.locator('[data-act="quiz-open"]').first().click();
    const answer = words => student.locator('.sp-quiz-q').filter({ hasText: words });
    await answer('What pushes current').getByText('Voltage', { exact: true }).click();
    await answer('Explain why').locator('textarea').fill('Less current gets through.');
    await student.locator('[data-act="quiz-send-ask"]').click();
    await student.locator('[data-act="quiz-send"]').click();
    await expect(student.locator('#sp-quiz-sent')).toBeVisible();
    await student.context().close();
  }
  return (await database.only('assessment', { title })).id;
}

test('a quiz returned from the list leaves out a student whose answer is still to assess', async ({
  page,
  phone,
  database,
  browser,
}) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(15_000);
  const work = await takenQuiz({ page, database, browser });
  await page.goto(`/quizzes?course=${database.course}&open=${work}`);
  await page.getByRole('list', { name: 'Students' }).getByRole('button', { name: /^Ben/ }).click();
  await page.getByRole('button', { name: 'Assess Question 2' }).click();
  await page.keyboard.type('1');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: /^Confirm \d+ Student/ }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: /^Confirm/ })
    .click();
  // Ada, whose Return would go first, has words to be given, and an answer nobody has assessed.
  await database.call('save_score_comment', { ...(await cell(database, 'Ada', work)), p_comment: 'See me first.' });
  await expect.poll(() => database.rows('score', { assessment_id: work })).toHaveLength(2);
  await phone.open('grade');
  await returnAll(phone.page, work, 'Return 1 Graded');
  await expect.poll(() => returned(database, work)).toEqual(['Ben']);
});
