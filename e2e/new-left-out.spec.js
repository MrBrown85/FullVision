// A student left out by Choose Students, in Demo Mode: what the form says, and what View as Student shows them
// (docs/plans/assignments-parity.md, L2 L39). Colin's rule: they don't see the work
// (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 3).
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

test.use({ viewport: { width: 1440, height: 900 } });

const WORK = 'Only Some of You';
const button = (page, name) => page.getByRole('button', { name, exact: true });

/** The work's title in one student's own page, opened from Bulletins. */
async function titleSeenBy(page, name) {
  await page.goto(NEW_APP + '/bulletins?course=sci8');
  await page.getByRole('complementary', { name: 'Student roster' }).getByRole('link', { name }).click();
  await expect(page).toHaveURL(/\/student/);
  await page.getByRole('link', { name: 'Bulletins', exact: true }).click();
  await button(page, 'View as Student').click();
  const preview = page.getByRole('dialog', { name: new RegExp(`Previewing as ${name}`) });
  await preview.getByRole('button', { name: 'Assignments' }).click();
  await expect(preview.getByRole('button', { name: 'Hand In Work' }).first()).toBeVisible(); // the rest of their work is there
  return preview.getByText(WORK);
}

test('says who sees it, and shows it to a chosen student and not to one left out (L2 L39)', async ({ page }) => {
  await openDemo(page);
  await page.goto(NEW_APP + '/assignments/new?course=sci8');
  await page.getByLabel('Assignment Title').fill(WORK);
  await page.getByLabel('Category', { exact: true }).selectOption('Labs & Investigations');
  await page.getByRole('group', { name: 'Scoring' }).getByRole('button', { name: 'Points' }).click();
  await page.getByLabel('Due Date (Optional)').fill(''); // To Do, not Coming Up
  await button(page, 'All 27 Students').click();
  const chips = page.getByRole('region', { name: 'Choose Students' });
  await chips.getByRole('button', { name: /Cece Adeyemi/ }).click();
  await chips.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Only the 26 students chosen see it.')).toBeVisible();
  await button(page, 'Create Assessment').click();
  await expect(page.getByRole('heading', { name: 'New Assessment' })).toHaveCount(0);

  await expect(await titleSeenBy(page, 'Noor')).not.toHaveCount(0);
  await expect(await titleSeenBy(page, 'Cece')).toHaveCount(0);
});
