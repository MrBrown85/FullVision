import { test, expect } from '@playwright/test';
import { PHONE, CHROMEBOOK, fits, named, contrast } from './student-card-fake.js';

/* Reflect on Feedback (S10-F1 and S10-F2), in Demo Mode with Send Work and
   Reflect on Feedback on (#demo-card-reflect), against the built site with
   the live site's CSP: the three steps and Reflection Sent, the teacher's
   answer, the plan on the next piece, and Did You Do It? on Check and
   Send. Nothing leaves the browser. */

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
  await page.goto('/s/#demo-card-reflect');
  // The sample quiz is due today, so it would be the next piece and take the plan (Q6).
  await page.evaluate(() => (StudentPage.demoQuiz = () => []));
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  // The sample class has bulletins, so the page opens on them (B1g); Assignments is the next tab.
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await expect(page.getByRole('button', { name: /^To Do \d+$/ })).toBeVisible();
  return { posts, errors };
}

// A card on Coming Up: picked from the list on a Chromebook; on a phone the cards are one under another.
async function showUpcoming(page, title) {
  await page.getByRole('button', { name: /^Coming Up \d+$/ }).click();
  if (await page.locator('.sp-side').isVisible()) {
    await page.locator('.sp-side-row', { hasText: title }).click();
  } else {
    await page.locator('.sp-piece', { hasText: title }).scrollIntoViewIfNeeded();
  }
}

// Your Feedback opens from the piece's row in My Learning's Your Work.
async function openFeedback(page, title) {
  await page.locator('.sp-tab[data-tab="learning"]:visible').click();
  await page.locator('.sp-ml-row[data-act="feedback"]', { hasText: title }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeFocused();
}

for (const [where, device] of [
  ['on a phone', PHONE],
  ['on a Chromebook', CHROMEBOOK],
]) {
  test.describe(where, () => {
    test.use(device);

    test('Reflect on Feedback: Yes, a plan, Reflection Sent; the plan is on the next piece', async ({ page }) => {
      const { posts, errors } = await demo(page);
      await openFeedback(page, 'Cell Microscope Lab');
      await page.getByRole('button', { name: 'Reflect on Feedback' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Reflect on Feedback' })).toBeFocused();
      const sense = page.getByRole('radiogroup', { name: 'Does the feedback make sense?' });
      await sense.getByRole('radio', { name: 'Yes' }).click();
      await expect(sense.getByRole('radio', { name: 'Yes' })).toHaveAttribute('aria-checked', 'true');
      await page.getByRole('button', { name: 'Next time I’ll…' }).click();
      const plan = page.getByLabel('What will you do next time?');
      await expect(plan).toBeFocused();
      await plan.pressSequentially('label every part before I colour it.');
      // Send pinned at the bottom; on a Chromebook the teacher's words sit left of the steps (the boards).
      // On a phone the row is pinned again once the keyboard's Done lets go of the field
      // (s/student.css, typing on a phone; e2e/student-keyboard-unpin.spec.js).
      if (where === 'on a phone') await plan.blur();
      await expect(page.getByRole('button', { name: 'Send Reflection' })).toBeInViewport();
      if (where === 'on a Chromebook') {
        const said = await page.locator('.sp-reflect-said').boundingBox();
        const step = await page.locator('.sp-reflect-step').first().boundingBox();
        expect(said.x + said.width).toBeLessThanOrEqual(step.x);
      }
      await fits(page);
      await named(page);
      await contrast(page);
      await page.getByRole('button', { name: 'Send Reflection' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Reflection Sent' })).toBeFocused();
      await expect(page.getByText('Next time I’ll label every part before I colour it.')).toBeVisible();
      await page.getByRole('button', { name: 'Done', exact: true }).last().click();
      await expect(page.getByRole('button', { name: 'Your Reflection' })).toBeFocused();
      expect(posts).toEqual([]);
      expect(errors).toEqual([]);
    });

    test('the teacher answered; Does It Make Sense Now? Yes', async ({ page }) => {
      const { posts, errors } = await demo(page);
      await openFeedback(page, 'Energy Transfer Investigation');
      await page.getByRole('button', { name: 'Your Teacher Answered' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Your Teacher Answered' })).toBeFocused();
      await expect(
        page.getByText('A pattern is what keeps happening across your whole table.', { exact: false }),
      ).toBeVisible();
      await fits(page);
      await named(page);
      await contrast(page);
      await page
        .getByRole('radiogroup', { name: 'Does it make sense now?' })
        .getByRole('radio', { name: 'Yes' })
        .click();
      await expect(page.getByText('Your teacher will see that it makes sense now.')).toBeVisible();
      expect(posts).toEqual([]);
      expect(errors).toEqual([]);
    });

    test('Check and Send asks Did You Do It? under the plan', async ({ page }) => {
      const { errors } = await demo(page);
      await showUpcoming(page, 'Science Fair Proposal');
      const card = page.locator('.sp-piece', { hasText: 'Science Fair Proposal' });
      await expect(card.getByRole('heading', { name: 'Your Plan From Last Time' })).toBeVisible();
      await card.getByRole('button', { name: 'Hand In My Work' }).click();
      const ask = page.getByRole('radiogroup', { name: 'Did you follow your plan?' });
      await expect(ask.getByRole('radio')).toHaveText(['Yes', 'Partly', 'Not This Time']);
      await ask.getByRole('radio', { name: 'Partly' }).click();
      await expect(ask.getByRole('radio', { name: 'Partly' })).toHaveAttribute('aria-checked', 'true');
      await fits(page);
      await contrast(page);
      expect(errors).toEqual([]);
    });
  });
}
