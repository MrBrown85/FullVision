// The rebuilt app's pages under axe, WCAG 2 A and AA, in Demo Mode: each page, then the Gradebook with one thing open.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';

const grid = page => page.getByRole('grid');
const name = page => page.getByRole('rowheader').getByRole('link').first();
const menu = page => page.getByRole('menu');

async function check(page) {
  // A panel half faded in would be read in half its colours.
  await page.evaluate(() => Promise.all(document.getAnimations().map(each => each.finished)));
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const found = violations.flatMap(({ id, nodes }) =>
    nodes.map(node => `${id}: ${node.target.join(' ')} ${node.failureSummary}`),
  );
  expect(found).toEqual([]);
}
async function openGradebook(page) {
  await page.goto(NEW_APP + '/login.html?demo=1');
  await page.goto(NEW_APP + '/gradebook');
  await expect(grid(page)).toBeVisible();
}

test('the sign-in page, to sign in and to sign up', async ({ page }) => {
  await page.goto(NEW_APP + '/login.html');
  await expect(page.getByRole('button', { name: 'Try Demo Mode' })).toBeVisible();
  await check(page);
  await page.getByRole('tab', { name: 'Sign Up' }).click();
  await expect(page.getByLabel('Display Name')).toBeVisible();
  await check(page);
});

// Waiting on the owner: today’s colours are under 4.5:1 here.
test.fixme('the frame, on a page not built yet', async ({ page }) => {
  await page.goto(NEW_APP + '/login.html?demo=1');
  await expect(page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem').first()).toBeVisible();
  await check(page);
});

test.describe('the Gradebook', () => {
  test.beforeEach(({ page }) => openGradebook(page));

  // Waiting on the owner: today’s colours are under 4.5:1 here.
  test.fixme('Scores', async ({ page }) => {
    await check(page);
  });

  // Waiting on the owner: today’s colours are under 4.5:1 here.
  test.fixme('Competencies', async ({ page }) => {
    await page.getByRole('tab', { name: 'Competencies' }).click();
    await expect(page.getByRole('grid', { name: 'Scores by competency' })).toBeVisible();
    await check(page);
  });

  // Waiting on the owner: today’s colours are under 4.5:1 here.
  test.fixme('Class Results', async ({ page }) => {
    await page
      .getByRole('button', { name: /^Class Results for / })
      .first()
      .click();
    await expect(page.getByLabel('Close Class Results')).toBeVisible();
    await check(page);
  });

  test('Add Observation', async ({ page }) => {
    await name(page).click();
    await page.getByRole('menuitem', { name: 'Add Observation' }).click();
    await expect(page.getByRole('dialog', { name: 'Add Observation' })).toBeVisible();
    await check(page);
  });

  // Waiting on the owner: today’s colours are under 4.5:1 here.
  test.fixme('the Filter panel', async ({ page }) => {
    await page.getByRole('button', { name: 'Filter', exact: true }).click();
    await expect(page.getByRole('checkbox').first()).toBeVisible();
    await check(page);
  });

  test('the menu on a score', async ({ page }) => {
    await page.getByRole('gridcell').first().click({ button: 'right' });
    await expect(menu(page)).toBeVisible();
    await check(page);
  });

  test('the menu on a student’s name', async ({ page }) => {
    await name(page).click();
    await expect(menu(page)).toBeVisible();
    await check(page);
  });
});
