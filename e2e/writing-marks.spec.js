import { test, expect } from '@playwright/test';
import { cancelledSwLoad } from './webkit-sw-cancel.js';
import { fits, named, contrast } from './student-card-fake.js';
import { appBooted } from './app-booted.js';

/* Writing marks (W1 of docs/plans/audio-submissions-plan.md; artboard 74): Highlight, Superscript, Subscript and
   the Symbols panel in Write It Here, behind the build flag writingMarks, in Demo Mode against the built site with
   the live site's CSP. Phone widths 320 to 430, in the page's font and in a wide stand-in; the same spec runs in
   WebKit (the webkit-student project). With the flag off the toolbar is the one before, and nothing with the new
   keys can be saved. */

const SHOTS = process.env.FV_SHOTS || '';
const WIDE_FONT =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

// eslint-disable-next-line no-undef
const fflate = require('../vendor/fflate/fflate.min.js');
const enc = s => new TextEncoder().encode(s);
/* A Word file with these paragraphs' XML (as e2e/student-word-file.spec.js builds them). */
const wordFile = (name, body) => ({
  name,
  mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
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
const mr = t => `<m:r><m:t>${t}</m:t></m:r>`;
const LAB = wordFile(
  'Density Lab.docx',
  '<w:p><w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr><w:t>The density was 2.7 g/cm</w:t></w:r>' +
    '<w:r><w:rPr><w:highlight w:val="yellow"/><w:vertAlign w:val="superscript"/></w:rPr><w:t>3</w:t></w:r></w:p>' +
    `<w:p><w:r><w:t xml:space="preserve">So </w:t></w:r><m:oMath><m:sSup><m:e>${mr('x')}</m:e><m:sup>${mr('2')}</m:sup></m:sSup>${mr('+3x−4=0')}</m:oMath></w:p>` +
    `<w:p><m:oMath><m:m><m:mr><m:e>${mr('1')}</m:e><m:e>${mr('0')}</m:e></m:mr></m:m></m:oMath></w:p>`,
);

/* FV_SLOW=4 runs the whole spec with the CPU slowed four times (Chromium), as GitHub's runners are. */
test.beforeEach(async ({ page, browserName }) => {
  if (!process.env.FV_SLOW || browserName !== 'chromium') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_SLOW) });
});

async function demo(page, marks = true, write = true) {
  const posts = [];
  page.on('request', req => {
    if (/functions\/v1\//.test(req.url())) posts.push(req.url());
  });
  const errors = [];
  page.on('pageerror', e => cancelledSwLoad(e) || errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(on => {
    localStorage.setItem('fv-build-studentWriting', '1');
    localStorage.setItem('fv-build-writingMarks', on ? '1' : '0');
  }, marks);
  await page.goto('/s/#demo-card-send');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: 'Coming Up 1' }).click();
  await page
    .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
    .getByRole('button', { name: 'Hand In My Work' })
    .click();
  if (!write) return { posts, errors };
  await page.getByRole('button', { name: 'Write It Here' }).click();
  const sheet = page.getByRole('textbox', { name: 'Your writing' });
  await expect(sheet).toBeFocused();
  await expect(page.locator('.sp-wr-status')).toHaveText('Saved');
  return { sheet, posts, errors };
}

// The writing as the model reads it off the page: what is saved and sent.
const html = sheet => sheet.evaluate(el => WritingHtml.toHTML(WritingEdit.read(el)));
const doc = sheet => sheet.evaluate(el => WritingEdit.read(el));
const btn = (page, name) => page.getByRole('button', { name, exact: true });

/* The caret, or a selection, put on the first line at code-unit offsets (Home and End don't move it on a Mac). */
const put = (sheet, a, b) =>
  sheet.evaluate(
    (el, [a, b]) => WritingEdit.place(el, { line: 0, offset: a }, b === undefined ? null : { line: 0, offset: b }),
    [a, b],
  );

/* Selects `n` characters back from the caret, by keyboard. */
async function selectBack(page, n) {
  for (let i = 0; i < n; i++) await page.keyboard.press('Shift+ArrowLeft');
}

/* Every tool, the colour row and the symbols are inside the screen and inside their boxes; nothing scrolls sideways. */
async function allInside(page) {
  await fits(page);
  const out = await page.evaluate(() => {
    const w = window.innerWidth;
    const bad = [];
    for (const el of document.querySelectorAll('.sp-wr-tool, .sp-wr-key, .sp-wr-tab')) {
      if (el.offsetParent === null) continue;
      const r = el.getBoundingClientRect();
      if (r.left < -0.5 || r.right > w + 0.5) bad.push(el.getAttribute('aria-label') || el.textContent);
      // The words inside a key or tab fit inside it.
      if (el.scrollWidth > el.clientWidth + 1)
        bad.push('words of ' + (el.getAttribute('aria-label') || el.textContent));
    }
    return bad;
  });
  expect(out).toEqual([]);
}

