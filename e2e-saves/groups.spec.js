// Work students do in groups they make themselves, from both ends: a teacher's assignment asks for groups, one student
// starts one and is given a code, and classmates join with it on their own phones. Then the teacher says yes and one
// score is everyone's; or the group records a podcast, a part each, and the teacher hears it, scores it and returns it.
// Every step goes through one real database, so what one side saves is what the other side is shown.
import { chromiumArgs } from '../e2e/chromium-args.js';
import { cell, chooseCell, comment, grader, scoreBox } from '../e2e/new-grader.js';
import { expect, test } from './saves.js';
import { openStudent } from './student.js';

const ADA = { first: 'Ada', number: '9000001' };
const BEN = { first: 'Ben', number: '9000002' };
const CLEO = { first: 'Cleo', number: '9000003' };

const OVERALL = 'Two clear voices.';

test.use({
  launchOptions: {
    args: chromiumArgs([
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ]),
  },
});

const button = (within, name) => within.getByRole('button', { name, exact: true });
const flip = async (page, name, isOn) => {
  const one = page.getByRole('switch', { name });
  await expect(one).toBeVisible();
  if ((await one.isChecked()) !== isOn) await one.press('Space');
  await expect(one).toBeChecked({ checked: isOn });
};
const partOf = phone => phone.locator('.sp-rec-row[data-part]');

/** Pictures of each step, for whoever ran it. */
function camera(info) {
  let at = 0;
  return async (of, name) => {
    await of.waitForTimeout(400);
    await of.screenshot({ path: info.outputPath(`${++at}-${name}.png`) });
  };
}

/** The teacher makes work for groups that students make themselves. */
async function makeWork(page, database, title, { needsYes, most, kind }) {
  await page.goto(`/class-settings?course=${database.course}`);
  await page.getByRole('tab', { name: 'Student Page' }).click();
  await flip(page, 'Send Work', true);
  await page.goto(`/assignments/new?course=${database.course}`);
  await page.getByLabel('Assignment Title').fill(title);
  await page.getByRole('combobox', { name: /Category/ }).selectOption({ label: 'Class Work' });
  await button(page, 'Points').click();
  await button(page, 'Group').click();
  await button(page.getByRole('group', { name: 'Do Students Send You Their Work?' }), 'Yes').click();
  if (kind) await page.getByRole('group', { name: 'What Can They Send?' }).getByText(kind, { exact: true }).click();
  await flip(page, 'Students Make Their Own Groups', true);
  await flip(page, 'With My Permission', needsYes);
  await page.getByLabel('How Many in a Group?').fill(most);
}

/** Opens the work's Hand In screen on a phone, from their list. */
async function openPiece(phone, title) {
  await phone.reload();
  await phone.locator('[data-segment="upcoming"]').click();
  const piece = phone.locator('.sp-piece').filter({ hasText: title }).locator('visible=true');
  await piece.locator('[data-act="send-open"], [data-act="rc-open"]').first().click();
}

/** Starts a group, and answers with its code. */
async function startGroup(phone) {
  await button(phone, 'Create Group').click();
  const said = await phone.getByRole('img', { name: /^Code / }).getAttribute('aria-label');
  return said.replace('Code ', '').replaceAll(' ', '');
}

async function join(phone, code) {
  await phone.locator('#sp-tm-code').fill(code);
  await phone.locator('#sp-tm-join').click();
}

/** What each of the three has been given on it. */
async function scoresOn(database, title) {
  const found = [];
  for (const { first } of [ADA, BEN, CLEO]) {
    const holds = { enrollment_id: await database.student(first), assessment_id: await database.work(title) };
    found.push((await database.rows('score', holds)).map(({ value }) => Number(value)));
  }
  return found;
}

test('students make a group with a code, the teacher approves it, and one score is the whole group’s', async ({
  page,
  database,
  browser,
}, info) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  const picture = camera(info);
  const title = `Bridge Project ${Date.now().toString(36)}`;
  await makeWork(page, database, title, { needsYes: true, most: '2' });
  await picture(page, 'form');
  await button(page, 'Create Assessment').click();
  await expect.poll(() => database.rows('assessment', { title })).toHaveLength(1);
  const [ada, ben, cleo] = [
    await openStudent(browser, database, ADA),
    await openStudent(browser, database, BEN),
    await openStudent(browser, database, CLEO),
  ];

  await openPiece(ada, title);
  const code = await startGroup(ada);
  await picture(ada, 'ada-code');
  await openPiece(cleo, title);
  await button(cleo, 'Join Group').click();
  await join(cleo, code === 'BBBB' ? 'CCCC' : 'BBBB');
  await expect(cleo.getByRole('alert')).toBeVisible();
  await openPiece(ben, title);
  await button(ben, 'Join Group').click();
  await join(ben, code);
  await expect(ben.getByRole('region', { name: 'In your group' })).toContainText('Ada');
  await expect(ben.getByText('Waiting for Teacher Approval')).toBeVisible();
  await picture(ben, 'ben-joined');
  await join(cleo, code);
  await expect(cleo.getByRole('alert')).toHaveText('This group is full.');

  // It says so on the closed card, with no pointer over it.
  await page.goto(`/assignments?course=${database.course}`);
  const waiting = button(page.getByRole('article', { name: title }), '1 Group Asking');
  await expect(waiting).toBeVisible();
  await picture(page, 'card');
  await waiting.click();
  const asking = page.getByRole('dialog', { name: /Asking to Work Together$/ });
  await button(asking.getByRole('listitem', { name: 'Ada Birch, Ben Cedar' }), 'OK').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await openPiece(ben, title);
  await ben.locator('[data-act="team-open"]').click();
  await expect(ben.getByRole('region', { name: 'In your group' })).toContainText('Ada');
  await expect(ben.getByText('Waiting for Teacher Approval')).toHaveCount(0);
  await picture(ben, 'ben-approved');

  await page.goto(`/gradebook?course=${database.course}`);
  await chooseCell(await cell(page, 'Ada Birch', title));
  await page.keyboard.type('87');
  await page.keyboard.press('Enter');
  await expect.poll(() => scoresOn(database, title)).toEqual([[87], [87], []]);
  await page.reload();
  await expect(await cell(page, 'Ben Cedar', title)).toContainText('87');
  await expect(await cell(page, 'Cleo Dale', title)).not.toContainText('87');
});

