import { saveWork } from './in-the-new-app.js';
import { test, expect } from '@playwright/test';
import { pagesPdf } from '../tests/fixtures/pdf-fixtures.mjs';
import { editHandouts, previewCard, toDoPiece } from './handouts-in-the-new-app.js';

/* Handouts and Links (boards 3a and 3b of the Assessment Form canvas), in
   Demo Mode: on the assessment form, under the Description, a teacher adds
   a two-page PDF and a link, takes one off, and saves; Preview as Student
   then shows the handout's pages on the card to swipe through (the card is
   still to do; s/page-carousel.ts), a tap opening them in the page one at
   a time, and the link under For This Assignment, opening in a new tab.
   The pages are made from the PDF on this computer (shared/photo-shrink.ts,
   pdf.js) and kept in the photo queue. Nothing is sent. */

const SHOTS = process.env.NIGHT_SHOTS || '';

// What the page logs: errors, and anything sent to Supabase (nothing should be: Demo Mode).
function watch(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const posts = [];
  page.on('request', r => {
    if (r.method() === 'POST' && /supabase/.test(r.url())) posts.push(r.url());
  });
  return { errors, posts };
}

// + Add a PDF on the form: two pages, named from the file.
async function addPdf(page, field) {
  const chooser = page.waitForEvent('filechooser');
  await field.getByRole('button', { name: '+ Add a File' }).click();
  await (
    await chooser
  ).setFiles({
    name: 'Density Lab Instructions.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(pagesPdf(2)),
  });
  await expect(field.getByRole('listitem')).toHaveCount(1, { timeout: 20000 });
  await expect(field.getByRole('listitem').first()).toContainText('Density Lab Instructions PDF · 2 pages');
}

test('the student sees the handout and the link on the card; the handout opens, prints and saves', async ({ page }) => {
  const { errors, posts } = watch(page);
  await page.setViewportSize({ width: 1366, height: 900 });
  const piece = await toDoPiece(page);
  const { aid } = piece;
  expect(aid).not.toBe('');
  const field = await editHandouts(page, piece.title);
  await addPdf(page, field);
  await field.getByRole('button', { name: '+ Add a Link' }).click();
  await field.getByRole('textbox', { name: 'Web Address' }).fill('https://www.britannica.com/science/density');
  await field.getByRole('textbox', { name: 'Name Students See (Optional)' }).fill('Density');
  await field.getByRole('textbox', { name: 'Name Students See (Optional)' }).press('Enter');
  await expect(field.getByRole('listitem')).toHaveCount(2);
  await saveWork(page);

  // Preview as Student: For This Assignment on the card.
  const { dialog, card } = await previewCard(page, piece);
  // The handout's pages on the card, each a real picture as the preview opens it.
  const car = card.locator('.sp-car');
  await expect(car.locator('.sp-car-slide')).toHaveCount(2);
  await expect(car.locator('.sp-car-count')).toHaveText('1 / 2');
  await expect(car.locator('.sp-car-caption')).toHaveText('Density Lab Instructions');
  await expect
    .poll(() =>
      car
        .locator('.sp-car-slide img')
        .first()
        .evaluate(img => img.complete && img.naturalWidth > 0),
    )
    .toBe(true);
  const handout = car.getByRole('button', { name: 'Density Lab Instructions, page 1 of 2. Open full size' });
  const block = card.locator('.sp-res');
  await expect(block.getByRole('heading', { name: 'For This Assignment' })).toBeVisible();
  await expect(block.getByRole('button')).toHaveCount(0);
  const link = block.getByRole('link', { name: /Density/ });
  await expect(link).toHaveAttribute('href', 'https://www.britannica.com/science/density');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(link).toContainText('britannica.com');
  if (SHOTS) await card.screenshot({ path: SHOTS + '/handouts-links-card-chromebook.png' });

  // The handout opens in the page, one page at a time, and Back goes to the card.
  await handout.click();
  const pane = dialog.locator('.sp-handout');
  await expect(pane.getByRole('heading', { name: 'Density Lab Instructions' })).toBeVisible();
  await expect(pane.locator('.sp-fb-sub')).toHaveText('Page 1 of 2');
  await expect(pane.locator('img.sp-work-img')).toHaveAttribute('src', /^blob:/);
  // The page is a real picture.
  await expect
    .poll(() => pane.locator('img.sp-work-img').evaluate(img => img.complete && img.naturalWidth > 0))
    .toBe(true);
  await pane.getByRole('button', { name: 'Next Page' }).click();
  await expect(pane.locator('.sp-fb-sub')).toHaveText('Page 2 of 2');
  if (SHOTS) await dialog.screenshot({ path: SHOTS + '/handouts-links-handout-chromebook.png' });
  // Print and Save to Phone work in the preview too: every page, nothing sent.
  await page.evaluate(() => {
    window.print = () => {
      window.__printed = document.querySelectorAll('body > .fv-print-sheet img.fv-print-page').length;
      setTimeout(() => window.dispatchEvent(new Event('afterprint')), 0);
    };
    navigator.canShare = () => true;
    navigator.share = async d => {
      window.__shared = {
        name: d.files[0].name,
        bytes: Array.from(new Uint8Array(await d.files[0].arrayBuffer())),
      };
    };
  });
  await pane.getByRole('button', { name: 'Save or Print' }).click();
  const sheet = dialog.getByRole('dialog', { name: 'Save or Print' });
  await expect(sheet.getByRole('button')).toHaveText(['Save to Phone', 'Print', 'Cancel']);
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await pane.getByRole('button', { name: 'Save or Print' }).click();
  await sheet.getByRole('button', { name: 'Print' }).click();
  await expect.poll(() => page.evaluate(() => window.__printed)).toBe(2);
  await pane.getByRole('button', { name: 'Save or Print' }).click();
  await sheet.getByRole('button', { name: 'Save to Phone' }).click();
  await expect.poll(() => page.evaluate(() => !!window.__shared)).toBe(true);
  const shared = await page.evaluate(() => window.__shared);
  expect(shared.name).toBe('Density Lab Instructions.pdf');
  const pdfText = Buffer.from(shared.bytes).toString('latin1');
  expect(pdfText.slice(0, 8)).toBe('%PDF-1.4');
  expect(pdfText).toContain('/Count 2');
  await pane.getByRole('button', { name: 'Back' }).click();
  await expect(dialog.locator('.sp-handout')).toHaveCount(0);
  await expect(dialog.locator('.sp-piece.sp-picked .sp-car')).toBeVisible();

  // On a phone too.
  await dialog.getByRole('radio', { name: 'Phone' }).click();
  await expect(dialog.locator('.sp-piece[data-piece="' + aid + '"] .sp-car-slide')).toHaveCount(2);
  await expect(dialog.locator('.sp-piece[data-piece="' + aid + '"] .sp-res-row')).toHaveCount(1);

  expect(posts).toEqual([]);
  expect(errors).toEqual([]);
});
