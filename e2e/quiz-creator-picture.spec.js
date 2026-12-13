import { test, expect } from '@playwright/test';
import { cancelledSwLoad } from './webkit-sw-cancel.js';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* A picture on a question in the Quiz Creator (Quiz Answers Board, Stage 4, slice T6; board Types2), behind the
   quizTypes build switch, in Demo Mode: the sample quiz Reading a Plant Trial's picture with its Description; Add
   Picture, Choose Picture and the picture made 1600 px WebP on the device; Description Needed until it is written,
   and the save waiting until then; the picture kept by Save Changes and there when the quiz opens again; Remove; a
   HEIC this browser cannot open named plainly; Paste; Preview as a Student with View Full Size; the card's By
   Question and Class Results showing it; and the open question fitting at 1280 and 769 in the page's font and a wide
   one. The student's side: e2e/quiz-picture.spec.js. QUIZ_SHOTS=<folder> keeps a picture of each. */

const AID = 'sci8-quiz-bean-trial';
const SAMPLE_WORDS = /^Bar graph of the bean plants after three weeks/;

async function teacherDemo(page, more = []) {
  await page.addInitScript(
    flags => flags.forEach(f => localStorage.setItem('fv-build-' + f, '1')),
    ['quizzes', 'quizCreator2', 'quizTypes', 'quizCard', ...more],
  );
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  await page.evaluate(() => setStudentPageSwitch('sci8', true));
  await page.goto('/assignments?course=sci8');
  await expect(page.locator('#app-loading')).toHaveCount(0);
  await page.waitForSelector('[data-action="showNewForm"]');
}
const openQuiz = page =>
  page.evaluate(aid => document.querySelector('[data-action="editAssess"][data-aid="' + aid + '"]').click(), AID);
const openQuestion = (page, n) =>
  page
    .locator('.quiz-row')
    .nth(n - 1)
    .click();