test.describe('with writingMarks off', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('the toolbar is the one before, and a run with h, sup or sub is neither kept nor accepted', async ({ page }) => {
    const { sheet, errors } = await demo(page, false);
    const names = await page
      .locator('.sp-wr-tools button')
      .evaluateAll(bs => bs.map(b => b.getAttribute('aria-label')));
    expect(names).toEqual([
      'Bold',
      'Italic',
      'Underline',
      'Heading',
      'Smaller Heading',
      'Bulleted List',
      'Numbered List',
      'Table',
    ]);
    await expect(page.locator('.sp-wr-bar, .sp-wr-sym, .sp-wr-hl')).toHaveCount(0);
    const rule = await page.evaluate(() => ({
      refused: WritingRule.validate({ v: 1, blocks: [{ t: 'p', c: [{ x: 'a', h: 'y' }] }] }),
      kept: WritingRule.normalize({ v: 1, blocks: [{ t: 'p', c: [{ x: 'a', h: 'y', sup: true }] }] }),
      pasted: WritingPaste.fromHTML('<p><mark>m</mark>x<sup>2</sup></p>'),
      outline: document.documentElement.classList.contains('wm-marks-on'),
    }));
    expect(rule.refused).toEqual(expect.any(String));
    expect(rule.kept).toEqual({ v: 1, blocks: [{ t: 'p', c: [{ x: 'a' }] }] });
    expect(rule.pasted).toEqual({ v: 1, blocks: [{ t: 'p', c: [{ x: 'mx2' }] }] });
    expect(rule.outline).toBe(false);
    await page.keyboard.type('x');
    await page.keyboard.press('ControlOrMeta+.');
    await page.keyboard.type('2');
    expect(await html(sheet)).toBe('<p>x2</p>');
    expect(errors).toEqual([]);
  });
});

