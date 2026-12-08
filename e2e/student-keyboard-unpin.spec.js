import { test, expect } from '@playwright/test';
import { PHONE, CHROMEBOOK } from './student-card-fake.js';

/* Typing on a phone (s/student.css, the rule at its end): while a text field
   has the focus, the bars pinned to the bottom of the screen stop following
   it and sit after the page's last line, where they belong; they are pinned
   again once the field lets go. On a Chromebook nothing changes. In Demo
   Mode, on the November Reflection's first step; nothing is sent. Runs in
   Chromium, and in WebKit with FV_WEBKIT=1 (playwright.config.js,
   webkit-student). The on-screen keyboard itself only shows on a real
   iPhone. */

async function reflection(page) {
  await page.goto('/s/#demo-card');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await page.locator('.sp-tab[data-tab="questionnaires"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: 'Start' }).first().click();
  await expect(page.locator('.sp-foot')).toBeVisible();
}

const pinned = page => page.locator('.sp-foot').evaluate(el => getComputedStyle(el).position);
const field = page => page.locator('.sp-view textarea, textarea').first();

test.describe('on a phone', () => {
  test.use(PHONE);

  test('the Back and Next row stops following the screen while a field has the focus', async ({ page }) => {
    await reflection(page);
    expect(await pinned(page)).toBe('sticky');
    await field(page).focus();
    expect(await pinned(page)).toBe('static');
    await field(page).fill('I keep going when an experiment fails.');
    expect(await pinned(page)).toBe('static');
    await field(page).blur();
    expect(await pinned(page)).toBe('sticky');
  });

  test('a choice is not typing: the row stays pinned', async ({ page }) => {
    await reflection(page);
    await page.getByRole('radio', { name: 'Growing' }).first().focus();
    await expect(page.getByRole('radio', { name: 'Growing' }).first()).toBeFocused();
    expect(await pinned(page)).toBe('sticky');
  });
});

test.describe('on a Chromebook', () => {
  test.use(CHROMEBOOK);

  test('clicking a field leaves the row where it is', async ({ page }) => {
    await reflection(page);
    await field(page).focus();
    expect(await pinned(page)).toBe('sticky');
  });
});
