// Writing a student handed in, once they press Replace Photos or Withdraw: their words are never lost to it. The student's
// page and the server's function are the real ones, on a local database (student.js). The new layer only.
import { openGrader } from '../e2e/new-grader.js';
import { madeUpPage } from '../e2e/student-photo.js';
import { ask, quoted } from './local-database.js';
import { expect, test } from './saves.js';
import { openStudent } from './student.js';
import { IS_NEW, SERVER } from './where.js';

test.skip(!IS_NEW, 'The new layer only');

const OLD = 'The bean plant leaned toward the window for nine days.';
const SLOW = { timeout: 30_000 };

const shown = (on, name) => on.getByRole('button', { name, exact: true }).filter({ visible: true });
const card = (phone, title) => phone.getByRole('article', { name: title });
const act = (phone, what) => phone.locator(`[data-act="${what}"]:visible`).first();
const sheet = phone => phone.getByRole('textbox', { name: 'Your writing' });
/** Its words, a line to a paragraph. */
const lines = async phone => (await sheet(phone).innerText()).split('\n').filter(line => line.trim());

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

/** The words in now, and how many photos. */
const isIn = async lab => {
  const rows =
    await ask(`select coalesce(json_agg(json_build_array(case when h.writing is not null then fv.writing_words(h.writing) end,
      (select count(*) from fv.file f where f.handin_id = h.id and f.gone_at is null))), '[]')
    from fv.handin h where h.assessment_id = ${quoted(lab)} and h.gone_at is null`);
  return JSON.parse(rows);
};
const draftOf = lab => ask(`select fv.writing_words(body) from fv.draft where assessment_id = ${quoted(lab)}`);

async function pressHandIn(phone) {
  await shown(phone, 'Hand In').click();
  await expect(
    phone.getByRole('heading', { name: 'Handed In', exact: true }).filter({ visible: true }).first(),
  ).toBeVisible(SLOW);
}

async function write({ phone, title, lab }, words) {
  await shown(card(phone, title), 'Hand In Work').click();
  await shown(phone, 'Write in FullVision').click();
  await sheet(phone).pressSequentially(words);
  await expect.poll(() => draftOf(lab), SLOW).toBe(words);
  await act(phone, 'writing-back').click();
}
/** Hands these words in, and opens the page again. */
async function handIn(at, words) {
  await write(at, words);
  await pressHandIn(at.phone);
  expect(await isIn(at.lab)).toEqual([[words, 0]]);
  await at.phone.reload();
}
const handInOld = at => handIn(at, OLD);
async function addPhoto(phone) {
  const { file } = await madeUpPage(phone);
  await phone.locator('input.sp-send-input:not([capture])').first().setInputFiles(file);
  await expect(phone.locator('[data-act="send-remove"]').first()).toBeAttached();
}

/** The card's own Replace Photos and Withdraw. */
async function openCard({ phone, title }) {
  await shown(card(phone, title), 'View or Change Work').click();
  await expect(act(phone, 'send-replace')).toBeVisible();
}
async function pressReplace(at) {
  await openCard(at);
  await act(at.phone, 'send-replace').click();
  await act(at.phone, 'send-ask-yes').click();
  await expect(at.phone.locator('#sp-send-title')).toBeVisible();
}
async function pressWithdraw(at) {
  await openCard(at);
  await act(at.phone, 'send-unsend').click();
  await act(at.phone, 'send-ask-yes').click();
  await expect(shown(card(at.phone, at.title), 'Hand In Work')).toBeVisible(SLOW);
  expect(await isIn(at.lab)).toEqual([]);
}
async function openWriting(phone) {
  await expect(shown(phone, 'Edit Your Writing')).toBeVisible();
  await shown(phone, 'Edit Your Writing').click();
}

