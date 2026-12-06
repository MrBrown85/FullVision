import { test, expect } from '@playwright/test';
import { PHONE, CHROMEBOOK, fits, named, contrast } from './student-card-fake.js';

/* Your Work, with Show Marks (S9-F3; the Student Feedback Screen board,
   Dec 2026), in Demo Mode with Send Work on (#demo-card-send), against the
   built site with the live site's CSP: Your Feedback on the lab opens on its
   page, the marks the teacher gave sit over it, a note's number opens the
   note and a tap on the page shuts it, Show Marks takes the marks off and
   puts them back, and Your Rubric is the switch's other half.
   Nothing leaves the browser. */

async function demo(page) {
  const posts = [];
  page.on('request', req => {
    if (/functions\/v1\//.test(req.url())) posts.push(req.url());
  });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/s/#demo-card-send');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  // The sample class has bulletins, so the page opens on them (B1g); Assignments is the next tab.
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await expect(page.getByRole('button', { name: /^To Do \d+$/ })).toBeVisible();
  return { posts, errors };
}

// Your Feedback opens from the lab's row in My Learning's Your Work.
async function openLab(page) {
  await page.locator('.sp-tab[data-tab="learning"]:visible').click();
  await page.locator('.sp-ml-row[data-act="feedback"][data-piece="demo-lab"]').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Cell Microscope Lab' })).toBeFocused();
}

for (const [where, device] of [
  ['on a phone', PHONE],
  ['on a Chromebook', CHROMEBOOK],
]) {
  test.describe(where, () => {
    test.use(device);

    test('Your Work: the page with the marks given, a note opened and shut, Show Marks off and on', async ({
      page,
    }) => {
      const { posts, errors } = await demo(page);
      await openLab(page);
      const workTab = page.getByRole('button', { name: 'Your Work' });
      await expect(workTab).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('button', { name: /See Your Work/ })).toHaveCount(0);
      const img = page.getByRole('img', { name: 'Your page 1 with your teacher’s marks' });
      await expect(img).toBeVisible();
      await expect.poll(() => img.evaluate(el => el.complete && el.naturalWidth > 0)).toBe(true);
      await expect(page.locator('.sp-work-over .sp-work-pin')).toHaveCount(3);
      await expect(page.getByRole('list', { name: 'Notes on This Page' }).getByRole('listitem')).toHaveCount(3);
      // The marks sit on the page, not off it.
      const box = await page.locator('.sp-work-page').boundingBox();
      for (const pin of await page.locator('.sp-work-over .sp-work-pin').all()) {
        const b = await pin.boundingBox();
        expect(b.x + b.width / 2).toBeGreaterThan(box.x);
        expect(b.x + b.width / 2).toBeLessThan(box.x + box.width);
        expect(b.y + b.height / 2).toBeLessThan(box.y + box.height);
      }
      await fits(page);
      await named(page);
      await contrast(page);
      // A note's number opens it on the page, where it is; a tap on the page shuts it.
      const pin = page.locator('.sp-work-over .sp-work-pin[data-note="2"]');
      await pin.click();
      await expect(page.locator('.sp-work-pop')).toHaveText('Label the membrane on one more cell.');
      await expect(page.locator('.sp-work-over .sp-work-pin[data-note="2"]')).toHaveAttribute('aria-expanded', 'true');
      await fits(page);
      await page.locator('.sp-work-page').click({ position: { x: 8, y: 8 } });
      await expect(page.locator('.sp-work-pop')).toHaveCount(0);
      const sw = page.getByRole('switch', { name: 'Show Marks' });
      await expect(sw).toHaveAttribute('aria-checked', 'true');
      await sw.click();
      await expect(sw).toHaveAttribute('aria-checked', 'false');
      await expect(sw).toBeFocused();
      await expect(page.getByRole('img', { name: 'Your page 1', exact: true })).toBeVisible();
      await expect(page.locator('.sp-work-over .sp-work-pin')).toHaveCount(0);
      await sw.click();
      await expect(page.locator('.sp-work-over .sp-work-pin')).toHaveCount(3);
      // Your Rubric and back: the pages stay where they were.
      await page.getByRole('button', { name: 'Your Rubric' }).click();
      await expect(page.locator('.sp-work-img')).toHaveCount(0);
      await workTab.click();
      await expect(workTab).toBeFocused();
      await expect(page.locator('.sp-work-over .sp-work-pin')).toHaveCount(3);
      expect(posts).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('Send Work off', () => {
  test.use(PHONE);

  test('#demo-card-no-send: Your Feedback is Your Rubric alone, with no Your Work', async ({ page }) => {
    // The plain #demo-card has Send Work on since Dec 5 2026; #demo-card-no-send is the sample with it off, as
    // every class starts. With nothing sent, there are no pages to show: no switch, no Your Work, only the cards.
    await page.goto('/s/#demo-card-no-send');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Student Number').fill('1234567');
    await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
    // The sample class has bulletins, so the page opens on them (B1g); Assignments is the next tab.
    await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
    await expect(page.getByRole('button', { name: /^To Do \d+$/ })).toBeVisible();
    await openLab(page);
    await expect(page.locator('.sp-fbr-cards .sp-fbr-card')).toHaveCount(2);
    await expect(page.locator('.sp-fbr-switch')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Your Work' })).toHaveCount(0);
    await expect(page.locator('.sp-work-inline')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /See Your Work/ })).toHaveCount(0);
  });
});
