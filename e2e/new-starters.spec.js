// My Sentence Starters in the new web app (features/observations/web/MyStarters.tsx). Each test names the lines of
// docs/plans/observations-bulletins-parity.md it holds. What is stored is held by tests/starters-same-as-today.test.js.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_COURSE } from './helpers.js';
import { NEW_APP, ON_LIVE_LAYER } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { holdClock, pressTryAgain } from './try-again.js';
import { FONTS, useFont } from './wide-font.js';

// The wide font is a style the page's own rules would refuse.
test.use({ bypassCSP: true });

const PAGE = NEW_APP + '/observations/starters';
const list = page => page.getByRole('region', { name: 'Sentence starters' });
const rows = page => list(page).getByRole('listitem');
const row = (page, words) => rows(page).filter({ hasText: words });
const button = (within, name) => within.getByRole('button', { name, exact: true });
const words = page => page.getByRole('textbox');
const FULL = 'Couldn’t save on this device. Its storage is full.';

const starter = (id, text, more) => ({ id, text, sentiment: null, context: null, dims: [], uses: 0, ...more });
const MADE_UP = [
  starter('s1', 'Shared the last beaker', {
    sentiment: 'strength',
    context: 'small-group',
    dims: ['respect'],
    // The live layer counts these itself, from the notes a starter began.
    uses: ON_LIVE_LAYER ? 0 : 12,
  }),
  starter('s2', 'Rushed the write-up', { sentiment: 'growth' }),
  starter('s3', 'Checked the answer twice'),
];