/** What today's page left behind before Replace opened with the writing: a draft with none of it. */
async function strayDraft({ phone, lab }, text) {
  const body = { v: 1, blocks: text ? [{ t: 'p', c: [{ x: text }] }] : [] };
  const saved = await phone.evaluate(
    ([assessment_id, words]) =>
      window.StudentPage.askClass('writing-save', { assessment_id, body: words, base_rev: 0 }),
    [lab, body],
  );
  expect(saved.ok).toBe(true);
  await savedBefore(lab);
}
/** Its draft dated to before the page put the writing above such drafts (STARTED_EMPTY_UNTIL, s/writing-drafts.ts). */
const savedBefore = lab =>
  ask(`update fv.draft set saved_at = '2026-12-30T12:00:00-08:00' where assessment_id = ${quoted(lab)}`);

/** What the teacher reads on the student's work. */
async function teacherReads({ page, course, title }, ...said) {
  await page.goto(`/gradebook?course=${course}`);
  await openGrader(page, 'Ada Birch', title);
  for (const words of said) await expect(page.getByRole('region', { name: 'Student Work' })).toContainText(words, SLOW);
}

test('Replace opens with the writing that was handed in, and the teacher reads it with what was added', async ({
  page,
  database,
  browser,
}) => {
  const at = await start({ page, database, browser }, 'Bean Added To', 'photos,writing');
  await handInOld(at);
  await pressReplace(at);
  await openWriting(at.phone);
  expect(await lines(at.phone)).toEqual([OLD]);
  await sheet(at.phone).press('End');
  await at.phone.keyboard.type(' Then it stopped.');
  const both = `${OLD} Then it stopped.`;
  await expect.poll(() => draftOf(at.lab), SLOW).toBe(both);
  await act(at.phone, 'writing-back').click();
  await pressHandIn(at.phone);
  expect(await isIn(at.lab)).toEqual([[both, 0]]);
  await teacherReads(at, both);
  await at.phone.context().close();
});

test('a photo handed in with Replace goes beside the writing, not in place of it', async ({
  page,
  database,
  browser,
}) => {
  const at = await start({ page, database, browser }, 'Bean and a Photo', 'photos,writing');
  await handInOld(at);
  await pressReplace(at);
  await addPhoto(at.phone);
  await expect(at.phone.locator('.sp-wr-card')).toContainText(OLD);
  await expect(shown(at.phone, 'Hand In')).toBeEnabled();
  await pressHandIn(at.phone);
  await expect.poll(() => isIn(at.lab), SLOW).toEqual([[OLD, 1]]);
  await teacherReads(at, OLD);
  await at.phone.context().close();
});

test('a draft that came from the writing handed in never gets it a second time', async ({
  page,
  database,
  browser,
}) => {
  const at = await start({ page, database, browser }, 'Bean Edited', 'photos,writing');
  await handInOld(at);
  await pressReplace(at);
  await openWriting(at.phone);
  await sheet(at.phone).press('End');
  for (let letter = 0; letter < 'nine days.'.length; letter += 1) await at.phone.keyboard.press('Backspace');
  await at.phone.keyboard.type('ten days.');
  const edited = OLD.replace('nine', 'ten');
  await expect.poll(() => draftOf(at.lab), SLOW).toBe(edited);
  await savedBefore(at.lab);
  await at.phone.reload();
  await pressReplace(at);
  await openWriting(at.phone);
  expect(await lines(at.phone)).toEqual([edited]);
  await act(at.phone, 'writing-back').click();
  await pressHandIn(at.phone);
  expect(await isIn(at.lab)).toEqual([[edited, 0]]);
  await at.phone.context().close();
});

test('a word changed in a short draft doesn’t bring the old line back', async ({ page, database, browser }) => {
  const at = await start({ page, database, browser }, 'Bean Short', 'photos,writing');
  await handIn(at, 'Beans need light.');
  await pressReplace(at);
  await openWriting(at.phone);
  await sheet(at.phone).press('End');
  for (let letter = 0; letter < 'light.'.length; letter += 1) await at.phone.keyboard.press('Backspace');
  await at.phone.keyboard.type('water.');
  await expect.poll(() => draftOf(at.lab), SLOW).toBe('Beans need water.');
  await savedBefore(at.lab);
  await at.phone.reload();
  await pressReplace(at);
  await openWriting(at.phone);
  expect(await lines(at.phone)).toEqual(['Beans need water.']);
  await at.phone.context().close();
});

