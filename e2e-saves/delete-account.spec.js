// Delete Account on the phone page. What waits on the phone goes to the server first. Where it can't, the teacher is told, and
// Cancel deletes nothing. The computer's is in e2e/new-settings.spec.js.
import { randomUUID } from 'node:crypto';
import { expect, test as base } from '@playwright/test';
import { ask, quoted } from './local-database.js';
import { answerPage, signOut } from './saves.js';
import { SERVER, STUDENT_PAGE, TEACHER } from './where.js';

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' };
const test = base.extend({
  phone: async ({ browser, contextOptions }, use, info) => {
    const context = await browser.newContext({ ...contextOptions, ...PHONE });
    const page = await context.newPage();
    await use(page);
    await signOut(page, info);
    await context.close();
  },
});

test('what waits is sent first; where it can’t be, the teacher is told and can keep the account', async ({ phone }) => {
  const saves = { sent: [], onSave: null, deletedAt: null };
  const words = randomUUID();
  const onServer = () => ask(`select count(*) from fv.observation where words = ${quoted(words)}`);
  await answerPage(phone, saves);
  await phone.goto(`${STUDENT_PAGE}/teacher-mobile/index.html`);
  await phone.locator('#m-si-email').fill(TEACHER);
  await phone.locator('#m-si-password').fill(SERVER.password);
  await phone.locator('#m-si-submit').click();
  await expect(phone.locator('#m-app .m-tabbar-name').first()).toBeVisible();

  saves.onSave = async ({ name, route, land }) =>
    name === 'observation here' ? route.abort('connectionfailed') : (await land())();
  await phone.locator('.m-tab-item[data-tab="observe"]').click();
  await phone.locator('[data-action="m-obs-new"]').click();
  await phone.locator('[data-action="m-obs-picker"][data-kind="students"]').click();
  await phone.locator('.m-pick-row').first().click();
  await phone.locator('[data-action="m-obs-picker-back"]').last().click();
  await phone.locator('#m-obs-text').fill(words);
  await phone.locator('#m-obs-submit').click();

  const sheet = phone.locator('.m-set-sheet');
  const press = name => sheet.getByRole('button', { name, exact: true }).click();
  const open = async () => {
    await phone.locator('[data-action="m-settings"]:visible').first().click();
    await press('Delete Account');
    await expect(sheet).toContainText('Until then, sign in to restore them.');
  };
  await open();
  await press('Cancel');
  await expect(sheet).toHaveCount(0);

  await open();
  const asked = phone.waitForEvent('dialog');
  const pressed = press('Delete Account');
  const question = await asked;
  expect(question.message()).toContain('If you delete your account now, it will be lost.');
  await question.dismiss();
  await pressed;
  expect(saves.deletedAt).toBeNull();
  expect(await onServer()).toBe('0');

  saves.onSave = null;
  await press('Delete Account');
  await expect(phone.locator('#m-si-email').or(phone.getByLabel('Email')).first()).toBeVisible();
  expect(saves.deletedAt).not.toBeNull();
  expect(await onServer()).toBe('1');
});