for (const width of [320, 375, 430]) {
  test.describe(`at ${width} px`, () => {
    test.use({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });

    test('Highlight, Superscript, Subscript and Symbols: kept, saved, said, and all in view', async ({ page }) => {
      const { sheet, posts, errors } = await demo(page);
      for (const name of ['Highlight', 'Superscript', 'Subscript', 'Symbols'])
        await expect(btn(page, name)).toBeVisible();
      await allInside(page);

      // Subscript on words selected: H2O.
      await page.keyboard.type('Water is H2O');
      await page.keyboard.press('ArrowLeft');
      await selectBack(page, 1);
      await btn(page, 'Subscript').click();
      expect(await html(sheet)).toBe('<p>Water is H<sub>2</sub>O</p>');
      await expect(btn(page, 'Subscript')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.sp-wr-say')).toHaveText('Subscript On');

      // Superscript for what is typed next, from the keys: cm then ⌘. then 3.
      await put(sheet, 12);
      await page.keyboard.type(' in 1 cm');
      await page.keyboard.press('ControlOrMeta+.');
      await page.keyboard.type('3');
      await expect(btn(page, 'Superscript')).toHaveAttribute('aria-pressed', 'true');
      expect(await html(sheet)).toBe('<p>Water is H<sub>2</sub>O in 1 cm<sup>3</sup></p>');

      // Highlight the word Water, yellow, then green; the colour button says which.
      await put(sheet, 0, 5);
      await btn(page, 'Highlight').click();
      await expect(page.getByRole('group', { name: 'Highlight Colours' })).toBeVisible();
      await allInside(page);
      await btn(page, 'Yellow').click();
      await expect(page.locator('.sp-wr-say')).toHaveText('Highlighted Yellow');
      await expect(sheet.locator('mark.wm-hl-y')).toHaveText('Water');
      await expect(btn(page, 'Yellow')).toHaveAttribute('aria-pressed', 'true');
      await btn(page, 'Green').click();
      await expect(sheet.locator('mark.wm-hl-g')).toHaveText('Water');
      const body = await doc(sheet);
      expect(body.blocks[0].c[0]).toEqual({ x: 'Water', h: 'g' });
      expect(await page.evaluate(d => WritingRule.validate(d), body)).toBeNull();

      // Symbols: the panel, its four tabs, a symbol typed at the caret, and Recent.
      await put(sheet, 21);
      await btn(page, 'Symbols').click();
      const panel = page.getByRole('region', { name: 'Symbols' });
      await expect(panel).toBeVisible();
      await expect(page.getByRole('group', { name: 'Highlight Colours' })).toBeHidden();
      await expect(panel.getByRole('tab')).toHaveText(['Math', 'Greek', 'Arrows', 'Recent']);
      await expect(panel.getByRole('tab', { name: 'Math' })).toHaveAttribute('aria-selected', 'true');
      await expect(panel.getByRole('button')).toHaveCount(24);
      await allInside(page);
      await named(page);
      await panel.getByRole('button', { name: 'Plus or Minus', exact: true }).click();
      await expect(sheet).toContainText('cm3±');
      await expect(sheet).toBeFocused();
      await panel.getByRole('tab', { name: 'Greek' }).click();
      await panel.getByRole('button', { name: 'Small Delta', exact: true }).click();
      await panel.getByRole('tab', { name: 'Recent' }).click();
      await expect(panel.getByRole('button')).toHaveText(['δ', '±']);
      expect(await page.evaluate(() => localStorage.getItem('fv-writing-recent-symbols'))).toBe('["δ","±"]');
      await allInside(page);
      await contrast(page);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/74-write-tools-${width}.png` });

      await expect(page.locator('.sp-wr-status')).toHaveText('Saved');
      const saved = await doc(sheet);
      expect(await page.evaluate(d => WritingRule.validate(d), saved)).toBeNull();
      expect(posts).toEqual([]);
      expect(errors).toEqual([]);
    });

    test('in a wide font every tool, colour, tab and symbol still fits', async ({ page }) => {
      await page.addInitScript(css => {
        document.addEventListener('DOMContentLoaded', () => {
          const s = document.createElement('style');
          s.textContent = css;
          document.head.appendChild(s);
        });
      }, WIDE_FONT);
      await demo(page);
      await allInside(page);
      await btn(page, 'Highlight').click();
      await allInside(page);
      await btn(page, 'Symbols').click();
      for (const tab of ['Math', 'Greek', 'Arrows', 'Recent']) {
        await page.getByRole('tab', { name: tab }).click();
        await allInside(page);
      }
    });
  });
}

test.describe('by keyboard', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('Tab to Symbols, arrows between tabs, Enter types a symbol and the focus stays; Escape closes', async ({
    page,
  }) => {
    const { sheet } = await demo(page);
    await page.keyboard.type('Area is 4 m');
    await btn(page, 'Symbols').focus();
    await page.keyboard.press('Enter');
    await expect(btn(page, 'Symbols')).toHaveAttribute('aria-expanded', 'true');
    const math = page.getByRole('tab', { name: 'Math' });
    await math.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Greek' })).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(math).toBeFocused();
    await expect(math).toHaveAttribute('aria-selected', 'true');
    const times = page.getByRole('button', { name: 'Times', exact: true });
    await times.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(times).toBeFocused();
    await expect(sheet).toHaveText('Area is 4 m××');
    await expect(page.locator('.sp-wr-say')).toHaveText('× Typed');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('region', { name: 'Symbols' })).toBeHidden();
    await expect(btn(page, 'Symbols')).toBeFocused();
    // Superscript from the toolbar by keyboard: the page's selection is put back first.
    await sheet.focus();
    await put(sheet, 11, 13);
    await btn(page, 'Superscript').focus();
    await page.keyboard.press('Enter');
    await expect(btn(page, 'Superscript')).toBeFocused();
    expect(await html(sheet)).toBe('<p>Area is 4 m<sup>××</sup></p>');
    // Ctrl or ⌘ Shift H highlights in the last colour, and takes it off again.
    await sheet.focus();
    await put(sheet, 0, 13);
    await page.keyboard.press('ControlOrMeta+Shift+H');
    await expect(sheet.locator('mark.wm-hl-y')).toHaveCount(2);
    await expect(page.locator('.sp-wr-say')).toHaveText('Highlighted Yellow');
    await page.keyboard.press('ControlOrMeta+Shift+H');
    await expect(sheet.locator('mark')).toHaveCount(0);
    await expect(page.locator('.sp-wr-say')).toHaveText('Highlight Removed');
  });
});

test.describe('pastes and how marks look', () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test('a paste from Google Docs keeps its highlight and superscript; a web page’s grey does not become one', async ({
    page,
  }) => {
    const { sheet } = await demo(page);
    await sheet.evaluate(el => {
      const data = new DataTransfer();
      data.setData(
        'text/html',
        '<b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr">' +
          '<span style="background-color:#ffff00;">key</span><span style="background-color:transparent;"> term, x</span>' +
          '<span style="vertical-align:super;">2</span><span style="background-color:#f1f3f4;"> code</span>' +
          '<span style="background-color:#00ffff;"> sky</span></p></b>',
      );
      data.setData('text/plain', 'key term, x2 code sky');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    });
    expect((await doc(sheet)).blocks).toEqual([
      {
        t: 'p',
        c: [{ x: 'key', h: 'y' }, { x: ' term, x' }, { x: '2', sup: true }, { x: ' code' }, { x: ' sky', h: 'b' }],
      },
    ]);
  });

  test('a teacher’s comment on writing is an outline, never a fill; a highlight keeps dark words', async ({ page }) => {
    await demo(page);
    const look = await page.evaluate(() => {
      const box = document.createElement('div');
      box.className = 'sp-wr-returned';
      // html-safe: fixed test markup.
      box.innerHTML = '<p><mark class="wm-hl wm-hl-y"><mark class="wc-mark is-start is-end">key</mark></mark> idea</p>';
      document.body.appendChild(box);
      const c = getComputedStyle(box.querySelector('.wc-mark'));
      const h = getComputedStyle(box.querySelector('.wm-hl'));
      return {
        bg: c.backgroundColor,
        line: c.boxShadow,
        hl: h.backgroundColor,
        ink: h.color,
      };
    });
    expect(look).toEqual({
      bg: 'rgba(0, 0, 0, 0)',
      line: 'rgb(138, 75, 0) 0px 0px 0px 2px inset',
      hl: 'rgb(255, 241, 118)',
      ink: 'rgb(29, 29, 31)',
    });
  });

  test('Check Your Writing from Word (64): the highlight and cm³ come across, x² + 3x − 4 = 0 as text, a matrix named with Hand In a PDF', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { errors } = await demo(page, true, false);
    await page.locator('label', { hasText: 'Choose a File' }).locator('input').first().setInputFiles(LAB);
    await expect(page.getByRole('heading', { name: 'Check Your Writing' })).toBeVisible();
    await expect(page.locator('.sp-wd-warn-words')).toHaveText('1 equation didn’t come across.');
    await expect(page.locator('.sp-wd-warn').getByText('Hand In a PDF')).toBeVisible();
    const words = page.locator('.sp-wd-sheet-words');
    await expect(words.locator('mark.wm-hl-y')).toHaveText(['The density was 2.7 g/cm', '3']);
    await expect(words.locator('mark.wm-hl-y sup')).toHaveText('3');
    await expect(words.locator('p').nth(1)).toHaveText('So x2 + 3x − 4 = 0');
    await expect(words.locator('p').nth(1).locator('sup')).toHaveText('2');
    await fits(page);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/64-word-check.png` });
    expect(errors).toEqual([]);
  });
});