test.describe('in Demo Mode', () => {
  async function openWith(page, starters) {
    await openDemo(page);
    await page.evaluate(all => localStorage.setItem('gb-obs-templates-teacher', JSON.stringify(all)), starters);
    await page.goto(PAGE);
    await expect(page.getByRole('heading', { level: 1, name: 'My Sentence Starters' })).toBeVisible();
  }

  test('is a page under Observations, with no class list, and an old link comes to it (K1, K2)', async ({ page }) => {
    await openWith(page, MADE_UP);
    await expect(page).toHaveTitle('FullVision — My Sentence Starters');
    await expect(page.getByRole('complementary', { name: 'Student roster' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /student list|sidebar/i })).toHaveCount(0);
    await page.goto(NEW_APP + '/dashboard?manage=starters');
    await expect(page).toHaveURL(PAGE);
    await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Observations' }).click();
    await expect(page).toHaveURL(NEW_APP + '/observations');
  });

  test('says where starters are used, and each row says what it sets and its Times Used (K3, K4, K6, K8)', async ({
    page,
  }) => {
    await openWith(page, MADE_UP);
    for (const line of [
      'Used in all your classes. Type / in any observation box to use one; on the phone, tap a student.',
      'The / menu and the phone list your most-used starters first. To add one while you work, write an observation and choose Save as Starter.',
      'Times Used counts every class. The ↑ ↓ order is how this list is sorted here; the menus sort by use.',
    ])
      await expect(page.getByText(line)).toBeVisible();
    for (const said of ['Strength', 'Small group', 'Respect', '12'])
      await expect(row(page, 'beaker').getByText(said, { exact: true })).toBeVisible();
    await expect(row(page, 'beaker').getByRole('button')).toHaveText(['↑', '↓', 'Edit', '✕']);
  });

  test('the keyboard follows the row that moved, and takes the other arrow at an end (K7)', async ({ page }) => {
    await openWith(page, MADE_UP);
    const last = 'Checked the answer twice';
    await expect(button(page, `Move down: ${last}`)).toBeDisabled();
    await expect(button(page, 'Move up: Shared the last beaker')).toBeDisabled();
    await button(page, `Move up: ${last}`).focus();
    await page.keyboard.press('Enter');
    await expect(rows(page).nth(1)).toContainText(last);
    await expect(button(page, `Move up: ${last}`)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(rows(page).first()).toContainText(last);
    await expect(button(page, `Move down: ${last}`)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(rows(page).nth(1)).toContainText(last);
    await expect(button(page, `Move down: ${last}`)).toBeFocused();
  });

  test('Add Starter opens a form at the top, off until there are words; Enter saves, Escape cancels (K9, K10)', async ({
    page,
  }) => {
    await openWith(page, MADE_UP);
    await button(page, 'Add Starter').click();
    await expect(words(page)).toBeFocused();
    await expect(words(page)).toHaveAttribute('placeholder', 'e.g. Explained their thinking to a partner');
    await expect(button(page, 'Add Starter')).toBeDisabled();
    await page.keyboard.type('   ');
    await expect(button(page, 'Add Starter')).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(words(page)).toHaveCount(0);
    await expect(button(page, 'Add Starter')).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Type').getByRole('option')).toHaveText([
      'No Type',
      'Strength',
      'Growth',
      'Concern',
      'Note',
    ]);
    await page.getByLabel('Type').selectOption('Growth');
    await page.getByLabel('Context').selectOption('Small group');
    await button(page, 'Engagement').click();
    await expect(button(page, 'Engagement')).toHaveAttribute('aria-pressed', 'true');
    await words(page).fill('Measured twice');
    await page.keyboard.press('Enter');
    await expect(rows(page)).toHaveCount(4);
    const made = rows(page).last();
    for (const said of ['Measured twice', 'Growth', 'Small group', 'Engagement'])
      await expect(made.getByText(said, { exact: true })).toBeVisible();
    await expect(button(page, 'Edit: Measured twice')).toBeFocused();
  });

  test('Edit opens in the row, one at a time, and drops what was not saved (K9, K16)', async ({ page }) => {
    await openWith(page, MADE_UP);
    await button(page, 'Edit: Rushed the write-up').click();
    await expect(words(page)).toHaveValue('Rushed the write-up');
    await expect(page.getByLabel('Type')).toHaveValue('growth');
    await words(page).fill('Never saved');
    await button(page, 'Edit: Checked the answer twice').click();
    await expect(words(page)).toHaveCount(1);
    await expect(words(page)).toHaveValue('Checked the answer twice');
    await expect(row(page, 'Rushed the write-up')).toBeVisible();
    await words(page).fill('Checked it three times');
    await button(page, 'Save').click();
    await expect(rows(page).nth(2)).toContainText('Checked it three times');
    await expect(button(page, 'Edit: Checked it three times')).toBeFocused();
    await button(page, 'Edit: Rushed the write-up').click();
    await words(page).fill('Never saved');
    await button(page, 'Add Starter').click();
    await expect(words(page)).toHaveCount(1);
    await expect(words(page)).toHaveValue('');
    await expect(page.getByText('Never saved')).toHaveCount(0);
  });

  test('✕ asks first: Cancel keeps it, Delete takes it off the list (K11)', async ({ page }) => {
    await openWith(page, MADE_UP);
    const question = page.getByRole('alertdialog', { name: 'Delete Starter' });
    await button(page, 'Delete: Rushed the write-up').click();
    await expect(question).toContainText(
      'Delete “Rushed the write-up” from all your classes? Observations already written with it stay as they are.',
    );
    await button(question, 'Cancel').click();
    await expect(rows(page)).toHaveCount(3);
    await button(page, 'Delete: Rushed the write-up').click();
    await button(question, 'Delete').click();
    await expect(rows(page)).toHaveCount(2);
    await expect(row(page, 'Rushed')).toHaveCount(0);
    await expect(button(page, 'Add Starter')).toBeFocused();
  });

  test('with none, offers six to begin with, and they stay (K12)', async ({ page }) => {
    await openWith(page, []);
    await expect(page.getByText('No sentence starters yet. Here are six to begin with.')).toBeVisible();
    await expect(rows(page)).toHaveCount(6);
    await button(page, 'Add These Starters').click();
    await expect(rows(page)).toHaveCount(6);
    await expect(row(page, 'Strong collaboration with peers').getByRole('button')).toHaveCount(4);
    await page.reload();
    await expect(rows(page)).toHaveCount(6);
    await expect(page.getByText('No sentence starters yet.')).toHaveCount(0);
  });

  test('says so when this device is full, until a save is kept (K15)', async ({ page }) => {
    await openWith(page, MADE_UP);
    await page.evaluate(() => {
      const { setItem } = Storage.prototype;
      window.__full = true;
      Storage.prototype.setItem = function (key, value) {
        if (window.__full && key.startsWith('gb-obs-templates')) throw new DOMException('full', 'QuotaExceededError');
        return setItem.call(this, key, value);
      };
    });
    await button(page, 'Move down: Shared the last beaker').click();
    await expect(page.getByRole('alert')).toHaveText(FULL);
    await page.evaluate(() => (window.__full = false));
    await button(page, 'Move up: Shared the last beaker').click();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('fits, with a form open and a very long starter, at every width and in the wide font', async ({ page }) => {
    await openWith(page, [starter('long', 'Explained '.repeat(30) + 'x'.repeat(90), MADE_UP[0]), ...MADE_UP].slice(0, 3)); // prettier-ignore
    await button(page, 'Add Starter').click();
    for (const width of [1440, 800, 400])
      for (const font of FONTS) {
        await page.setViewportSize({ width, height: 900 });
        await useFont(page, font);
        const over = await page.evaluate(() =>
          [...document.querySelectorAll('main *')]
            .filter(each => each.scrollWidth > each.clientWidth + 1 && getComputedStyle(each).display !== 'inline')
            .map(each => each.outerHTML.slice(0, 90)),
        );
        expect(over, `${width} in the ${font} font`).toEqual([]);
      }
  });

  test('passes the accessibility check, with a form open', async ({ page }) => {
    await openWith(page, MADE_UP);
    await button(page, 'Add Starter').click();
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .disableRules('color-contrast') // waits on the owner, as on every page (new-app-accessibility.spec.js)
      .analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
  });
});

test.describe('signed in', () => {
  const CID = 'e2e00000-0000-4000-8000-000000000001';
  async function openSignedIn(page, failing = false) {
    await mockAuth(page);
    await page.addInitScript(
      ([cid, course, isFailing]) => {
        window.__e2eFailReads = isFailing;
        localStorage.setItem('gb-courses', JSON.stringify({ [cid]: { ...course, id: cid } }));
        localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
        localStorage.setItem('gb-students-' + cid, '[]');
      },
      [CID, TEST_COURSE, failing],
    );
    await page.goto(PAGE);
  }

  test('a list that did not load is never called none, and Try Again brings it (K12)', async ({ page }) => {
    await holdClock(page);
    await openSignedIn(page, true);
    await expect(page.getByText('Sentence Starters Didn’t Load')).toBeVisible();
    await expect(page.getByText(/No sentence starters yet/)).toHaveCount(0);
    for (const name of ['Add These Starters', 'Add Starter']) await expect(button(page, name)).toHaveCount(0);
    await pressTryAgain(page);
    await expect(page.getByText('No sentence starters yet. Here are six to begin with.')).toBeVisible();
    await expect(page.getByText('Sentence Starters Didn’t Load')).toHaveCount(0);
    await expect(button(page, 'Add Starter')).toBeVisible();
  });

  test('a new starter keeps its open form, its words and the keyboard when the server names it', async ({ page }) => {
    await openSignedIn(page);
    await expect(button(page, 'Add These Starters')).toBeVisible();
    await page.evaluate(() => {
      const { rpc } = window._supabase;
      window._supabase.rpc = (name, params) =>
        name === 'upsert_observation_template' && !params.p_id
          ? new Promise(resolve => (window.__land = data => resolve({ data, error: null })))
          : rpc(name, params);
      document.addEventListener('fv:id-rekeyed', ({ detail }) => (window.__named = detail.to));
    });
    await button(page, 'Add Starter').click();
    await page.keyboard.type('First words');
    await page.keyboard.press('Enter');
    await button(page, 'Edit: First words').click();
    await words(page).fill('Half');
    await page.waitForFunction(() => window.__land);
    const id = 'e2e00000-0000-4000-8000-000000000009';
    await page.evaluate(to => window.__land(to), id);
    await expect.poll(() => page.evaluate(() => window.__named)).toBe(id);
    await expect(words(page)).toBeFocused();
    await page.keyboard.type(' typed');
    await expect(words(page)).toHaveValue('Half typed');
    await page.keyboard.press('Enter');
    await expect(rows(page)).toHaveCount(1);
    await expect(button(page, 'Edit: Half typed')).toBeFocused();
    await expect(page.getByRole('button', { name: 'All changes saved' })).toBeVisible();
    const sent = await page.evaluate(() =>
      window.__e2eRpcLog.filter(each => each.name === 'upsert_observation_template').map(({ params }) => params),
    );
    expect(sent.at(-1)).toMatchObject({ p_id: id, p_body: 'Half typed' });
  });
});