/** Opens a phone's page again, and answers with all that it was sent. */
async function pageSentTo(phone) {
  const sent = phone.waitForResponse(answer => answer.request().postData()?.includes('"route":"page"'));
  await phone.reload();
  return (await sent).text();
}

/** Records a part of about two seconds, and keeps it. `count` is how many there are then. */
async function record(phone, from, count) {
  await from.click();
  // The safety copy, in case the phone dies as it records.
  const copy = phone.waitForResponse(answer => answer.request().postData()?.includes('"route":"rec-take-start"'));
  await button(phone, 'Start Recording').click();
  await expect(phone.locator('[data-rtime]')).toHaveText(/0:0[2-9]/);
  await button(phone, 'Stop and save this part').click();
  await expect(phone.getByRole('heading', { name: 'Listen Back' })).toBeVisible();
  await button(phone, 'Keep Part').click();
  expect(await (await copy).json()).toMatchObject({ ok: true });
  await expect(partOf(phone)).toHaveCount(count);
  await expect(phone.locator('.sp-rec-foot, main').getByText(/Uploading/)).toHaveCount(0);
}

test('a group records a podcast, a part each, and the teacher hears it, scores it and returns it to them', async ({
  page,
  database,
  browser,
}, info) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(10_000);
  const picture = camera(info);
  const title = `Podcast ${Date.now().toString(36)}`;
  await makeWork(page, database, title, { needsYes: false, most: '3', kind: 'Recording' });
  await picture(page, 'form');
  await button(page, 'Create Assessment').click();
  await expect.poll(() => database.rows('assessment', { title })).toHaveLength(1);
  const [ada, ben] = [await openStudent(browser, database, ADA), await openStudent(browser, database, BEN)];

  await openPiece(ada, title);
  await picture(ada, 'ada-choose');
  const code = await startGroup(ada);
  await picture(ada, 'ada-code');
  await record(ada, ada.locator('[data-act="rec-start"]'), 1);
  await picture(ada, 'ada-part');
  await openPiece(ben, title);
  await button(ben, 'Join Group').click();
  await join(ben, code);
  await picture(ben, 'ben-joined');
  await openPiece(ben, title);
  await picture(ben, 'ben-opens');
  await expect(partOf(ben)).toHaveCount(1);
  await record(ben, button(ben, 'Record Another Part'), 2);
  await picture(ben, 'ben-part');
  await ben.getByRole('button', { name: /^Hand In Recording/ }).click();
  await expect(ben.getByRole('heading', { name: 'Handed In' })).toBeVisible();

  await page.goto(`/gradebook?course=${database.course}`);
  await (await cell(page, 'Ada Birch', title)).click();
  const work = grader(page).getByRole('region', { name: 'Student Work' });
  await expect(work).toContainText(/Part 1 · 0:0\d\s*Ada Birch/);
  await expect(work).toContainText(/Part 2 · 0:0\d\s*Ben Cedar/);
  // Played to its last second, through both parts.
  await button(work, 'Play').click();
  await expect(work).toContainText(/0:0([4-9]) \/ 0:0\1/);
  await scoreBox(page).fill('87');
  await comment(page).fill(OVERALL);
  await picture(page, 'graded');
  await expect.poll(() => scoresOn(database, title)).toEqual([[87], [87], []]);
  await button(grader(page), 'Return & Next').click();

  // Each of the group reads it. A classmate's phone is not even sent it.
  for (const phone of [ada, ben]) {
    await expect.poll(() => pageSentTo(phone)).toContain(OVERALL);
    await phone.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
    await phone.locator('.sp-ml-row').filter({ hasText: title }).click();
    await expect(phone.getByText(OVERALL).locator('visible=true')).toBeVisible();
    await picture(phone, 'returned');
  }
  const cleo = await openStudent(browser, database, CLEO);
  expect(await pageSentTo(cleo)).not.toContain(OVERALL);
  await openPiece(cleo, title);
  await expect(button(cleo, 'Record Here')).toBeVisible();
  await expect(partOf(cleo)).toHaveCount(0);
});
