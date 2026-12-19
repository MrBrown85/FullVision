import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { PHONE, CHROMEBOOK, fits, named, contrast, shot } from './student-card-fake.js';

/* Word files become writing (s/send-word.ts, s/send-word-view.ts, s/send-word-from.ts, s/send-word-keep.ts,
   shared/word-writing.ts; docs/plans/word-files-plan.md), as Colin approved them after the student reviews of
   Dec 1 2026 (the board's artboards 63 to 67), in Demo Mode with Send Work on (#demo-card-send), against the built
   site with the live site's CSP. Nothing leaves the browser.

   - A real Mac Word file: Opening it, then Check Your Writing, saved at once (Saved · Not Sent Yet), the one line
     that opens What Changed, who else gets the file, its picture under the writing, Edit, Back, and Send.
   - Help: Where Is Your Work?, its tabs, and Paste It Here opening Write It Here.
   - An older .doc: its card, Paste It Here first, Choose Another File; then a Word file with tracked changes, a
     comment, an equation and highlighting: the amber row with Hand In a PDF, and Hand In a PDF sending a PDF instead.
   - Writing already started: Replace Your Writing?, Keep What I Have and Replace It.
   - Too long: Choose a PDF Instead.
   - At phone, Chromebook and phone-with-a-wide-font sizes, and under a 4x slower CPU. */

// eslint-disable-next-line no-undef
const fflate = require('../vendor/fflate/fflate.min.js');
const enc = s => new TextEncoder().encode(s);
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const fixture = name => ({ name, mimeType: DOCX, buffer: readFileSync(`tests/fixtures/docx/${name}`) });
const OLD_DOC = {
  name: 'letter old.doc',
  mimeType: 'application/msword',
  buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]),
};
/* Word encrypts a password-protected .docx into an OLE file. */
const LOCKED = { ...OLD_DOC, name: 'Essay (Protected).docx', mimeType: DOCX };
const PDF = { name: 'Letter.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') };
const TYPES =
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
const RELS =
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
/* A Word document with these paragraphs' XML. */
const built = (name, body) => ({
  name,
  mimeType: DOCX,
  buffer: Buffer.from(
    fflate.zipSync({
      '[Content_Types].xml': enc(TYPES),
      '_rels/.rels': enc(RELS),
      'word/document.xml': enc(
        '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
          'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><w:body>' +
          body +
          '</w:body></w:document>',
      ),
    }),
  ),
});
const MARKED = built(
  'Lab Notes.docx',
  '<w:p><w:r><w:t xml:space="preserve">The answer is </w:t></w:r><m:oMath><m:r><m:t>x</m:t></m:r></m:oMath></w:p>' +
    '<w:p><w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr><w:t>Check this part.</w:t></w:r></w:p>',
);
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
  await expect(page.getByRole('button', { name: 'Coming Up 1' })).toBeVisible();
  return { posts, errors };
}

async function checkAndSend(page, wide) {
  await page.getByRole('button', { name: 'Coming Up 1' }).click();
  if (wide) await page.locator('.sp-side-row', { hasText: 'Science Fair Proposal' }).click();
  await page
    .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
    .getByRole('button', { name: 'Hand In My Work' })
    .click();
  await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
}

const choose = (page, label, file) =>
  page.locator('label', { hasText: label }).locator('input').first().setInputFiles(file);