for (const way of ['Hand In Work', 'Replace'])
  test(`${way} with no internet: the page closed and opened again hands in the writing with the photo`, async ({
    page,
    database,
    browser,
  }) => {
    const at = await start({ page, database, browser }, `Bean Closed ${way}`, 'photos,writing');
    if (way === 'Replace') {
      await handInOld(at);
      await pressReplace(at);
    } else await write(at, OLD);
    await addPhoto(at.phone);
    await expect(at.phone.locator('.sp-wr-card')).toContainText(OLD);
    await at.phone.context().setOffline(true);
    await shown(at.phone, 'Hand In').click();
    await expect(shown(at.phone, 'Try Again')).toBeVisible(SLOW);
    // The page is closed while there is no internet, and opened once there is.
    const again = await at.phone.context().newPage();
    await at.phone.close();
    await again.context().setOffline(false);
    await again.goto('/s/');
    await expect.poll(() => isIn(at.lab), SLOW).toEqual([[OLD, 1]]);
    await again.context().close();
  });

test('two devices: a photo from a page opened before the writing was in goes beside the writing', async ({
  page,
  database,
  browser,
}) => {
  const at = await start({ page, database, browser }, 'Bean Behind', 'photos,writing');
  await shown(card(at.phone, at.title), 'Hand In Work').click();
  await addPhoto(at.phone);
  await pressHandIn(at.phone);
  await at.phone.reload();
  await openCard(at);
  const other = { ...at, phone: await at.phone.context().newPage() };
  await other.phone.goto('/s/');
  await pressReplace(other);
  await shown(other.phone, 'Write in FullVision').click();
  await sheet(other.phone).pressSequentially(OLD);
  await expect.poll(() => draftOf(at.lab), SLOW).toBe(OLD);
  await act(other.phone, 'writing-back').click();
  await pressHandIn(other.phone);
  expect(await isIn(at.lab)).toEqual([[OLD, 0]]);
  await act(at.phone, 'send-replace').click();
  await act(at.phone, 'send-ask-yes').click();
  await addPhoto(at.phone);
  await pressHandIn(at.phone);
  await expect.poll(() => isIn(at.lab), SLOW).toEqual([[OLD, 1]]);
  await at.phone.context().close();
});

test('Withdraw gives the writing back above a draft with none of it left', async ({ page, database, browser }) => {
  const at = await start({ page, database, browser }, 'Bean Emptied', 'photos,writing');
  await handInOld(at);
  await pressReplace(at);
  await openWriting(at.phone);
  await sheet(at.phone).press('ControlOrMeta+a');
  await at.phone.keyboard.type('x');
  await expect.poll(() => draftOf(at.lab), SLOW).toBe('x');
  await ask(`update fv.draft set saved_at = '2027-03-01T12:00:00-08:00' where assessment_id = ${quoted(at.lab)}`);
  await at.phone.reload();
  await pressWithdraw(at);
  expect(await draftOf(at.lab)).toBe(`${OLD}\nx`);
  await at.phone.context().close();
});

test('writing taken out on Replace stays out when a photo goes in', async ({ page, database, browser }) => {
  const at = await start({ page, database, browser }, 'Bean Taken Out', 'photos,writing');
  await handInOld(at);
  await pressReplace(at);
  await openWriting(at.phone);
  await sheet(at.phone).press('ControlOrMeta+a');
  await at.phone.keyboard.press('Backspace');
  await expect.poll(() => draftOf(at.lab), SLOW).toBe('');
  await savedBefore(at.lab);
  await act(at.phone, 'writing-back').click();
  await addPhoto(at.phone);
  await expect(at.phone.locator('.sp-wr-card')).toHaveCount(0);
  await pressHandIn(at.phone);
  await expect.poll(() => isIn(at.lab), SLOW).toEqual([[null, 1]]);
  await at.phone.context().close();
});