test.describe('the teacher’s grader', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('shows the student’s highlight and raised text, and its comments as outlines, never a fill', async ({
    page,
  }) => {
    const errors = [];
    page.on('pageerror', e => cancelledSwLoad(e) || errors.push(String(e)));
    await page.addInitScript(() => {
      localStorage.setItem('fv-build-studentWriting', '1');
      localStorage.setItem('fv-build-writingMarks', '1');
    });
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await appBooted(page);
    await page.waitForFunction(() => getAssessments(getActiveCourse()).some(a => a.id === 'sci8a4'));
    // Fatima's report: its question highlighted green, and the ° of °C raised, as a student could.
    await page.evaluate(() => {
      const cid = getActiveCourse();
      const work = getCourseSubmissions(cid);
      const sub = work.submissions.find(s => s.id === 'demo-sub-st8-sci8a4');
      const body = sub.writing.body;
      body.blocks[2].c = [
        { x: 'What happens to the temperature of water ', h: 'g' },
        { x: 'while it melts and boils?' },
      ];
      // The words stay the same, so the sample's comments stay on theirs.
      body.blocks[4].rows[0][1].c = [
        { x: 'Temperature (', b: true },
        { x: '°', b: true, sup: true },
        { x: 'C)', b: true },
      ];
      saveDemoStudentWork(cid, work);
    });
    await page.evaluate(r => window.Router.navigate(r), '/gradebook');
    await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
    const cell = page.locator('.gb-scores-cell[data-sid="st8"][data-aid="sci8a4"]');
    await cell.scrollIntoViewIfNeeded();
    await cell.click();
    const box = page.locator('#grader-overlay .grader-work-writing');
    await expect(box.locator('td sup')).toHaveText('°');
    await expect(box.locator('mark.wm-hl-g')).toContainText('What happens to the temperature of water');
    const marks = await box.locator('.wc-mark').evaluateAll(ms =>
      ms.map(m => {
        const c = getComputedStyle(m);
        return [c.backgroundColor, /rgb\(138, 75, 0\) 0px 2px 0px 0px inset/.test(c.boxShadow)];
      }),
    );
    expect(marks.length).toBeGreaterThan(0);
    for (const m of marks) expect(m).toEqual(['rgba(0, 0, 0, 0)', true]);
    if (SHOTS) {
      await page
        .locator('#grader-overlay .grader-dialog')
        .evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
      await page.screenshot({ path: `${SHOTS}/74-grader-1440.png` });
    }
    expect(errors).toEqual([]);
  });
});
