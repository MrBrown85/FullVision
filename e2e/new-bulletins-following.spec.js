// When the rebuilt Bulletins page asks the server for them (features/bulletins/web/useBulletins.ts): only while it is
// open, and only for the class on screen.
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_COURSE, TEST_STUDENTS } from './helpers.js';
import { NEW_APP } from './new-app.js';

const [ONE, TWO, ALICE] = [1, 2, 3].map(n => `e2e00000-0000-4000-8000-00000000000${n}`);

/** The page's 15 seconds are held: they pass when a test says so. With `sessionStorage.wait`, the check of the sign-in
    waits too, for window.__signedIn. */
test.beforeEach(async ({ page }) => {
  await mockAuth(page);
  await page.addInitScript(
    ({ one, two, course, student }) => {
      if (!sessionStorage.getItem('visited')) {
        sessionStorage.setItem('visited', '1');
        const classes = { [one]: { ...course, id: one }, [two]: { ...course, id: two, name: 'Math 9' } };
        localStorage.setItem('gb-courses', JSON.stringify(classes));
        localStorage.setItem('gb-config', JSON.stringify({ activeCourse: one }));
        for (const cid of [one, two]) localStorage.setItem(`gb-students-${cid}`, JSON.stringify([student]));
      }
      const { rpc, auth } = window._supabase;
      window.__asked = [];
      window._supabase.rpc = (name, params) => {
        if (name !== 'list_bulletins') return rpc(name, params);
        window.__asked.push(params.p_course_id);
        const data = { can_see: 1, no_card: 0, paused: 0, page_on: true, more: false, bulletins: [] };
        return Promise.resolve({ data, error: null });
      };
      const [start, stop, turns] = [window.setInterval, window.clearInterval, new Map()];
      window.__turns = turns;
      window.setInterval = (fn, ms, ...rest) => {
        if (ms !== 15000) return start(fn, ms, ...rest);
        turns.set(-turns.size - 1, fn);
        return -turns.size;
      };
      window.clearInterval = id => void (turns.delete(id) || stop(id));
      if (!sessionStorage.getItem('wait')) return;
      const getUser = auth.getUser.bind(auth);
      auth.getUser = () => new Promise(resolve => (window.__signedIn = () => resolve(getUser())));
      const setTimer = window.setTimeout; // the check stands aside after four seconds: here it waits
      window.setTimeout = (fn, ms, ...rest) => setTimer(fn, ms === 4000 ? 600_000 : ms, ...rest);
    },
    { one: ONE, two: TWO, course: TEST_COURSE, student: { ...TEST_STUDENTS[0], id: ALICE } },
  );
  await page.goto(NEW_APP + '/bulletins');
  await expect(page.getByText('Nothing Posted Yet')).toBeVisible();
});

const asked = page => page.evaluate(() => window.__asked);
/** How many are waiting for their 15 seconds. */
const waiting = page => page.evaluate(() => window.__turns.size);
/** The 15 seconds pass, and only this class is asked about. */
async function turn(page, cid) {
  expect(await waiting(page)).toBe(1);
  await page.evaluate(() => {
    window.__asked.length = 0;
    window.__turns.forEach(ask => ask());
  });
  await expect.poll(() => asked(page)).toEqual([cid]);
}

test('asks once on opening and once each turn, and for the new class alone once another is opened', async ({
  page,
}) => {
  expect(await asked(page)).toEqual([ONE]);
  await turn(page, ONE);
  await page.evaluate(() => (window.__asked.length = 0));
  await page.getByLabel('Select course').selectOption({ label: 'Math 9' });
  await expect.poll(() => asked(page)).toEqual([TWO]);
  await turn(page, TWO);
});

test('asks for nothing once the page is left, and once again on coming back', async ({ page }) => {
  const tab = name => page.getByRole('navigation').getByRole('link', { name });
  await page.evaluate(() => (window.__asked.length = 0));
  await tab('Gradebook').click();
  await expect(page).toHaveURL(/gradebook/);
  await expect.poll(() => waiting(page)).toBe(0);
  expect(await asked(page)).toEqual([]);
  await tab('Bulletins').click();
  await expect.poll(() => asked(page)).toEqual([ONE]);
  await turn(page, ONE);
});

test('asks for nothing while the page is locked, and once when it opens', async ({ page }) => {
  await page.evaluate(() => sessionStorage.setItem('wait', '1'));
  await page.reload();
  await expect(page.locator('main')).toHaveAttribute('inert', '');
  await page.waitForFunction(() => window.__signedIn);
  await expect(page.getByRole('heading', { name: 'Bulletins' })).toBeVisible();
  expect(await waiting(page)).toBe(0);
  expect(await asked(page)).toEqual([]);
  await page.evaluate(() => window.__signedIn());
  await expect(page.locator('main')).not.toHaveAttribute('inert');
  await expect.poll(() => asked(page)).toEqual([ONE]);
  await turn(page, ONE);
});
