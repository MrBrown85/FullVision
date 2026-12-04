import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { expect } from '@playwright/test';
import { TODAY, serve } from './student-card-fake.js';
import { WORK, fakeStudentSubmit, sampleCard } from '../tests/helpers/fake-student-submit.js';
import { pagesPdf } from '../tests/fixtures/pdf-fixtures.mjs';

/* Check and Send's screens as a real card draws them, for one piece, as markup to compare
   (e2e/student-send-kinds.spec.js against e2e/fixtures/send-released/, which
   scripts/capture-send-released.mjs takes from the released page, origin/production). Each screen is
   one fresh card: the ways in; a photo chosen (the page grid and Add Page or File); a Word file
   chosen (Check Your Writing: what came across, its picture, Edit and Send); an older .doc chosen
   (its card, with Send Just the File); a Word file with no words (its card, with Choose a PDF
   Instead); a Word file that lost its equation and highlighting (the amber row, with Hand In a PDF). Addresses made on the device (blob:) and the class's own ids
   are written the same every time. */

export const PHOTO = {
  name: 'cell-lab-cece-1.jpg',
  mimeType: 'image/jpeg',
  buffer: readFileSync(resolve('assets/sample-work/cell-lab-cece-1.jpg')),
};
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const LETTER = {
  name: 'mac-word-letter.docx',
  mimeType: DOCX,
  buffer: readFileSync('tests/fixtures/docx/mac-word-letter.docx'),
};
export const OLD_DOC = {
  name: 'letter old.doc',
  mimeType: 'application/msword',
  buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]),
};
const fflate = createRequire(resolve('package.json'))('./vendor/fflate/fflate.min.js');
const enc = s => new TextEncoder().encode(s);
/* A Word file with these paragraphs (as e2e/student-word-file.spec.js builds one). */
const docx = (name, body) => ({
  name,
  mimeType: DOCX,
  buffer: Buffer.from(
    fflate.zipSync({
      '[Content_Types].xml': enc(
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      ),
      '_rels/.rels': enc(
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      ),
      'word/document.xml': enc(
        '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
          'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><w:body>' +
          body +
          '</w:body></w:document>',
      ),
    }),
  ),
});
/* No words: it can't become writing, and its card offers Choose a PDF Instead. */
export const EMPTY = docx('Blank.docx', '<w:p/>');
/* An equation and highlighting: with Highlight and the equation reader off (writingMarks), they don't come across
   and Check Your Writing's amber row offers Hand In a PDF. */
export const MARKED = docx(
  'Lab Notes.docx',
  '<w:p><w:r><w:t xml:space="preserve">The answer is </w:t></w:r><m:oMath><m:r><m:t>x</m:t></m:r></m:oMath></w:p>' +
    '<w:p><w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr><w:t>Check this part.</w:t></w:r></w:p>',
);
export const PDF = { name: 'Poster.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pagesPdf(1)) };

const tidy = html =>
  html
    .replace(/blob:[^"]+/g, 'blob:x')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'id')
    .replace(/data-page="pg\d+"/g, 'data-page="pg"');

/* A real card on the sample class, its Science Fair Proposal taking work as `piece` says, open on
   Check and Send. Returns { fn, posts, errors }. */
export async function openFair(page, piece, opts = {}) {
  const fn = fakeStudentSubmit({
    cards: [sampleCard(TODAY)],
    sendWork: { [WORK.fair]: { open: true, ...piece } },
    ...(opts.more || {}),
  });
  if (opts.recList) fn.state.recList = opts.recList;
  const posts = await serve(page, fn, opts.serve || {});
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (opts.css) {
    await page.addInitScript(css => {
      document.addEventListener('DOMContentLoaded', () => {
        const s = document.createElement('style');
        s.textContent = css;
        document.head.appendChild(s);
      });
    }, opts.css);
  }
  await page.goto('/s/#P3R8-WDK4');
  await page.getByLabel('Student Number').fill('0123456');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await page.getByRole('button', { name: 'Coming Up 1' }).click();
  await page
    .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
    .getByRole('button', { name: 'Hand In My Work' })
    .click();
  await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
  return { fn, posts, errors };
}

const html = (page, sel) =>
  page
    .locator(sel)
    .evaluateAll(els => els.map(e => e.outerHTML).join('\n'))
    .then(tidy);

/* Each screen's markup, from a new page in the same browser for each. */
export async function screens(browser, use, piece) {
  const out = {};
  const fresh = async (marksOff = false) => {
    const ctx = await browser.newContext(use);
    const page = await ctx.newPage();
    if (marksOff) await page.addInitScript(() => localStorage.setItem('fv-build-writingMarks', '0'));
    await openFair(page, piece);
    return page;
  };
  let page = await fresh();
  out.start = await html(page, '.sp-send-start');
  await page.locator('.sp-send-start input.sp-send-input:not([capture])').setInputFiles(PHOTO);
  await expect(page.locator('.sp-send-page-img')).toHaveCount(1);
  out.photo = await html(page, '.sp-send-pages, .sp-send-foot');
  await page.context().close();

  page = await fresh();
  await page.locator('.sp-send-start input.sp-send-input:not([capture])').setInputFiles(LETTER);
  await expect(page.getByRole('heading', { name: 'Check Your Writing' })).toBeVisible();
  await expect(page.locator('.sp-wd-status')).toContainText('Saved');
  out.word = await html(page, '.sp-wd-said, .sp-wd-pics, .sp-wd-foot');
  await page.context().close();

  page = await fresh();
  await page.locator('.sp-send-start input.sp-send-input:not([capture])').setInputFiles(OLD_DOC);
  await expect(page.locator('.sp-wd-cant')).toBeVisible();
  out.cant = await html(page, '.sp-wd-cant');
  await page.context().close();

  page = await fresh();
  await page.locator('.sp-send-start input.sp-send-input:not([capture])').setInputFiles(EMPTY);
  await expect(page.locator('.sp-wd-cant')).toBeVisible();
  out.noWords = await html(page, '.sp-wd-cant');
  await page.context().close();

  page = await fresh(true);
  await page.locator('.sp-send-start input.sp-send-input:not([capture])').setInputFiles(MARKED);
  await expect(page.locator('.sp-wd-warn')).toBeVisible();
  out.missed = await html(page, '.sp-wd-warn');
  await page.context().close();
  return out;
}
