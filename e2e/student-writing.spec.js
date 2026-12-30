import { test, expect } from '@playwright/test';
import { madeUpPage } from './student-photo.js';
import { PHONE, CHROMEBOOK, fits, named, contrast, shot, logOut } from './student-card-fake.js';

/* Write Your Work, the student's editor (W4; s/writing.ts, s/writing-edit.ts, s/send-writing.ts), in Demo Mode with
   Send Work on (#demo-card-send) and the build flag studentWriting on, against the built site with the live
   site's CSP. A student opens Write It Here, types, formats, pastes, sees Saved, goes back to Check and Send, sees
   the writing's card, sends it, and finds the draft back after Unsend. Nothing leaves the browser. */

const FLAG = () => localStorage.setItem('fv-build-studentWriting', '1');

async function demo(page, flag = true) {
  const posts = [];
  page.on('request', req => {
    if (/functions\/v1\//.test(req.url())) posts.push(req.url());
  });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  if (flag) await page.addInitScript(FLAG);
  await page.goto('/s/#demo-card-send');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes' }).click();
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await expect(page.getByRole('button', { name: 'Coming Up 1' })).toBeVisible();
  return { posts, errors };
}

async function checkAndSend(page, wide) {
  await page.getByRole('button', { name: 'Coming Up 1' }).click();
  if (wide) await page.locator('.sp-side-row', { hasText: 'Science Fair Proposal' }).click();
  await page
    .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
    .getByRole('button', { name: 'Hand In Work' })
    .click();
  await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
}

async function editor(page) {
  await page.getByRole('button', { name: 'Write in FullVision' }).click();
  const sheet = page.getByRole('textbox', { name: 'Your writing' });
  await expect(sheet).toBeVisible();
  await expect(page.locator('.sp-wr-status')).toHaveText('Saved');
  await expect(sheet).toBeFocused();
  return sheet;
}

// The writing as the model reads it off the page: what is saved and sent.
const html = sheet => sheet.evaluate(el => WritingHtml.toHTML(WritingEdit.read(el)));

for (const [where, device] of [
  ['on a phone', PHONE],
  ['on a Chromebook', CHROMEBOOK],
]) {
  test.describe(where, () => {
    test.use(device);
    const wide = where === 'on a Chromebook';
    const tag = wide ? 'chromebook' : 'phone';

    test('Write in FullVision: typed, formatted, Saved, the card on Check and Send, sent, and back after Withdraw', async ({
      page,
    }) => {
      const { posts, errors } = await demo(page);
      await checkAndSend(page, wide);
      await expect(page.getByText('Photos, PDFs, or Word, PowerPoint or Excel files.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Hand In' })).toBeDisabled();
      const sheet = await editor(page);
      await expect(page.getByRole('heading', { name: 'Science Fair Proposal' })).toBeVisible();
      for (const name of [
        'Bold',
        'Italic',
        'Underline',
        'Heading',
        'Smaller Heading',
        'Bulleted List',
        'Numbered List',
        'Table',
      ]) {
        await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
      }
      // Every status the editor shows, in order (the bar is drawn again on a press, so it is looked up each time).
      await page.evaluate(() => {
        window.__statuses = [];
        setInterval(() => {
          const t = (document.querySelector('.sp-wr-status') || {}).textContent;
          if (t !== window.__statuses[window.__statuses.length - 1]) window.__statuses.push(t);
        }, 20);
      });
      await page.keyboard.type('Plants and Light');
      await page.getByRole('button', { name: 'Heading', exact: true }).click();
      await page.keyboard.press('End');
      await page.keyboard.press('Enter');
      await page.keyboard.type('I will grow beans in ');
      await page.keyboard.press('ControlOrMeta+b');
      await page.keyboard.type('three');
      await page.keyboard.press('ControlOrMeta+b');
      await page.keyboard.type(' kinds of light.');
      await expect(page.getByRole('button', { name: 'Bold', exact: true })).toHaveAttribute('aria-pressed', 'false');
      // Saving… a moment after typing stops, then Saved.
      await expect.poll(() => page.evaluate(() => window.__statuses)).toContain('Saving…');
      await expect(page.locator('.sp-wr-status')).toHaveText('Saved');
      expect(await html(sheet)).toBe(
        '<h1>Plants and Light</h1><p>I will grow beans in <strong>three</strong> kinds of light.</p>',
      );
      await fits(page);
      // Every button of the toolbar is inside it, none off the edge.
      const out = await page.evaluate(() => {
        const bar = document.querySelector('.sp-wr-tools').getBoundingClientRect();
        return [...document.querySelectorAll('.sp-wr-tool')].filter(
          b => b.getBoundingClientRect().right > bar.right + 0.5,
        ).length;
      });
      expect(out).toBe(0);
      await named(page);
      await contrast(page);
      await shot(page, tag + '-w4-editor');

      // Done, filled, with a tick, at the top right: saves and goes back, as the back arrow does.
      const done = page.getByRole('button', { name: 'Done', exact: true });
      await expect(done).toBeVisible();
      expect(await done.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(0, 102, 204)');
      await done.click();
      await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
      // Something is added: Hand It In is the only filled button; the ways in are tinted.
      const filled = await page.evaluate(() =>
        [...document.querySelectorAll('.sp-main button, .sp-main label.sp-btn')]
          .filter(e => getComputedStyle(e).backgroundColor === 'rgb(0, 102, 204)')
          .map(e => e.textContent.trim()),
      );
      expect(filled).toEqual(['Hand In']);
      const card = page.getByRole('region', { name: 'Writing' });
      await expect(card.locator('.sp-wr-card-title')).toHaveText('Plants and Light');
      await expect(card.locator('.sp-wr-card-lines')).toHaveText('I will grow beans in three kinds of light.');
      await expect(page.getByRole('button', { name: 'Write in FullVision' })).toHaveCount(0);
      await fits(page);
      await shot(page, tag + '-w4-check-and-send');
      // Edit opens the same writing.
      await card.getByRole('button', { name: 'Edit Your Writing' }).click();
      await expect(sheet).toContainText('three kinds of light.');
      await page.getByRole('button', { name: 'Back' }).click();

      await page.getByRole('button', { name: 'Hand In' }).click();
      await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible();
      await page.getByRole('button', { name: 'Back to Assignments' }).click();
      await page.getByRole('button', { name: /^My Learning/ }).click();
      await page.locator('.sp-ml-work .sp-ml-row', { hasText: 'Science Fair Proposal' }).click();
      await page.getByRole('button', { name: 'Withdraw' }).click();
      await page.getByRole('button', { name: 'Withdraw', exact: true }).last().click();
      // Unsend puts the writing back as the draft.
      await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
      await checkAndSend(page, wide);
      await expect(page.getByRole('region', { name: 'Writing' }).locator('.sp-wr-card-title')).toHaveText(
        'Plants and Light',
      );
      expect(posts).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('Replace', () => {
  test.use(PHONE);

  test('opens with the writing handed in, and a photo alone goes beside it, not in its place', async ({ page }) => {
    const { posts, errors } = await demo(page);
    await checkAndSend(page, false);
    await editor(page);
    await page.keyboard.type('Beans lean to the light');
    await page.getByRole('button', { name: 'Back' }).click();
    const card = page.getByRole('region', { name: 'Writing' });
    const handIn = async () => {
      await page.getByRole('button', { name: 'Hand In' }).click();
      await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible();
      await page.getByRole('button', { name: 'Back to Assignments' }).click();
      await page.getByRole('button', { name: /^My Learning/ }).click();
      await page.locator('.sp-ml-work .sp-ml-row', { hasText: 'Science Fair Proposal' }).click();
    };
    const replace = async () => {
      await page.getByRole('button', { name: 'Replace Photos' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Replace Photos' }).click();
      await expect(card).toContainText('Beans lean to the light');
    };
    await handIn();
    await replace();
    const { file } = await madeUpPage(page);
    await page.locator('input.sp-send-input:not([capture])').first().setInputFiles(file);
    await expect(page.getByRole('button', { name: 'Hand In' })).toBeEnabled();
    await handIn();
    await replace();
    await card.getByRole('button', { name: 'Edit Your Writing' }).click();
    await expect(page.getByRole('textbox', { name: 'Your writing' })).toHaveText('Beans lean to the light');
    expect(posts).toEqual([]);
    expect(errors).toEqual([]);
  });
});

test.describe('the editor', () => {
  test.use(CHROMEBOOK);

  test('a paste from Google Docs keeps bold, a list and a heading, and drops fonts and colours', async ({ page }) => {
    await demo(page);
    await checkAndSend(page, true);
    const sheet = await editor(page);
    await sheet.evaluate(el => {
      const data = new DataTransfer();
      data.setData(
        'text/html',
        '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1">' +
          '<h1 dir="ltr"><span style="font-size:20pt;font-family:Arial;color:#ff0000;">My Title</span></h1>' +
          '<p dir="ltr"><span style="font-weight:700;font-family:Comic Sans MS;">Bold</span><span style="color:#00f"> words</span></p>' +
          '<ul><li aria-level="1"><p><span>One</span></p></li><li aria-level="2"><p><span>Two</span></p></li></ul></b>',
      );
      data.setData('text/plain', 'My Title\nBold words\nOne\nTwo');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await expect(sheet.locator('h1')).toHaveText('My Title');
    await expect(sheet.locator('strong')).toHaveText('Bold');
    await expect(sheet.locator(':scope > ul > li')).toHaveCount(1);
    await expect(sheet.locator('ul ul > li')).toHaveText('Two');
    expect(await html(sheet)).not.toMatch(/style|font|color|span(?! class="wm-link")/);
    await expect(page.locator('.sp-wr-status')).toHaveText('Saved');
  });

  test('Tab indents a list item; a table: Tab moves to the next cell and adds a row after the last', async ({
    page,
  }) => {
    await demo(page);
    await checkAndSend(page, true);
    const sheet = await editor(page);
    await page.getByRole('button', { name: 'Bulleted List', exact: true }).click();
    await page.keyboard.type('First');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Second');
    await page.keyboard.press('Tab');
    await expect(sheet.locator('ul ul > li')).toHaveText('Second');
    await page.keyboard.press('Shift+Tab');
    await expect(sheet.locator('ul ul')).toHaveCount(0);
    await page.getByRole('button', { name: 'Table', exact: true }).click();
    await expect(sheet.locator('table tr')).toHaveCount(2);
    await page.keyboard.type('a');
    await page.keyboard.press('Tab');
    await page.keyboard.type('b');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(sheet.locator('table tr')).toHaveCount(3);
    await expect(sheet.locator('td').nth(0)).toHaveText('a');
    await expect(sheet.locator('td').nth(1)).toHaveText('b');
  });

  test('a paste past 60,000 characters is refused with a plain sentence; the count shows from 55,000', async ({
    page,
  }) => {
    await demo(page);
    await checkAndSend(page, true);
    const sheet = await editor(page);
    const paste = text =>
      sheet.evaluate((el, t) => {
        const data = new DataTransfer();
        data.setData('text/plain', t);
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      }, text);
    await paste('x'.repeat(56000));
    await expect(page.locator('.sp-wr-count')).toHaveText('56,000 of 60,000');
    await paste('y'.repeat(5000));
    await expect(page.getByRole('alert').filter({ hasText: 'This text is too long to paste here.' })).toHaveText(
      'This text is too long to paste here. There is room for 4,000 more characters.',
    );
    expect(await sheet.evaluate(el => el.textContent.length)).toBe(56000);
  });

  test('a sign-out (Sign Out) empties the editor, and nothing of the writing is kept on the device', async ({
    page,
  }) => {
    await demo(page);
    await checkAndSend(page, true);
    await editor(page);
    await page.keyboard.type('Secret words ZQX');
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Back' }).click();
    const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(kept).not.toContain('ZQX');
    await logOut(page);
    await expect(page.locator('.sp-wr-sheet')).toHaveCount(0);
    const after = await page.evaluate(
      () => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }),
    );
    expect(after).not.toContain('ZQX');
  });

  test('typing under a 4× slower CPU: every letter lands and Saved comes after it stops', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'the slowdown is Chromium’s (CDP)');
    await demo(page);
    await checkAndSend(page, true);
    const sheet = await editor(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const words = 'The beans under the blue light grew the tallest by the end of week three.';
    await page.keyboard.type(words, { delay: 15 });
    await expect(page.locator('.sp-wr-status')).toHaveText('Saved', { timeout: 15000 });
    await expect(sheet).toHaveText(words);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });
});

/* The editor and its card fit on a phone, an iPad mini and a school Dell, in the page's font and in a wide one
   (the Linux runners' font, and teachers' Windows laptops and Chromebooks, are much wider than a Mac's). */
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
for (const [size, viewport] of [
  ['a phone', { width: 375, height: 812 }],
  ['an iPad mini', { width: 744, height: 1133 }],
  ['a Dell', { width: 1366, height: 657 }],
]) {
  for (const wide of [false, true]) {
    test(`fits on ${size}${wide ? ' in a wide font' : ''}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await demo(page);
      if (wide) await page.addStyleTag({ content: WIDE });
      await checkAndSend(page, viewport.width >= 900);
      await editor(page);
      await page.keyboard.type('A Very Long Title For My Science Fair Proposal About Beans');
      await fits(page);
      const fit = await page.evaluate(() => {
        const bar = document.querySelector('.sp-wr-tools').getBoundingClientRect();
        const head = document.querySelector('.sp-wr-head').getBoundingClientRect();
        const status = document.querySelector('.sp-wr-status').getBoundingClientRect();
        return {
          tools: [...document.querySelectorAll('.sp-wr-tool')].filter(
            b => b.getBoundingClientRect().right > bar.right + 0.5,
          ).length,
          status: status.right <= head.right + 0.5 && status.width > 0,
        };
      });
      expect(fit).toEqual({ tools: 0, status: true });
      await page.getByRole('button', { name: 'Back' }).click();
      await fits(page);
      const card = await page.evaluate(() => {
        const c = document.querySelector('.sp-wr-card').getBoundingClientRect();
        const e = document.querySelector('.sp-wr-edit').getBoundingClientRect();
        return e.right <= c.right + 0.5 && e.left >= c.left;
      });
      expect(card).toBe(true);
    });
  }
}
