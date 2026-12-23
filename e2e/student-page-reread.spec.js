import { test, expect } from '@playwright/test';
import { PHONE, TODAY, serve, routes } from './student-card-fake.js';
import { fakeStudentSubmit, sampleCard } from '../tests/helpers/fake-student-submit.js';

/* The student's page read again when they look back (s/page-reread.ts; Colin, Dec 4 2026;
   docs/decisions/2026-12-04-student-page-reads-again.md): coming back to the browser tab, or pressing Assignments or
   My Learning, asks for the page again once what is on screen is older than 20 seconds, and draws it where the
   student is. A real card against the fake function; the 20 seconds is lowered to 0 where a test needs a read. */

test.use(PHONE);

const NEW_ID = '6f1c2d3e-4b5a-4c6d-8e7f-90a1b2c3d4e5';

/* What the teacher did meanwhile: posted Volcano Model (due in three days) and returned the poster. */
function changed(json) {
  const out = JSON.parse(JSON.stringify(json));
  const fair = out.assessments.find(a => a.title === 'Science Fair Proposal');
  const energy = out.assessments.find(a => a.title === 'Energy Transfer Investigation');
  const poster = out.assessments.find(a => a.title === 'Disease Research Poster');
  out.assessments.push(Object.assign({}, fair, { id: NEW_ID, title: 'Volcano Model' }));
  Object.assign(poster, { returned_at: new Date().toISOString(), grade: energy.grade });
  return out;
}

/* Signs Cece in. `later` answers every `page` after the first: 'changed', 'stopped', or 'offline'. */
async function open(page, later) {
  const fn = fakeStudentSubmit({ cards: [sampleCard(TODAY)] });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  let reads = 0;
  const posts = await serve(page, fn, {
    fail: body => body.route === 'page' && later === 'offline' && reads++ > 0,
    answer: async body => {
      if (body.route !== 'page' || later === 'offline') return null;
      const first = reads++ === 0;
      const res = await fn.respond(body);
      if (first || !res.json || !res.json.ok) return res;
      if (later === 'stopped') return { status: 200, json: { ok: false, error: 'card_stopped' } };
      return { status: res.status, json: changed(res.json) };
    },
  });
  await page.goto('/s/#P3R8-WDK4');
  await page.getByLabel('Student Number').fill('0123456');
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(page.getByRole('button', { name: /^To Do/ })).toBeVisible();
  return { errors, posts };
}

const pageReads = posts => routes(posts).filter(r => r === 'page').length;
const soon = page => page.evaluate(() => (window.StudentPageReread.FRESH_MS = 0));
const lookBack = page => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

test('back to the tab: new work shows on Coming Up, and the student is still on Coming Up', async ({ page }) => {
  const { errors, posts } = await open(page, 'changed');
  await page.getByRole('button', { name: /^Coming Up/ }).click();
  await expect(page.locator('[data-act="segment"][data-segment="upcoming"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Volcano Model')).toHaveCount(0);
  await soon(page);
  await lookBack(page);
  await expect(page.getByRole('heading', { name: 'Volcano Model' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Coming Up 2' })).toBeVisible();
  await expect(page.locator('[data-act="segment"][data-segment="upcoming"]')).toHaveAttribute('aria-pressed', 'true');
  expect(pageReads(posts)).toBe(2);
  expect(errors).toEqual([]);
});

test('back to the tab with Sign Out? open: the focus stays on its Cancel', async ({ page }) => {
  const { errors } = await open(page, 'changed');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('.sp-set [data-act="logout-ask"]').click();
  const cancel = page.locator('.sp-logout .sp-btn[data-act="logout-cancel"]');
  await cancel.focus();
  await soon(page);
  await lookBack(page);
  // Drawn again under the sheet, with the teacher's new work.
  await expect(page.locator('[data-act="segment"][data-segment="upcoming"]')).toContainText('2');
  await expect(cancel).toBeFocused();
  expect(errors).toEqual([]);
});

test('pressing My Learning reads it again: work returned since is in Your Work', async ({ page }) => {
  const { errors, posts } = await open(page, 'changed');
  await soon(page);
  await page.locator('[data-act="tab"][data-tab="learning"]:visible').first().click();
  await expect(page.locator('.sp-ml-work .sp-ml-row', { hasText: 'Disease Research Poster' })).toBeVisible();
  await expect(page.locator('.sp-tab[data-tab="learning"][aria-current="page"]:visible')).toHaveCount(1);
  expect(pageReads(posts)).toBe(2);
  expect(errors).toEqual([]);
});

test('within 20 seconds of the last read nothing is asked', async ({ page }) => {
  const { errors, posts } = await open(page, 'changed');
  await lookBack(page);
  await page.locator('[data-act="tab"][data-tab="learning"]:visible').first().click();
  await page.locator('[data-act="tab"][data-tab="assignments"]:visible').first().click();
  await page.waitForTimeout(400);
  expect(pageReads(posts)).toBe(1);
  expect(errors).toEqual([]);
});

test('a card replaced meanwhile signs the student out, as opening the page would', async ({ page }) => {
  await open(page, 'stopped');
  await soon(page);
  await lookBack(page);
  await expect(page.getByText('This card has been replaced. Ask your teacher for your new card.')).toBeVisible();
});

test('no internet: the page stays as it was and says nothing', async ({ page }) => {
  const { posts } = await open(page, 'offline');
  await soon(page);
  await lookBack(page);
  await expect.poll(() => pageReads(posts)).toBe(2);
  await page.waitForTimeout(300);
  await expect(page.getByRole('button', { name: /^To Do/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Immune System Quick Check' })).toBeVisible();
});

test('Demo Mode asks nothing', async ({ page }) => {
  const posts = await serve(page, fakeStudentSubmit({ cards: [sampleCard(TODAY)] }));
  await page.goto('/s/#demo-card-send');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes' }).click();
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: /^Coming Up/ }).waitFor();
  await soon(page);
  await lookBack(page);
  await page.locator('[data-act="tab"][data-tab="learning"]:visible').first().click();
  await page.waitForTimeout(300);
  expect(posts).toHaveLength(0);
});

test('with the computer slowed six times, the new work still lands where the student is', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'the slowdown is a Chromium (CDP) setting');
  const { errors } = await open(page, 'changed');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.getByRole('button', { name: /^Coming Up/ }).click();
  await soon(page);
  await lookBack(page);
  await expect(page.getByRole('heading', { name: 'Volcano Model' })).toBeVisible({ timeout: 15000 });
  await expect(page.locator('[data-act="segment"][data-segment="upcoming"]')).toHaveAttribute('aria-pressed', 'true');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  expect(errors).toEqual([]);
});
