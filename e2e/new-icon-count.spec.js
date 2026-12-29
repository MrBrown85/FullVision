// The App Icon Count in the new web app (docs/plans/settings-parity.md, I1 to I5): its switch in the account menu, the
// number, and the push that changes it while FullVision is closed. e2e/installed-app.js makes the page the installed app.
import { expect, test } from '@playwright/test';
import { mockAuth, seedCourse, seedStudents, TEST_COURSE } from './helpers.js';
import { installedApp, lastOnIcon } from './installed-app.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const menu = page => page.getByRole('menu', { name: 'Account menu' });
const count = page => menu(page).getByRole('menuitemcheckbox', { name: 'App Icon Count' });
const openMenu = page => page.getByRole('button', { name: 'Account menu' }).click();
const asked = page => page.evaluate(() => window.__asked);

test('a browser tab has no switch (I1)', async ({ page }) => {
  await page.addInitScript(installedApp, { standalone: false });
  await openDemo(page);
  await openMenu(page);
  await expect(menu(page)).toBeVisible();
  await expect(count(page)).toHaveCount(0);
});

test('installed, it asks only when pressed, and the icon says what is To Grade (I1 I2 I3)', async ({ page }) => {
  await page.addInitScript(installedApp, { answer: 'granted' });
  await openDemo(page);
  await page.getByRole('link', { name: 'Gradebook', exact: true }).click();
  const [toGrade] = (await page.getByRole('button', { name: /^To Grade/ }).innerText()).match(/\d+/);
  await openMenu(page);
  await expect(count(page)).not.toBeChecked();
  await expect(count(page)).toHaveAccessibleDescription('Updates while FullVision is closed need a signed-in account.');
  expect(await asked(page)).toBe(0);
  await count(page).click();
  await expect(count(page)).toBeChecked(); // and the menu is still open
  expect(await asked(page)).toBe(1);
  await expect.poll(() => lastOnIcon(page)).toBe(Number(toGrade));
});

test('refused, it goes back off and says where to allow it (I3)', async ({ page }) => {
  await page.addInitScript(installedApp, { answer: 'denied' });
  await openDemo(page);
  await openMenu(page);
  await count(page).press('Enter');
  await expect(count(page)).toHaveAccessibleDescription(
    "Notifications are off for FullVision in your browser's settings.",
  );
  await expect(count(page)).not.toBeChecked();
});

test('signed in, it counts every class, is kept, and turning it off or signing out stops it (I2 I4 I5)', async ({
  page,
}) => {
  const told = [];
  await page.exposeFunction('__tell', name => told.push(name));
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await page.addInitScript(course => {
    const courses = { [course.id]: course, other: { ...course, id: 'other', name: 'Not Open' } };
    localStorage.setItem('gb-courses', JSON.stringify(courses));
    const { rpc } = window._supabase;
    window._supabase.rpc = (name, params) => {
      if (/push_subscription$/.test(name)) window.__tell(name);
      if (name === 'get_class_bundle') window.__tell(params.p_course_id);
      return rpc(name, params);
    };
  }, TEST_COURSE);
  await page.addInitScript(installedApp, { permission: 'granted', push: true });
  await page.goto(NEW_APP + '/gradebook');
  await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
  await page.waitForTimeout(500);
  expect(told).not.toContain('other');
  await openMenu(page);
  await count(page).click();
  await expect.poll(() => told).toEqual(expect.arrayContaining(['other', 'save_push_subscription']));

  told.length = 0;
  await page.reload();
  await expect.poll(() => told).toContain('other');
  await openMenu(page);
  await expect(count(page)).toBeChecked();
  await count(page).click();
  await expect(count(page)).not.toBeChecked();
  expect(await lastOnIcon(page)).toBe('clear');
  await expect.poll(() => told).toContain('delete_push_subscription');

  await count(page).click();
  await expect(count(page)).toBeChecked();
  told.length = 0;
  await menu(page).getByRole('menuitem', { name: 'Sign Out' }).click();
  await expect(page).toHaveURL(NEW_APP + '/login.html');
  expect(told).toContain('delete_push_subscription');
});

test('FullVision can be installed, and a push to its worker puts the number on the icon (I1 I4)', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'only Chromium’s tools send a push');
  await openDemo(page);
  const tools = await context.newCDPSession(page);
  expect((await tools.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
  let registrationId;
  tools.on('ServiceWorker.workerRegistrationUpdated', ({ registrations: [first] }) => {
    registrationId = first?.registrationId;
  });
  await tools.send('ServiceWorker.enable');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => registrationId).toBeTruthy();

  // A headless browser shows no notifications and has no icon.
  const [worker] = context.serviceWorkers();
  await worker.evaluate(() => {
    globalThis.did = [];
    registration.showNotification = async (title, { body, tag }) => void did.push(`${title} | ${body} | ${tag}`);
    navigator.setAppBadge = async count => void did.push(count);
    navigator.clearAppBadge = async () => void did.push('clear');
    clients.matchAll = async () => [];
    clients.openWindow = async address => void did.push(address);
  });
  const did = () => worker.evaluate(() => did.splice(0));
  for (const [data, does] of [
    ['{"count":4,"kind":"teacher"}', ['FullVision | 4 To Grade | fv-count', 4]],
    ['{"count":0,"kind":"teacher"}', ['FullVision | 0 To Grade | fv-count', 'clear']],
    ['not a number', ['FullVision |  | fv-count']],
  ]) {
    await tools.send('ServiceWorker.deliverPushMessage', { origin: NEW_APP, registrationId, data });
    await expect.poll(did).toEqual(does);
  }
  await worker.evaluate(() => {
    const press = Object.assign(new Event('notificationclick'), { notification: { close() {} }, waitUntil() {} });
    dispatchEvent(press);
  });
  await expect.poll(did).toEqual(['/dashboard']);
});
