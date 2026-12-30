import { test, expect } from '@playwright/test';
import { askForIt, deleteStudents, handInPhoto, makeCard, photoIsSeen } from './photo-steps.js';
import { servesNewApp, signInPageIsStrict, studentPageAnswers, watch } from './watch.js';

/**
 * The deployed site after a release (.github/workflows/live-site.yml), once it serves the new app: the sign-in page's
 * policy, a teacher making a class and a mark in the app's own screens, the mark on a second device, which only the server
 * could have given it, today's phone app opening on a phone, a student's photo handed in and opened, and the student page
 * answered by the live function. For the shared test account, with a class of its own that it deletes, and its student first,
 * with their card and photo. site.spec.js is for the app before it.
 */

const { TEST_USER_EMAIL, TEST_USER_PASSWORD } = process.env;
const PREFIX = 'FV-LIVE-CHECK';
const CLASS = `${PREFIX}-${Date.now()}`;
const MARK = '7';

/** @type {import('@playwright/test').BrowserContext} */
let context;
/** @type {import('@playwright/test').Page} */
let page;
/** @type {string[]} */
const problems = [];

const button = (on, name) => on.getByRole('button', { name, exact: true });
const classes = on => on.getByRole('complementary', { name: 'Classes' });
const title = on => on.getByRole('heading', { level: 1 });
/** The one student's cell for the one piece of work. */
const markOf = on =>
  on
    .getByRole('row')
    .filter({ has: on.getByRole('rowheader', { name: /Live Check/ }) })
    .locator('[data-column]')
    .last();

async function signIn(on, opens = /\/dashboard/) {
  await on.goto('/login.html');
  await on.getByLabel('Email').fill(TEST_USER_EMAIL);
  await on.getByLabel('Password', { exact: true }).fill(TEST_USER_PASSWORD);
  await button(on, 'Sign In').click();
  await expect(on).toHaveURL(opens, { timeout: 15_000 });
}

/** This check's classes, this run's and any an earlier failed run left. */
async function deleteCheckClasses() {
  await page.goto('/class-settings');
  // With no class there is nothing to list, only the way to make one.
  await expect(button(page, '+ New Class').or(page.getByRole('link', { name: 'Create a Class' }))).toBeVisible();
  const left = classes(page).getByRole('button', { name: new RegExp(PREFIX) });
  for (let many = await left.count(); many > 0; many = await left.count()) {
    const name = await left.first().textContent();
    await left.first().click();
    await expect(title(page)).toContainText(PREFIX);
    await button(page, 'Class Actions').click();
    const archive = page.getByRole('menuitem', { name: 'Archive Class' });
    if (await archive.isVisible()) {
      await page.keyboard.press('Escape');
      await deleteStudents(page);
      await button(page, 'Class Actions').click();
      await archive.click();
      await button(page, 'Class Actions').click();
    }
    await page.getByRole('menuitem', { name: 'Delete Class' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete Class' }).click();
    await expect(left, `${name} is deleted`).toHaveCount(many - 1);
  }
}

test.beforeAll(async ({ browser, baseURL }) => {
  test.skip(!TEST_USER_EMAIL || !TEST_USER_PASSWORD, 'Needs TEST_USER_EMAIL and TEST_USER_PASSWORD');
  test.skip(!(await servesNewApp(baseURL)), 'The app before the new one is served: site.spec.js');
  context = await browser.newContext({ baseURL });
  await watch(context, new URL(baseURL).origin, problems);
  page = await context.newPage();
});
test.afterAll(() => context?.close());

test('1 the sign-in page is served over HTTPS with a strict policy', ({ baseURL }) =>
  signInPageIsStrict(page, baseURL));

test.describe.serial('one signed-in visit', () => {
  test('2 a teacher signs in, makes a class, and marks a student', async () => {
    await signIn(page);
    await deleteCheckClasses();
    await page.goto('/class-settings?manage=new');
    await button(page, 'Not in the BC Curriculum? Make Your Own Class').click();
    await page.getByLabel('Class Name').fill(CLASS);
    await button(page, 'Create Class').click();
    await expect(title(page)).toHaveText(CLASS);

    await button(page, 'Add Student').click();
    const form = page.getByRole('form', { name: 'Add Student' });
    await form.getByLabel('First name', { exact: true }).fill('Live');
    await form.getByLabel('Last name').fill('Check');
    await button(form, 'Save').click();
    await expect(form).toBeHidden();

    await page.goto('/gradebook');
    await page.getByRole('link', { name: '+ New Assessment' }).first().click();
    await page.getByRole('textbox', { name: 'Assignment Title' }).fill('Live Check');
    await button(page, 'Points').click();
    await button(page, 'Create Assessment').click();
    await markOf(page).click();
    await page.keyboard.type(MARK);
    await page.keyboard.press('Enter');
    await expect(markOf(page)).toHaveText(new RegExp(`^${MARK}`));
    await expect(button(page, 'All changes saved')).toBeVisible({ timeout: 20_000 });
  });

  test('3 the mark is there on a second device', async ({ browser, baseURL }) => {
    const second = await browser.newContext({ baseURL });
    try {
      await watch(second, new URL(baseURL).origin, problems);
      const other = await second.newPage();
      await signIn(other);
      await other.goto('/gradebook');
      await expect(markOf(other)).toHaveText(new RegExp(`^${MARK}`), { timeout: 20_000 });
    } finally {
      await second.close();
    }
  });

  test('4 a phone signs in on the same page and opens the phone app', async ({ browser, baseURL }) => {
    const size = { width: 390, height: 844 };
    const phone = await browser.newContext({ baseURL, viewport: size, screen: size });
    try {
      await watch(phone, new URL(baseURL).origin, problems);
      const small = await phone.newPage();
      await signIn(small, /\/teacher-mobile\//);
      await expect(small.locator('#m-loading')).toBeHidden({ timeout: 20_000 });
      await expect(small.locator('#m-auth')).toBeHidden();
    } finally {
      await phone.close();
    }
  });

  test('5 a student’s photo is handed in with their card, and opens on the teacher’s second device', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const card = await makeCard(page);
    const course = await askForIt(page);
    const size = { width: 390, height: 844 };
    const devices = [
      await browser.newContext({ baseURL, viewport: size, screen: size }),
      await browser.newContext({ baseURL }),
    ];
    try {
      for (const device of devices) await watch(device, new URL(baseURL).origin, problems);
      const [phone, other] = await Promise.all(devices.map(device => device.newPage()));
      const photo = await handInPhoto(phone, card);
      await signIn(other);
      await photoIsSeen(other, course, photo);
    } finally {
      for (const device of devices) await device.close();
    }
  });

  test('6 its student and its class are deleted', deleteCheckClasses);
});

test('7 the student page asks for a card, and the live function says an unknown code is not found', ({
  browser,
  baseURL,
}) => studentPageAnswers(browser, baseURL, problems));

test('8 the front page, Help and Privacy are still there', async () => {
  for (const [address, heading] of [
    ['/', /FullVision/],
    ['/help/', /Help/],
    ['/privacy.html', /Privacy/],
  ]) {
    await page.goto(address);
    await expect(page, address).toHaveTitle(heading);
    await expect(page.locator('#root'), address).toHaveCount(0);
  }
});

test('9 no page showed an error, a policy violation, or a missing or broken file', () => {
  expect(problems).toEqual([]);
});