for (const [where, device, font] of [
  ['on a phone', PHONE, ''],
  ['on a Chromebook', CHROMEBOOK, ''],
  ['on a phone in a wide font', PHONE, WIDE],
]) {
  test.describe(where, () => {
    test.use(device);
    const wide = device === CHROMEBOOK;
    const tag = (wide ? 'chromebook' : 'phone') + (font ? '-wide' : '');

    test('a Word file: Check Your Writing, saved at once, What Changed, its picture, Edit, then sent', async ({
      page,
    }) => {
      const { posts, errors } = await demo(page);
      if (font) await page.addStyleTag({ content: font });
      await checkAndSend(page, wide);
      await expect(page.getByText('Photos, PDFs, or Word, PowerPoint or Excel files.')).toBeVisible();
      // One Help button, top right, 44 by 44; the two It's in … buttons are gone.
      const help = page.getByRole('button', { name: 'Help' });
      await expect(help).toBeVisible();
      expect(await help.evaluate(el => [el.offsetWidth, el.offsetHeight])).toEqual([44, 44]);
      await expect(page.getByRole('button', { name: /^It’s in / })).toHaveCount(0);
      await fits(page);
      await shot(page, tag + '-word-pick');
      // mammoth.js is not fetched until a Word file is chosen.
      expect(await page.evaluate(() => typeof window.mammoth)).toBe('undefined');
      await choose(page, 'Choose a File', fixture('mac-word-letter.docx'));

      await expect(page.getByRole('heading', { name: 'Check Your Writing' })).toBeVisible();
      await expect(page.getByText('From mac-word-letter.docx')).toBeVisible();
      await expect(page.locator('.sp-wd-status')).toHaveText('Saved · Not Sent Yet');
      const more = page.locator('.sp-wd-more');
      await expect(more.locator('summary')).toHaveText(/^All \d+ words came across\.What Changed$/);
      await expect(page.locator('.sp-wd-warn')).toHaveCount(0);
      await more.locator('summary').click();
      await expect(more.locator('li')).toHaveText([
        '1 picture goes after your writing, as photos.',
        'Fonts and colours were left out.',
      ]);
      await expect(page.getByText('Your teacher also gets mac-word-letter.docx.')).toBeVisible();
      const sheet = page.getByRole('article', { name: 'Your writing from the Word file' });
      await expect(sheet.locator('h1')).toHaveText('A Letter From the Home Front');
      await expect(sheet.locator('ul ul li')).toHaveText('We burn the fence');
      expect(await sheet.innerHTML()).not.toMatch(/style=|font|color|<img/i);
      await expect(page.getByRole('heading', { name: '1 Picture From Your File' })).toBeVisible();
      await expect(page.getByRole('img', { name: 'Picture 1' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Hand It In' })).toBeEnabled();
      await fits(page);
      await named(page);
      await contrast(page);
      await shot(page, tag + '-word-check');

      // Edit: the editor opens on the writing kept as the draft.
      await page.getByRole('button', { name: 'Edit' }).click();
      const editor = page.getByRole('textbox', { name: 'Your writing' });
      await expect(editor.locator('h1')).toHaveText('A Letter From the Home Front');
      await expect(page.locator('.sp-wr-status')).toHaveText('Saved');
      await page.getByRole('button', { name: 'Back' }).click();
      await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Your Writing' }).locator('.sp-wr-card-title')).toHaveText(
        'A Letter From the Home Front',
      );
      await expect(page.locator('.sp-send-pages .sp-send-page')).toHaveCount(1);
      await fits(page);

      await page.getByRole('button', { name: 'Hand It In' }).click();
      await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible();
      expect(posts).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('the ways in, and what is said', () => {
  test.use(PHONE);

  test('Help: Where Is Your Work? with its tabs, and Paste It Here opening Write It Here', async ({ page }) => {
    const { errors } = await demo(page);
    await checkAndSend(page, false);
    await page.getByRole('button', { name: 'Help' }).click();
    const sheet = page.getByRole('dialog', { name: 'Where Is Your Work?' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('heading', { name: 'Easiest: Copy and Paste' })).toBeVisible();
    await expect(sheet.getByText('Press and hold the words, tap Select All, then Copy.')).toBeVisible();
    await expect(sheet.getByRole('heading', { name: 'Or Hand It In as a Word File' })).toBeVisible();
    await fits(page);
    await named(page);
    await contrast(page);
    await shot(page, 'phone-word-from');
    await sheet.getByRole('tab', { name: 'Pages' }).click();
    await expect(sheet.getByRole('tab', { name: 'Pages' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Tap ⋯, then Export, then Word.')).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Help' }).click();
    await page.getByRole('tab', { name: 'Word' }).click();
    await page
      .getByRole('dialog', { name: 'Where Is Your Work?' })
      .getByRole('button', { name: 'Paste It Here' })
      .click();
    await expect(page.getByRole('textbox', { name: 'Your writing' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('an older .doc: Paste It Here first; then a Word file with an equation and highlighting, and Hand In a PDF', async ({
    page,
  }) => {
    // On by default since Dec 1 2026; this is the device that turned them off (?fv-build-off=keepFile,writingMarks),
    // the card as it was: a file kept as it is, and highlighting and equations left out.
    await page.addInitScript(() => {
      localStorage.setItem('fv-build-keepFile', '0');
      localStorage.setItem('fv-build-writingMarks', '0');
    });
    const { errors } = await demo(page);
    await checkAndSend(page, false);
    await choose(page, 'Choose a File', OLD_DOC);
    const cant = page.locator('.sp-wd-cant');
    await expect(cant.locator('.sp-wd-file-name')).toHaveText('letter old.doc');
    await expect(cant.locator('.sp-wd-cant-what')).toHaveText('An Older Word File');
    await expect(cant.locator('.sp-wd-cant-how')).toHaveText(
      'Open it in Word. Press and hold the words, tap Select All, then Copy. Come back and tap Paste It Here.',
    );
    await expect(cant.locator('button, label').first()).toHaveText('Paste It Here');
    await fits(page);
    await named(page);
    await contrast(page);
    await shot(page, 'phone-word-cant');

    await choose(page, 'Choose Another File', MARKED);
    await expect(page.getByRole('heading', { name: 'Check Your Writing' })).toBeVisible();
    await expect(page.locator('.sp-wd-warn-words')).toHaveText(
      '1 equation didn’t come across. Your highlighting was left out.',
    );
    await expect(page.locator('.sp-wd-more summary')).toHaveText(/^All \d+ words came across\.What Changed$/);
    await shot(page, 'phone-word-check-missed');
    await expect(page.locator('.sp-wd-status')).toHaveText('Saved · Not Sent Yet');
    // Hand In a PDF: the PDF goes in place of the writing from the Word file.
    await page.locator('label', { hasText: 'Hand In a PDF' }).locator('input').setInputFiles(PDF);
    await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Your Writing' })).toHaveCount(0);
    expect(errors.filter(e => !/PDF|pdf/.test(e))).toEqual([]);
  });

  test('with writing marks on, the default, an equation and highlighting come across and nothing is left out', async ({
    page,
  }) => {
    const { errors } = await demo(page);
    await checkAndSend(page, false);
    await choose(page, 'Choose a File', MARKED);
    await expect(page.getByRole('heading', { name: 'Check Your Writing' })).toBeVisible();
    await expect(page.locator('.sp-wd-warn')).toHaveCount(0);
    await expect(page.locator('.sp-wd-status')).toHaveText('Saved · Not Sent Yet');
    expect(errors.filter(e => !/PDF|pdf/.test(e))).toEqual([]);
  });

  test('writing already started: Replace Your Writing?, Keep What I Have, then Replace It', async ({ page }) => {
    await demo(page);
    await checkAndSend(page, false);
    await page.getByRole('button', { name: 'Write It Here' }).click();
    await expect(page.locator('.sp-wr-status')).toHaveText('Saved');
    await page.keyboard.type('My own start');
    await page.getByRole('button', { name: 'Back' }).click();
    const card = page.getByRole('region', { name: 'Your Writing' }).locator('.sp-wr-card-title');
    await expect(card).toHaveText('My own start');
    await choose(page, 'Choose a File', fixture('mac-word-tracked.docx'));
    const ask = page.getByRole('alertdialog', { name: 'Replace Your Writing?' });
    await expect(ask).toBeVisible();
    await expect(ask).toContainText('mac-word-tracked.docx would take its place.');
    // The day by hand, as the artboard has it: "Dec 3", never "Dec. 3".
    await expect(ask.locator('.sp-wd-ask-words')).toHaveText(
      /^You already have writing here, with changes you made on (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}\. mac-word-tracked\.docx would take its place\.$/,
    );
    await fits(page);
    await named(page);
    await shot(page, 'phone-word-replace');
    await ask.getByRole('button', { name: 'Keep What I Have' }).click();
    await expect(ask).toHaveCount(0);
    await expect(card).toHaveText('My own start');
    await choose(page, 'Choose a File', fixture('mac-word-tracked.docx'));
    await page
      .getByRole('alertdialog', { name: 'Replace Your Writing?' })
      .getByRole('button', { name: 'Replace It' })
      .click();
    await expect(page.getByRole('heading', { name: 'Check Your Writing' })).toBeVisible();
    await page.locator('.sp-wd-more summary').click();
    await expect(page.locator('.sp-wd-changed li')).toHaveText([
      'Fonts and colours were left out.',
      'Tracked changes are shown as accepted.',
      'Word comments were left out.',
    ]);
    // Back keeps the writing as it was saved.
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(card).toHaveText('Purewater boils at one hundred degrees. Ice melts at zero. Steam is a gas.');
  });

  test('longer than 60,000 characters: Paste It Here, then Choose a PDF Instead', async ({ page }) => {
    await demo(page);
    await checkAndSend(page, false);
    const long = built('Research Notes.docx', `<w:p><w:r><w:t>${'a'.repeat(30000)}</w:t></w:r></w:p>`.repeat(3));
    await choose(page, 'Choose a File', long);
    const cant = page.locator('.sp-wd-cant');
    await expect(cant.locator('.sp-wd-cant-what')).toHaveText('Longer Than 60,000 Characters');
    await expect(cant.locator('.sp-wd-cant-how')).toHaveText(
      'That is about 10,000 words. Copy just the part your teacher asked for, or send the whole thing as a PDF.',
    );
    await expect(cant.getByText('Choose a PDF Instead')).toBeVisible();
    await expect(cant.getByRole('button', { name: 'Paste It Here' })).toBeVisible();
  });

  test('a locked file: the copy steps in one sentence, Paste It Here, then Choose Another File', async ({ page }) => {
    await demo(page);
    await checkAndSend(page, false);
    await choose(page, 'Choose a File', LOCKED);
    const cant = page.locator('.sp-wd-cant');
    await expect(cant.locator('.sp-wd-cant-what')).toHaveText('This File Is Locked');
    await expect(cant.locator('.sp-wd-cant-how')).toHaveText(
      'Your school or a password locked it. Open it, then press and hold the words, tap Select All, then Copy.',
    );
    await expect(cant.locator('button, label').first()).toHaveText('Paste It Here');
    await expect(cant.locator('label', { hasText: 'Choose Another File' })).toBeVisible();
    await fits(page);
  });

  test('under a 4× slower CPU, the file opens and Check Your Writing comes up whole', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'the CPU slowdown is a Chromium (CDP) setting');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const { errors } = await demo(page);
    await checkAndSend(page, false);
    await choose(page, 'Choose a File', fixture('mac-word-letter.docx'));
    await expect(page.locator('.sp-wd-file-name')).toHaveText('Opening mac-word-letter.docx');
    await expect(page.locator('.sp-wd-file-what')).toHaveText('On this phone. It isn’t sent yet.');
    await expect(page.locator('[data-act="send-go"]')).toBeDisabled();
    await expect(page.locator('.sp-wd-status')).toHaveText('Saved · Not Sent Yet', { timeout: 20000 });
    await page.getByRole('button', { name: 'Hand It In' }).click();
    await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible({ timeout: 20000 });
    expect(errors).toEqual([]);
  });
});

for (const width of [320, 430]) {
  test.describe(`${width} px wide`, () => {
    test.use({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true });

    test('a locked file’s card, then Check Your Writing with something left out, fit', async ({ page }) => {
      // On by default since Dec 1 2026; this is the device that turned them off (?fv-build-off=keepFile,writingMarks),
      // the card as it was: a file kept as it is, and highlighting and equations left out.
      await page.addInitScript(() => {
        localStorage.setItem('fv-build-keepFile', '0');
        localStorage.setItem('fv-build-writingMarks', '0');
      });
      const { errors } = await demo(page);
      await checkAndSend(page, false);
      await choose(page, 'Choose a File', LOCKED);
      await expect(page.locator('.sp-wd-cant-what')).toHaveText('This File Is Locked');
      await fits(page);
      await shot(page, `${width}-word-cant-locked`);
      await choose(page, 'Choose Another File', MARKED);
      await expect(page.locator('.sp-wd-more summary')).toHaveText(/^All \d+ words came across\.What Changed$/);
      await expect(page.locator('.sp-wd-warn')).toBeVisible();
      await fits(page);
      await shot(page, `${width}-word-check-missed`);
      expect(errors.filter(e => !/PDF|pdf/.test(e))).toEqual([]);
    });
  });
}

/* Keep Pages and .doc (s/send-kept.ts, behind the build flag keepFile; Colin, Dec 1 2026): the card for a Pages or
   older Word file says the teacher gets the file, with Paste It Here first and Hand In Just the File second, and Send
   Just the File hands it in as it is (Demo Mode: nothing leaves the device). With the flag off the card is as it
   was (the .doc test above, and the line below). */
const PAGES_FILE = {
  name: 'Home Front Letter.pages',
  mimeType: 'application/vnd.apple.pages',
  buffer: Buffer.from(
    fflate.zipSync({ 'Index/Document.iwa': enc('iwa'), 'Metadata/Properties.plist': enc('<plist/>') }),
  ),
};
const REAL_DOC = {
  name: 'letter old.doc',
  mimeType: 'application/msword',
  buffer: readFileSync('tests/fixtures/doc/textutil-letter.doc'),
};
const KEEP_HOW = app =>
  'Your teacher gets this file, but it can’t become writing here, so your teacher can’t comment on it. For comments, open it in ' +
  app +
  '. Press and hold the words, tap Select All, then Copy. Come back and tap Paste It Here.';

test.describe('keep Pages and .doc (keepFile)', () => {
  test.use(PHONE);

  test('flag off: the card is as it was, with no Hand In Just the File', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('fv-build-keepFile', '0'));
    await demo(page);
    await checkAndSend(page, false);
    await choose(page, 'Choose a File', PAGES_FILE);
    const cant = page.locator('.sp-wd-cant');
    await expect(cant.locator('.sp-wd-cant-what')).toHaveText('A Pages File');
    await expect(cant.locator('.sp-wd-cant-how')).toHaveText(
      'Open it in Pages. Press and hold the words, tap Select All, then Copy. Come back and tap Paste It Here.',
    );
    await expect(cant.getByText('Hand In Just the File')).toHaveCount(0);
    await expect(cant.locator('label', { hasText: 'Choose Another File' })).toBeVisible();
  });

  for (const [what, file, app, tag] of [
    ['a Pages file', PAGES_FILE, 'Pages', 'pages'],
    ['an older Word file', REAL_DOC, 'Word', 'doc'],
  ]) {
    test(`${what}: Paste It Here, then Hand In Just the File, which hands it in`, async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('fv-build-keepFile', '1'));
      const { posts, errors } = await demo(page);
      await checkAndSend(page, false);
      await choose(page, 'Choose a File', file);
      const cant = page.locator('.sp-wd-cant');
      await expect(cant.locator('.sp-wd-file-name')).toHaveText(file.name);
      await expect(cant.locator('.sp-wd-cant-how')).toHaveText(KEEP_HOW(app));
      await expect(cant.locator('button, label')).toHaveText(['Paste It Here', 'Hand In Just the File']);
      await fits(page);
      await named(page);
      await contrast(page);
      await shot(page, 'phone-keep-' + tag);
      await cant.getByRole('button', { name: 'Hand In Just the File' }).click();
      await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible();
      await expect(page.locator('.sp-send-piece')).toHaveText('Science Fair Proposal');
      expect(posts).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
});

for (const [width, font] of [
  [320, ''],
  [430, ''],
  [375, WIDE],
]) {
  test.describe(`keepFile at ${width} px${font ? ' in a wide font' : ''}`, () => {
    test.use({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true });

    test('the Pages card fits, both buttons on screen', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('fv-build-keepFile', '1'));
      await demo(page);
      if (font) await page.addStyleTag({ content: font });
      await checkAndSend(page, false);
      await choose(page, 'Choose a File', PAGES_FILE);
      await expect(page.getByRole('button', { name: 'Hand In Just the File' })).toBeVisible();
      await fits(page);
      await shot(page, `${width}${font ? '-wide' : ''}-keep-pages`);
    });
  });
}
