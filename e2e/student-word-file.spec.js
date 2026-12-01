import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { PHONE, CHROMEBOOK, fits, named, contrast, shot } from './student-card-fake.js';

/* Word files become writing (s/send-word.js, s/send-word-view.js, shared/word-writing.js; docs/plans/
   word-files-plan.md), in Demo Mode with Send Work on (#demo-card-send), against the built site with the live
   site's CSP. A student chooses a real Mac Word file, sees Check Your Writing, edits it and sends it with its
   picture as a photo; an older .doc shows its steps; tracked changes and a comment are named; writing already
   started is said to be replaced. Nothing leaves the browser. */

const fixture = name => ({
  name,
  mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  buffer: readFileSync(`tests/fixtures/docx/${name}`),
});
const OLD_DOC = {
  name: 'letter old.doc',
  mimeType: 'application/msword',
  buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]),
};
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function demo(page) {
  const posts = [];
  page.on('request', req => {
    if (/functions\/v1\/|supabase/.test(req.url())) posts.push(req.url());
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
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await expect(page.getByRole('button', { name: 'Upcoming 1' })).toBeVisible();
  return { posts, errors };
}

async function checkAndSend(page, wide) {
  await page.getByRole('button', { name: 'Upcoming 1' }).click();
  if (wide) await page.locator('.sp-side-row', { hasText: 'Science Fair Proposal' }).click();
  await page
    .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
    .getByRole('button', { name: 'Send My Work' })
    .click();
  await expect(page.getByRole('heading', { name: 'Check and Send' })).toBeVisible();
}

const choose = (page, label, file) => page.locator('label', { hasText: label }).locator('input').setInputFiles(file);

for (const [where, device, font] of [
  ['on a phone', PHONE, ''],
  ['on a Chromebook', CHROMEBOOK, ''],
  ['on a phone in a wide font', PHONE, WIDE],
]) {
  test.describe(where, () => {
    test.use(device);
    const wide = device === CHROMEBOOK;
    const tag = (wide ? 'chromebook' : 'phone') + (font ? '-wide' : '');

    test('a Word file: Check Your Writing, Edit, then sent as writing with its picture as a photo', async ({
      page,
    }) => {
      const { posts, errors } = await demo(page);
      if (font) await page.addStyleTag({ content: font });
      await checkAndSend(page, wide);
      await expect(page.getByText('Photos, PDFs or Word files.')).toBeVisible();
      // mammoth.js is not fetched until a Word file is chosen.
      expect(await page.evaluate(() => typeof window.mammoth)).toBe('undefined');
      await choose(page, 'Choose a File', fixture('mac-word-letter.docx'));

      await expect(page.getByRole('heading', { name: 'Check Your Writing' })).toBeVisible();
      await expect(page.getByText('From mac-word-letter.docx')).toBeVisible();
      const said = page.locator('.sp-wd-said li');
      await expect(said).toHaveText([
        /^\d+ words came across\.$/,
        '1 picture goes along as photos.',
        'Fonts and colours were left out.',
      ]);
      const sheet = page.getByRole('article', { name: 'Your writing from the Word file' });
      await expect(sheet.locator('h1')).toHaveText('A Letter From the Home Front');
      await expect(sheet.locator('h2')).toHaveText('Montreal, May 1917');
      await expect(sheet.locator('ul ul li')).toHaveText('We burn the fence');
      await expect(sheet.locator('table tr')).toHaveCount(2);
      expect(await sheet.innerHTML()).not.toMatch(/style=|font|color|<img/i);
      await expect(page.getByRole('button', { name: 'Send My Writing and 1 Photo' })).toBeEnabled();
      await fits(page);
      await named(page);
      await contrast(page);
      await shot(page, tag + '-word-check');

      // Edit: the editor opens on the writing from the file, kept as the draft.
      await page.getByRole('button', { name: 'Edit' }).click();
      const editor = page.getByRole('textbox', { name: 'Your writing' });
      await expect(editor.locator('h1')).toHaveText('A Letter From the Home Front');
      await expect(page.locator('.sp-wr-status')).toHaveText('Saved');
      await page.getByRole('button', { name: 'Back' }).click();
      await expect(page.getByRole('heading', { name: 'Check and Send' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Your Writing' }).locator('.sp-wr-card-title')).toHaveText(
        'A Letter From the Home Front',
      );
      await expect(page.locator('.sp-send-pages .sp-send-page')).toHaveCount(1);
      await fits(page);

      await page.getByRole('button', { name: 'Send My Writing and 1 Photo' }).click();
      await expect(page.getByRole('heading', { name: 'Sent to Your Teacher' })).toBeVisible();
      expect(posts).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('files that can’t, and what is said', () => {
  test.use(PHONE);

  test('an older .doc shows its steps and Choose Another File; a Word file with tracked changes and a comment says so', async ({
    page,
  }) => {
    const { errors } = await demo(page);
    await checkAndSend(page, false);
    await choose(page, 'Choose a File', OLD_DOC);
    const cant = page.locator('.sp-wd-cant');
    await expect(cant).toBeVisible();
    await expect(cant.locator('.sp-wd-file-name')).toHaveText('letter old.doc');
    await expect(cant.locator('.sp-wd-cant-what')).toHaveText('An Older Word File');
    await expect(cant.locator('.sp-wd-cant-how')).toHaveText(
      'Open it in Word and save it as a Word Document (.docx). Then choose it here.',
    );
    await fits(page);
    await named(page);
    await contrast(page);
    await shot(page, 'phone-word-cant');

    await choose(page, 'Choose Another File', fixture('mac-word-tracked.docx'));
    await expect(page.getByRole('heading', { name: 'Check Your Writing' })).toBeVisible();
    await expect(page.locator('.sp-wd-said li')).toHaveText([
      '14 words came across.',
      'Fonts and colours were left out.',
      'Tracked changes are shown as accepted.',
      'Word comments were left out.',
    ]);
    await expect(page.getByRole('button', { name: 'Send My Writing', exact: true })).toBeVisible();
    // Back: nothing kept.
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByRole('heading', { name: 'Check and Send' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Your Writing' })).toHaveCount(0);
    await expect(page.locator('.sp-wd-cant')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('writing already started: the Word file is said to take its place, and Back keeps the old writing', async ({
    page,
  }) => {
    await demo(page);
    await checkAndSend(page, false);
    await page.getByRole('button', { name: 'Write It Here' }).click();
    await expect(page.locator('.sp-wr-status')).toHaveText('Saved');
    await page.keyboard.type('My own start');
    await expect(page.locator('.sp-wr-status')).toHaveText('Saved');
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByRole('region', { name: 'Your Writing' }).locator('.sp-wr-card-title')).toHaveText(
      'My own start',
    );
    await choose(page, 'Choose a File', fixture('mac-word-tracked.docx'));
    await expect(page.getByRole('heading', { name: 'Check Your Writing' })).toBeVisible();
    await expect(page.locator('.sp-wd-said li').last()).toHaveText('This takes the place of the writing you started.');
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByRole('region', { name: 'Your Writing' }).locator('.sp-wr-card-title')).toHaveText(
      'My own start',
    );
  });

  test('under a 4× slower CPU, the file is read and Check Your Writing comes up whole', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'the CPU slowdown is a Chromium (CDP) setting');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const { errors } = await demo(page);
    await checkAndSend(page, false);
    await choose(page, 'Choose a File', fixture('mac-word-letter.docx'));
    // While it is read: the file's card, and Send waits.
    await expect(page.locator('.sp-wd-file-what')).toHaveText('Turning it into writing on this device…');
    await expect(page.locator('[data-act="send-go"]')).toBeDisabled();
    await expect(page.getByRole('heading', { name: 'Check Your Writing' })).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole('button', { name: 'Send My Writing and 1 Photo' })).toBeEnabled();
    await page.getByRole('button', { name: 'Send My Writing and 1 Photo' }).click();
    await expect(page.getByRole('heading', { name: 'Sent to Your Teacher' })).toBeVisible({ timeout: 20000 });
    expect(errors).toEqual([]);
  });
});