/** A PNG of w × h made in the page, as a file to choose. */
async function png(page, w, h) {
  const data = await page.evaluate(
    ([w, h]) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d');
      x.fillStyle = '#e8f0fe';
      x.fillRect(0, 0, w, h);
      x.fillStyle = '#0a84ff';
      x.fillRect(w / 4, h / 4, w / 2, h / 2);
      return c.toDataURL('image/png').split(',')[1];
    },
    [w, h],
  );
  return { name: 'Tray Graph.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

/** What the page holds of a picture shown in the open editor: its size and type, from its own bytes. */
function shown(page) {
  return page.evaluate(async () => {
    const img = document.querySelector('.quiz-edit .sp-quiz-pic-img');
    const pid = img && img.getAttribute('data-pic-img');
    const blob = pid ? await QuizPictures.open('sci8', pid) : null;
    const bits = blob ? await createImageBitmap(blob) : null;
    return { pid, type: blob && blob.type, bytes: blob && blob.size, w: bits && bits.width, h: bits && bits.height };
  });
}

test.describe('a picture on a question, in the Quiz Creator', () => {
  test.use({ serviceWorkers: 'block', bypassCSP: true });
  test.beforeEach(async ({ page }) => demoStudentPageOff(page));

  test('the sample’s picture and its Description, Preview as a Student and View Full Size', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => cancelledSwLoad(e) || errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 900 });
    await teacherDemo(page);
    await openQuiz(page);
    await openQuestion(page, 2);
    const ed = page.locator('.quiz-edit');
    await expect(ed.locator('.qz-pic .sp-quiz-pic-img')).toHaveAttribute('src', /.+/);
    await expect(ed.locator('.qz-pic .sp-quiz-pic-img')).toHaveAttribute('alt', SAMPLE_WORDS);
    await expect(ed.getByRole('textbox', { name: 'Description for Screen Readers' })).toHaveValue(SAMPLE_WORDS);
    await expect(ed.locator('.qz-pic-need')).toBeHidden();
    await expect(ed.locator('[data-qpic="add"]')).toHaveCount(0);
    await expect(ed.getByRole('button', { name: 'Replace Picture' })).toBeVisible();
    await expect(ed.getByRole('button', { name: 'Remove Picture' })).toBeVisible();
    // Preview as a Student: under the question's words, with View Full Size.
    await page.locator('[data-qc="preview"]').click();
    const pq = page.locator('.qz-pv-q').filter({ hasText: 'What was different between the two trays?' });
    const pic = pq.locator('.sp-quiz-pic');
    await expect(pic.locator('img')).toHaveAttribute('alt', SAMPLE_WORDS);
    const zoom = pic.getByRole('button', { name: 'View Full Size' });
    expect((await zoom.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await zoom.click();
    const big = page.getByRole('dialog', { name: 'Picture, Full Size' });
    await expect(big).toBeVisible();
    await expect(big.getByRole('button', { name: 'Close' })).toBeFocused();
    await expect(big.locator('img')).toHaveAttribute('alt', SAMPLE_WORDS);
    await page.keyboard.press('Escape');
    await expect(big).toHaveCount(0);
    await expect(zoom).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('Add Picture: chosen, made 1600 px WebP, Description Needed until written, kept by Save Changes', async ({
    page,
    browserName,
  }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', e => cancelledSwLoad(e) || errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 900 });
    await teacherDemo(page);
    await openQuiz(page);
    await openQuestion(page, 4);
    const ed = page.locator('.quiz-edit');
    await ed.getByRole('button', { name: 'Add Picture' }).click();
    const drop = ed.locator('.qz-pic-drop');
    await expect(drop).toContainText('Paste, Drop or Choose a Picture');
    await expect(drop.getByRole('button', { name: 'Choose Picture' })).toBeFocused();
    // Cancel Picture puts Add Picture back.
    await drop.getByRole('button', { name: 'Cancel Picture' }).click();
    await expect(ed.getByRole('button', { name: 'Add Picture' })).toBeFocused();
    await ed.getByRole('button', { name: 'Add Picture' }).click();
    await ed.locator('[data-qpic-file]').setInputFiles(await png(page, 3000, 2000));
    const words = ed.getByRole('textbox', { name: 'Description for Screen Readers' });
    await expect(words).toBeFocused();
    await expect(words).toHaveAttribute('aria-invalid', 'true');
    await expect(ed.locator('.qz-pic-need')).toBeVisible();
    await expect(ed.locator('.qz-pic-need')).toHaveText('Description Needed');
    const one = await shown(page);
    // WebP; Safari's engine cannot make WebP from a canvas, so there it is a JPEG made the same way.
    expect(one.type).toBe(browserName === 'webkit' ? 'image/jpeg' : 'image/webp');
    expect([one.w, one.h]).toEqual([1600, 1067]);
    expect(one.bytes).toBeLessThanOrEqual(2097152);
    // Done with no Description: the row says what is missing.
    await ed.locator('[data-qc="done"]').click();
    await expect(page.locator('.quiz-row').nth(3)).toContainText('Write a Description for Screen Readers.');
    await openQuestion(page, 4);
    await words.fill('Bar graph of Tray A and Tray B.');
    await expect(ed.locator('.qz-pic-need')).toBeHidden();
    await expect(words).not.toHaveAttribute('aria-invalid', 'true');
    await page.locator('[data-action="saveEditAssess"]').click();
    await expect(page.locator('.quiz-edit, .qz')).toHaveCount(0);
    // Open again: the picture and its words are there.
    await openQuiz(page);
    await openQuestion(page, 4);
    await expect(ed.locator('.qz-pic .sp-quiz-pic-img')).toHaveAttribute('src', /^blob:/);
    await expect(words).toHaveValue('Bar graph of Tray A and Tray B.');
    expect((await shown(page)).pid).toBe(one.pid);
    // Remove: Add Picture comes back; saved, the question has none.
    await ed.getByRole('button', { name: 'Remove Picture' }).click();
    await expect(ed.getByRole('button', { name: 'Add Picture' })).toBeFocused();
    await page.locator('[data-action="saveEditAssess"]').click();
    const kept = await page.evaluate(aid => QuizData.get('sci8', aid).questions[3].body, AID);
    expect(kept && kept.picture).toBeFalsy();
    expect(errors).toEqual([]);
  });

  test('a HEIC this browser cannot open is named plainly; Paste takes a picture', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Chromium cannot open HEIC; Safari can');
    await page.setViewportSize({ width: 1280, height: 900 });
    await teacherDemo(page);
    await openQuiz(page);
    await openQuestion(page, 1);
    const ed = page.locator('.quiz-edit');
    await ed.getByRole('button', { name: 'Add Picture' }).click();
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(200, 1)]);
    await ed.locator('[data-qpic-file]').setInputFiles({ name: 'IMG_2041.HEIC', mimeType: 'image/heic', buffer: heic });
    await expect(ed.getByRole('alert')).toHaveText(
      "This picture type can't be opened here. Save it as JPEG or PNG and try again.",
    );
    await expect(ed.getByRole('button', { name: 'Choose Picture' })).toBeFocused();
    // Paste a picture while Paste, Drop or Choose a Picture shows.
    const file = await png(page, 400, 300);
    await page.evaluate(b64 => {
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const dt = new DataTransfer();
      dt.items.add(new File([bytes], 'pasted.png', { type: 'image/png' }));
      document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
    }, file.buffer.toString('base64'));
    await expect(ed.getByRole('textbox', { name: 'Description for Screen Readers' })).toBeFocused();
    await expect(ed.getByRole('alert')).toHaveCount(0);
    const one = await shown(page);
    expect([one.type, one.w, one.h]).toEqual(['image/webp', 400, 300]);
  });

  for (const font of FONTS)
    for (const width of [1280, 769]) {
      test(`the open question with its picture fits at ${width} in the ${font} font`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await teacherDemo(page);
        await useFont(page, font);
        await openQuiz(page);
        await openQuestion(page, 2);
        const ed = page.locator('.quiz-edit');
        await expect(ed.locator('.qz-pic .sp-quiz-pic-img')).toHaveAttribute('src', /.+/);
        const r = await ed.evaluate(el => {
          const b = el.getBoundingClientRect();
          return {
            over: el.scrollWidth - el.clientWidth,
            out: Array.from(el.querySelectorAll('.qz-pic *'))
              .filter(x => x.getClientRects().length)
              .filter(x => {
                const c = x.getBoundingClientRect();
                return c.left < b.left - 1 || c.right > b.right + 1;
              })
              .map(x => x.className.baseVal ?? x.className),
          };
        });
        expect(r.over, 'the editor at ' + width).toBeLessThanOrEqual(0);
        expect(r.out, 'inside the editor at ' + width).toEqual([]);
        for (const b of await ed.locator('.qz-pic-btns button, .sp-quiz-pic-zoom').all())
          expect((await b.boundingBox()).height, 'a 44 px target at ' + width).toBeGreaterThanOrEqual(44);
        if (process.env.QUIZ_SHOTS)
          await ed.screenshot({ path: `${process.env.QUIZ_SHOTS}/creator-picture-${font}-${width}.png` });
      });
    }

  test('By Question and Class Results show the picture', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => cancelledSwLoad(e) || errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 900 });
    await teacherDemo(page, ['quizCard']);
    await page.goto('/assignments?course=sci8&open=' + AID);
    await expect(page.locator('#app-loading')).toHaveCount(0);
    await page.locator('[data-qq="view"][data-view="question"]').click();
    await page.locator('[data-qq="question"][data-n="1"]').click(); // Question 2 (counted from 0)
    const pic = page.locator('.quiz-grade-body > .sp-quiz-pic');
    await expect(pic.locator('img')).toHaveAttribute('alt', SAMPLE_WORDS);
    await expect(pic.locator('img')).toHaveAttribute('src', /.+/);
    await pic.getByRole('button', { name: 'View Full Size' }).click();
    await expect(page.getByRole('dialog', { name: 'Picture, Full Size' })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog', { name: 'Picture, Full Size' })).toHaveCount(0);
    // The question under no picture shows none.
    await page.locator('[data-qq="question"][data-n="0"]').click();
    await expect(page.locator('.quiz-grade-body > .sp-quiz-pic')).toHaveCount(0);
    // Class Results: the row's small picture, and its name says it has one.
    await page.evaluate(() => window.Router.navigate('/gradebook?course=sci8'));
    await page.waitForSelector('#gb-data .gb-stats-row');
    await page.evaluate(id => ClassResults.open('sci8', id), AID);
    await expect(page.locator('#class-results')).toBeVisible();
    const row = page.locator('.crq-row').nth(1);
    await expect(row).toHaveAccessibleName(/What was different between the two trays\?, with a picture\./);
    await expect(row.locator('.sp-quiz-pic-thumb img')).toHaveAttribute('src', /.+/);
    await expect(page.locator('.crq-row').nth(0).locator('.sp-quiz-pic-thumb')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