test('Replace opened, nothing changed, then Hand In: the same writing is in, once', async ({
  page,
  database,
  browser,
}) => {
  const at = await start({ page, database, browser }, 'Bean Unchanged', 'photos,writing');
  await handInOld(at);
  await pressReplace(at);
  await expect(at.phone.locator('.sp-wr-card')).toContainText(OLD);
  await pressHandIn(at.phone);
  expect(await isIn(at.lab)).toEqual([[OLD, 0]]);
  await teacherReads(at, OLD);
  await at.phone.context().close();
});

test('two devices: what one handed in stays when the other, still on Replace, hands in after it', async ({
  page,
  database,
  browser,
}) => {
  const at = await start({ page, database, browser }, 'Bean on Two', 'photos,writing');
  await handInOld(at);
  await pressReplace(at);
  await expect(at.phone.locator('.sp-wr-card')).toContainText(OLD);
  // A second page on the same card: a second card would stop the first.
  const other = { ...at, phone: await at.phone.context().newPage() };
  await other.phone.goto('/s/');
  await pressReplace(other);
  await openWriting(other.phone);
  await sheet(other.phone).press('End');
  await other.phone.keyboard.type(' Then it stopped.');
  const newer = `${OLD} Then it stopped.`;
  await expect.poll(() => draftOf(at.lab), SLOW).toBe(newer);
  await act(other.phone, 'writing-back').click();
  await pressHandIn(other.phone);
  await shown(at.phone, 'Hand In').click();
  await expect(at.phone.getByText('Your writing was changed on another device.')).toBeVisible();
  expect(await isIn(at.lab)).toEqual([[newer, 0]]);
  await expect(at.phone.locator('.sp-wr-card')).toContainText(newer);
  await pressHandIn(at.phone);
  expect(await isIn(at.lab)).toEqual([[newer, 0]]);
  await at.phone.context().close();
});

test('with no internet as Replace opens, nothing can be handed in until the writing is there', async ({
  page,
  database,
  browser,
}) => {
  const at = await start({ page, database, browser }, 'Bean Offline', 'photos,writing');
  await handInOld(at);
  await openCard(at);
  const cut = SERVER.url + '/functions/**';
  const refuse = route => route.abort('internetdisconnected');
  await at.phone.context().route(cut, refuse);
  await act(at.phone, 'send-replace').click();
  await act(at.phone, 'send-ask-yes').click();
  await addPhoto(at.phone);
  await expect(at.phone.getByText('The writing did not load.')).toBeVisible();
  await expect(shown(at.phone, 'Hand In')).toBeDisabled();
  await at.phone.context().unroute(cut, refuse);
  await expect(at.phone.locator('.sp-wr-card')).toContainText(OLD, SLOW);
  await pressHandIn(at.phone);
  await expect.poll(() => isIn(at.lab), SLOW).toEqual([[OLD, 1]]);
  await at.phone.context().close();
});

for (const [what, text, kept] of [
  ['one letter', 'x', [OLD, 'x']],
  ['nothing in it', '', [OLD]],
])
  for (const way of ['Replace', 'Withdraw'])
    test(`${way} keeps the writing beside a draft begun before with ${what}`, async ({ page, database, browser }) => {
      const at = await start({ page, database, browser }, `Bean ${way} ${what}`, 'photos,writing');
      await handInOld(at);
      await strayDraft(at, text);
      if (way === 'Replace') await pressReplace(at);
      else {
        await pressWithdraw(at);
        await shown(card(at.phone, at.title), 'Hand In Work').click();
      }
      await openWriting(at.phone);
      expect(await lines(at.phone)).toEqual(kept);
      await act(at.phone, 'writing-back').click();
      await pressHandIn(at.phone);
      expect(await isIn(at.lab)).toEqual([[kept.join('\n'), 0]]);
      await at.phone.context().close();
    });
