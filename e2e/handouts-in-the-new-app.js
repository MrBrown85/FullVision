/* Handouts, from the new app's assessment form to Preview as Student, in Demo Mode's Science 8. For
   assessment-handouts-student.spec.js and assessment-handout-files.spec.js. */
import { expect } from '@playwright/test';
import { demoOnAComputer, editWork, NEW_APP, openPreview } from './in-the-new-app.js';

/** Demo Mode, and a piece the first student still has to do: that student's name, the piece, and the segment its card is on.
    The frame a handout opens in and what reads a book are the site's own files, which the app's server here has not. */
export async function toDoPiece(page) {
  const site = `http://localhost:${process.env.PORT || 8347}`;
  for (const path of ['/shared/handout-frame.html', '/vendor/fflate/fflate.min.js'])
    await page.context().route(NEW_APP + path, async route => {
      await route.fulfill({ response: await route.fetch({ url: site + path }) });
    });
  await demoOnAComputer(page);
  const dialog = await openPreview(page);
  const name = (await dialog.getByRole('heading', { name: /^Previewing as/ }).innerText()).replace(
    /^Previewing as /,
    '',
  );
  await dialog.getByRole('radio', { name: 'Chromebook' }).click();
  await dialog.getByRole('button', { name: /^To Do \d+$/ }).click();
  // Not a sample quiz: their card has no handouts.
  const row = dialog.locator('.sp-side-row[data-piece]').filter({ hasNotText: 'Quiz' }).first();
  const aid = await row.getAttribute('data-piece');
  await row.click();
  const title = (await dialog.locator('.sp-piece.sp-picked').getByRole('heading').first().innerText()).trim();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  return { name, aid, title, segment: 'todo' };
}

/** Opens the piece's form. Gives back its Handouts and Links. */
export async function editHandouts(page, title) {
  await editWork(page, title);
  const field = page.getByRole('group', { name: 'Handouts and Links' });
  await expect(field).toBeVisible();
  return field;
}

/** Preview as Student on a Chromebook, as that student, at the piece's card. */
export async function previewCard(page, { name, aid, segment }) {
  await openPreview(page);
  const dialog = page.getByRole('dialog', { name: 'Previewing as ' + name });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('radio', { name: 'Chromebook' }).click();
  // The card is on To Do or Coming Up, by when it is due.
  const tab = segment === 'upcoming' ? 'Coming Up' : 'To Do';
  await dialog.getByRole('button', { name: new RegExp('^' + tab + ' \\d+$') }).click();
  await dialog.locator('.sp-side-row[data-piece="' + aid + '"]').click();
  return { dialog, card: dialog.locator('.sp-piece.sp-picked') };
}
