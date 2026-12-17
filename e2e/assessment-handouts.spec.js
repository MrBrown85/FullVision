import { test, expect } from '@playwright/test';
import { pagesPdf } from '../tests/fixtures/pdf-fixtures.mjs';
import { appBooted } from './app-booted.js';

/* Handouts and Links (boards 3a and 3b of the Assessment Form canvas), in
   Demo Mode: on the assessment form, under the Description, a teacher adds
   a two-page PDF and a link, takes one off, and saves; Preview as Student
   then shows the handout's pages on the card to swipe through (the card is
   still to do; s/page-carousel.ts), a tap opening them in the page one at
   a time, and the link under For This Assignment, opening in a new tab.
   The pages are made from the PDF on this computer (shared/photo-shrink.ts,
   pdf.js) and kept in the photo queue. Nothing is sent. */

const CID = 'sci8';
const SHOTS = process.env.NIGHT_SHOTS || '';

async function demo(page) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(cid => getAssessments(cid).length > 0 && getStudents(cid).length > 0, CID);
}

// A piece the first student still has to do, that student, and the segment its card is on.
async function toDoPiece(page) {
  return page.evaluate(cid => {
    setStudentPageSwitch(cid, true);
    const st = sortStudents(getStudents(cid), 'lastName')[0];
    const built = StudentView.fromCache(cid, st.id);
    // Not a sample quiz (the quizCard switch adds three): their Quiz card has checks of its own on Save.
    const p = built.view.work.find(x => x.kind === 'due' && !/^sci8-quiz-/.test(x.id));
    return { sid: st.id, aid: p ? p.id : '', segment: p ? StudentPageView.segmentOf(p, built.view) : '' };
  }, CID);
}

async function editForm(page, aid) {
  await page.goto('/assignments?course=' + CID);
  await page.waitForSelector('#ac-' + aid);
  await page.evaluate(id => document.querySelector(`[data-action="editAssess"][data-aid="${id}"]`).click(), aid);
  await expect(page.locator('#af-desc')).toBeVisible();
}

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
  await expect(field.locator('.af-res-item')).toHaveCount(1, { timeout: 20000 });
  await expect(field.locator('.af-res-item').first()).toContainText('Density Lab Instructions · PDF · 2 pages');
}

// Saved with the assessment.
async function save(page, aid, count) {
  await page.locator('[data-action="saveEditAssess"]').click();
  await page.waitForFunction(
    ({ cid, aid, count }) => getAssessmentResources(cid, aid).length === count,
    { cid: CID, aid, count },
    { timeout: 15000 },
  );
}

/* One test was the form and the card together, and on a GitHub runner it ran out of its 30 s near the end, in
   Save to Phone or Back (issue #2049): about 25 to 31 s of work there, 5 s on a Mac. Each half is its own test. */
