import { test, expect } from '@playwright/test';
import { mockAuth } from './helpers.js';
import { CLASS, goOffline, goOnline, makeServer, seedClass, serveTo } from './newer-wins-server.js';

/* Two devices, one teacher: the newer change wins, whichever device reaches the server last (the server move,
   step 1; migrations/2026121601_newer_change_wins.sql).

   Before: the server kept whichever save arrived last, so a laptop that had been offline since the morning wrote
   its morning goal over the one typed on the desktop at noon. Now each save says how long ago its change was made,
   and the server keeps the newer change. A term rating settles part by part, so a comment typed on one device and a
   work habit ticked on the other both stay.

   Each device is its own browser context (its own storage and outbox), signed in with helpers.js mockAuth, on one
   server (e2e/newer-wins-server.js) that settles saves as the migration's functions do. Goals and the
   self-assessment are typed in the Learner Profile; the comment and the work habit are saved with upsertTermRating,
   which the Term Questionnaire calls. */

test.use({ viewport: { width: 1440, height: 900 } });

const CID = CLASS.cid;
const MAYA = CLASS.students[0].id;
const SEC = CLASS.sections[0];
const WORDS = 'I ask what would happen if we changed one thing.';
const COMMENT = '<p>Maya plans her labs with care.</p>';

async function device(browser, server) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await mockAuth(page);
  await seedClass(page);
  await serveTo(page, server);
  await page.goto('/dashboard');
  await openProfile(page);
  return { context, page, errors };
}
async function openProfile(page) {
  await page.waitForSelector('#dock-mount nav', { timeout: 15_000 });
  await page.evaluate(r => window.Router.navigate(r), '/student?id=' + MAYA + '&course=' + CID + '&tab=profile');
  await page.locator('.lp-layout').waitFor();
  await page.evaluate(() => document.querySelectorAll('details.gl-rest').forEach(d => (d.open = true)));
}
async function reopen(d) {
  await d.page.reload();
  await openProfile(d.page);
}
async function typeGoal(page, text) {
  await page.locator('[data-action="editGoal"][data-secid="' + SEC + '"]').click();
  await page.locator('#goal-input-' + SEC).fill(text);
  await page.keyboard.press('Enter');
  await expect(page.locator('#goal-text-' + SEC)).toHaveText(text);
}
const sentAll = page =>
  expect.poll(() => page.evaluate(() => window.v2Queue.stats().queued), { timeout: 30_000 }).toBe(0);
const rate = (page, data) =>
  page.evaluate(
    ([cid, sid, patch]) => {
      upsertTermRating(cid, sid, 'term-1', patch);
    },
    [CID, MAYA, data],
  );
const rating = page =>
  page.evaluate(
    ([cid, sid]) => {
      const r = getStudentTermRating(cid, sid, 'term-1') || {};
      return { narrative: r.narrative || '', workHabits: r.workHabits || 0 };
    },
    [CID, MAYA],
  );
// A moment between two changes, so "later" is later on the server's clock too.
const later = () => new Promise(r => setTimeout(r, 60));

test('the newer change wins on both devices, a comment and a habit both stay, and a new device shows the same', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const server = makeServer(CLASS);
  const a = await device(browser, server);
  const b = await device(browser, server);
  const goalOnServer = () => server.db.goals[MAYA][SEC].body;

  await test.step('A offline types a goal; B types the same goal later; A reconnects: both show B’s', async () => {
    await goOffline(a.page, a.context);
    await typeGoal(a.page, 'From the laptop, this morning.');
    await later();
    await typeGoal(b.page, 'From the desktop, at noon.');
    await sentAll(b.page);
    expect(goalOnServer()).toBe('From the desktop, at noon.');

    await goOnline(a.page, a.context);
    await sentAll(a.page);
    // A's save arrived last and was sent, but its change is the older one.
    expect(server.sent('upsert_goal').map(p => p.p_body)).toEqual([
      'From the desktop, at noon.',
      'From the laptop, this morning.',
    ]);
    expect(goalOnServer()).toBe('From the desktop, at noon.');
    await reopen(a);
    await reopen(b);
    await expect(a.page.locator('#goal-text-' + SEC)).toHaveText('From the desktop, at noon.');
    await expect(b.page.locator('#goal-text-' + SEC)).toHaveText('From the desktop, at noon.');
  });

  await test.step('the reverse: B types first, A offline types later and reconnects: both show A’s', async () => {
    await goOffline(a.page, a.context);
    await typeGoal(b.page, 'From the desktop, first.');
    await sentAll(b.page);
    await later();
    await typeGoal(a.page, 'From the laptop, after that.');
    await goOnline(a.page, a.context);
    await sentAll(a.page);
    expect(goalOnServer()).toBe('From the laptop, after that.');
    await reopen(a);
    await reopen(b);
    await expect(a.page.locator('#goal-text-' + SEC)).toHaveText('From the laptop, after that.');
    await expect(b.page.locator('#goal-text-' + SEC)).toHaveText('From the laptop, after that.');
  });

  await test.step('a term comment typed offline on A and a work habit ticked later on B both stay', async () => {
    await goOffline(a.page, a.context);
    await rate(a.page, { narrative: COMMENT });
    await later();
    await rate(b.page, { workHabits: 3 });
    await sentAll(b.page);
    await goOnline(a.page, a.context);
    await sentAll(a.page);
    expect(server.db.ratings[MAYA + '|1'].row).toMatchObject({ narrative_html: COMMENT, work_habits_rating: 3 });
    await reopen(a);
    await reopen(b);
    expect(await rating(a.page)).toEqual({ narrative: COMMENT, workHabits: 3 });
    expect(await rating(b.page)).toEqual({ narrative: COMMENT, workHabits: 3 });
  });

  await test.step('a self-assessment typed on A shows on B, in a class whose version has not moved', async () => {
    await a.page.locator('#lp-core [data-action="stuCoreEdit"]').first().click();
    const editor = a.page.locator('#lp-core .stu-core-edit');
    await editor.locator('.stu-core-pick').nth(2).click();
    await editor.locator('textarea').fill(WORDS);
    await editor.locator('[data-action="stuCoreSave"]').click();
    await expect(a.page.locator('#lp-core')).toContainText(WORDS);
    await sentAll(a.page);

    server.db.downloads.length = 0;
    await reopen(b);
    await expect(b.page.locator('#lp-core')).toContainText(WORDS);
    // B asked whether the class had changed, and it had not: the words came by their own read.
    expect(server.db.downloads).toEqual(['not modified']);
  });

  await test.step('a device with nothing on it signs in and shows the same', async () => {
    const c = await device(browser, server);
    await expect(c.page.locator('#goal-text-' + SEC)).toHaveText('From the laptop, after that.');
    await expect(c.page.locator('#lp-core')).toContainText(WORDS);
    expect(await rating(c.page)).toEqual({ narrative: COMMENT, workHabits: 3 });
    expect(c.errors).toEqual([]);
    await c.context.close();
  });

  expect(server.db.refused).toEqual([]);
  for (const d of [a, b]) {
    expect(await d.page.evaluate(() => window.v2Queue.deadLetter().length)).toBe(0);
    expect(d.errors).toEqual([]);
    await d.context.close();
  }
});
