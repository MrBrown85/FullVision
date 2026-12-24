// The rebuilt Dashboard's row under the cards (features/dashboard/web/MiddleRow.tsx): the Inbox, Bulletins and
// Competencies. Each test names the lines of docs/plans/dashboard-parity.md it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { server, workSeed } from './work-stand-in.js';

const inbox = page => page.getByRole('region', { name: 'Inbox' });
const flags = page => page.getByRole('button', { name: /^(Flag|Unflag)/ });

test('a picture that could not load is asked for again by itself at the next change (E10)', async ({ page }) => {
  await server(page, workSeed(1), 0);
  let isDown = true;
  let refused = 0;
  await page.route('https://e2e-test.supabase.co/storage/sign/**', route => {
    if (!isDown) return route.fallback();
    refused += 1;
    return route.fulfill({ status: 500, body: '' });
  });
  await page.goto(NEW_APP + '/dashboard');
  await expect.poll(() => refused).toBeGreaterThan(1); // the small one, then the whole one
  await expect(inbox(page).locator('img')).toHaveCount(0);
  isDown = false;
  await flags(page).first().click();
  await expect(inbox(page).locator('img').first()).toBeVisible();
});