test('a teacher adds a handout and a link on the form, takes one off, and they are saved with the assessment', async ({
  page,
}) => {
  const { errors, posts } = watch(page);
  await page.setViewportSize({ width: 1366, height: 900 });
  await demo(page);

  // Off while the class's Student Page is off.
  const { aid, segment } = await toDoPiece(page);
  expect(aid).not.toBe('');
  expect(['outstanding', 'upcoming']).toContain(segment);
  await page.evaluate(cid => setStudentPageSwitch(cid, false), CID);
  await editForm(page, aid);
  await expect(page.locator('#af-res')).toHaveCount(0);
  await page.evaluate(cid => setStudentPageSwitch(cid, true), CID);
  await editForm(page, aid);

  // Right under the Description and its hint.
  const field = page.locator('.af-card-what #af-res');
  await expect(field.locator('.af-label')).toHaveText('Handouts and Links');
  await expect(field).toContainText('A PDF can have up to 20 pages.');
  const [hint, box] = await Promise.all([page.locator('#af-desc-hint').boundingBox(), field.boundingBox()]);
  expect(box.y).toBeGreaterThan(hint.y);
  expect(box.y - (hint.y + hint.height)).toBeLessThan(24);

  await addPdf(page, field);

  // + Add a Link: a web address only, then its name.
  await field.getByRole('button', { name: '+ Add a Link' }).click();
  const url = field.getByRole('textbox', { name: 'Web Address' });
  await expect(url).toBeFocused();
  await url.fill('javascript:alert(1)');
  await field.getByRole('button', { name: 'Add Link' }).click();
  await expect(field.locator('#af-res-msg')).toHaveText(
    'That isn’t a web address. Copy it from the browser’s address bar.',
  );
  await url.fill('https://www.britannica.com/science/density');
  await field.getByRole('textbox', { name: 'Name Students See (optional)' }).fill('Density');
  await field.getByRole('textbox', { name: 'Name Students See (optional)' }).press('Enter');
  await expect(field.locator('.af-res-linkrow')).toHaveCount(0);
  // Escape in the link row closes the row, not the form.
  await field.getByRole('button', { name: '+ Add a Link' }).click();
  await field.getByRole('textbox', { name: 'Web Address' }).fill('https://example.ca/extra');
  await field.getByRole('textbox', { name: 'Web Address' }).press('Escape');
  await expect(field.locator('.af-res-linkrow')).toHaveCount(0);
  await expect(page.locator('#af-desc')).toBeVisible();
  // One more link, then Remove.
  await field.getByRole('button', { name: '+ Add a Link' }).click();
  await field.getByRole('textbox', { name: 'Web Address' }).fill('https://example.ca/extra');
  await field.getByRole('button', { name: 'Add Link' }).click();
  await expect(field.locator('.af-res-item')).toHaveCount(3);
  await field.getByRole('button', { name: 'Remove example.ca/extra' }).click();
  await expect(field.locator('.af-res-item')).toHaveCount(2);
  await expect(field.locator('.af-res-item').nth(1)).toContainText('Density · britannica.com');
  if (SHOTS) await page.locator('.af-card-what').screenshot({ path: SHOTS + '/handouts-links-form-1366.png' });

  await save(page, aid, 2);
  // Opened again, the form shows them as saved.
  await editForm(page, aid);
  await expect(page.locator('#af-res .af-res-item')).toHaveCount(2);
  await page.locator('[data-action="cancelAssessForm"]').click();
  expect(posts).toEqual([]);
  expect(errors).toEqual([]);
});

test('the student sees the handout and the link on the card; the handout opens, prints and saves', async ({ page }) => {
  const { errors, posts } = watch(page);
  await page.setViewportSize({ width: 1366, height: 900 });
  await demo(page);
  const { sid, aid, segment } = await toDoPiece(page);
  const segmentName = new RegExp('^' + (segment === 'upcoming' ? 'Coming Up' : 'To Do') + ' \\d+$');
  await editForm(page, aid);
  const field = page.locator('.af-card-what #af-res');
  await addPdf(page, field);
  await field.getByRole('button', { name: '+ Add a Link' }).click();
  await field.getByRole('textbox', { name: 'Web Address' }).fill('https://www.britannica.com/science/density');
  await field.getByRole('textbox', { name: 'Name Students See (optional)' }).fill('Density');
  await field.getByRole('textbox', { name: 'Name Students See (optional)' }).press('Enter');
  await expect(field.locator('.af-res-item')).toHaveCount(2);
  await save(page, aid, 2);

  // Preview as Student: For This Assignment on the card.
  await page.goto('/dashboard?manage=student-page');
  await page.locator('#sp-preview-student').selectOption(sid);
  await page.getByRole('button', { name: 'Open Preview' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Chromebook' }).click();
  // The card is on To Do or Coming Up, by when it is due.
  await dialog.getByRole('button', { name: segmentName }).click();
  await dialog.locator('.sp-side-row[data-piece="' + aid + '"]').click();
  const card = dialog.locator('.sp-piece.sp-picked');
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
