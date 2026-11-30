import { test, expect } from '@playwright/test';
import { PHONE, CHROMEBOOK, fits, named, shot } from './student-card-fake.js';

/* Returned writing with the teacher's comments on the student's page (Write Your Work, W7; s/writing-returned.js,
   s/page-work.js), in Demo Mode at #demo-card-send with the build flag studentWriting on: Cece's Cell Microscope
   Lab came back with typed writing beside its photo and two comments. See Your Work shows the writing first, each
   commented passage tinted and numbered; on a phone each comment sits under its paragraph, on a Chromebook in a
   column beside the sheet, level with its words; the photo with its marks follows. Nothing is asked of the server. */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function open(page, flag = true) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const posts = [];
  page.on('request', r => {
    if (/functions\/v1\//.test(r.url())) posts.push(r.url());
  });
  if (flag) await page.addInitScript(() => localStorage.setItem('fv-build-studentWriting', '1'));
  await page.goto('/s/#demo-card-send');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await page.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
  await page.locator('.sp-ml-work .sp-ml-row[data-piece="demo-lab"]').click();
  await page.getByRole('button', { name: /See Your Work/ }).click();
  return { errors, posts };
}

const COMMENTS = [
  'Your table is clear. Describe the main pattern in a sentence.',
  'You stated your result clearly and used the science words correctly.',
];

for (const [where, device] of [
  ['on a phone', PHONE],
  ['on a Chromebook', CHROMEBOOK],
]) {
  test.describe(where, () => {
    test.use(device);
    const wide = where === 'on a Chromebook';

    test('See Your Work: the writing first, its comments tinted and numbered, the photo after', async ({ page }) => {
      const { errors, posts } = await open(page);
      const sheet = page.getByRole('article', { name: 'Your writing, with your teacher’s comments' });
      await expect(sheet).toBeVisible();
      await expect(sheet.locator('h1')).toHaveText('Looking at Onion Cells');
      await expect(sheet.locator('.wc-num')).toHaveText(['1', '2']);
      const marked = await sheet.locator('.wc-mark').evaluateAll(ms => ms.map(m => m.textContent));
      expect(marked).toEqual(['Magnification', 'Onion cells are shaped like bricks and fit together in rows.']);
      const cards = page.locator('.sp-wr-c');
      await expect(cards.locator('.sp-wr-c-text')).toHaveText(COMMENTS);
      await expect(cards.first()).toHaveAccessibleName('Comment 1');
      if (wide) {
        // In a column beside the sheet, each level with its words.
        const place = await page.evaluate(() => {
          const sheet = document.querySelector('.sp-wr-returned-sheet').getBoundingClientRect();
          return [...document.querySelectorAll('.sp-wr-c')].map((c, i) => {
            const r = c.getBoundingClientRect();
            const m = document.querySelectorAll('.wc-num')[i].getBoundingClientRect();
            return { beside: r.left >= sheet.right, level: Math.abs(r.top - m.top) < 60 };
          });
        });
        expect(place).toEqual([
          { beside: true, level: true },
          { beside: true, level: true },
        ]);
      } else {
        // Under its paragraph: the table's comment right after the table, the conclusion's after it.
        const after = await page.evaluate(() =>
          [...document.querySelectorAll('.sp-wr-c')].map(
            c => c.previousElementSibling && c.previousElementSibling.tagName,
          ),
        );
        expect(after).toEqual(['TABLE', 'P']);
      }
      // The photo with its marks still follows.
      await expect(page.getByRole('switch', { name: 'Show Marks' })).toBeVisible();
      await fits(page);
      await named(page);
      await shot(page, (wide ? 'chromebook' : 'phone') + '-w7-returned');
      expect(posts).toEqual([]);
      expect(errors).toEqual([]);
    });

    test('in a wide font, the writing and its comments fit', async ({ page }) => {
      await open(page);
      await page.addStyleTag({ content: WIDE });
      await expect(page.locator('.sp-wr-c').first()).toBeVisible();
      await fits(page);
      const over = await page.evaluate(() =>
        [...document.querySelectorAll('.sp-wr-c, .sp-wr-returned-sheet td')].some(
          el => el.scrollWidth > el.clientWidth + 1,
        ),
      );
      expect(over).toBe(false);
    });
  });
}

test.describe('with the build flag off', () => {
  test.use(PHONE);
  test('See Your Work is as before: the photo, no writing', async ({ page }) => {
    await open(page, false);
    await expect(page.getByRole('switch', { name: 'Show Marks' })).toBeVisible();
    await expect(page.locator('.sp-wr-returned')).toHaveCount(0);
  });
});

test.describe('revising', () => {
  test.use(PHONE);
  test('the editor lists the teacher’s comments, each with the words it was on', async ({ page }) => {
    await open(page);
    const got = await page.evaluate(() =>
      WritingDrafts.fetch({}, { id: 'demo-lab', student: 'x', real: false, revision: true }),
    );
    expect(got.fromSent).toBe(true);
    expect(got.comments).toEqual([
      { n: 1, quote: 'Magnification', text: 'Your table is clear. Describe the main pattern in a sentence.' },
      {
        n: 2,
        quote: 'Onion cells are shaped like bricks and fit together in rows.',
        text: 'You stated your result clearly and used the science words correctly.',
      },
    ]);
    const html = await page.evaluate(
      c =>
        WritingView.render({
          writing: {
            title: 'Cell Microscope Lab',
            status: 'saved',
            revision: true,
            comments: c,
            doc: { v: 1, blocks: [] },
            message: '',
          },
        }),
      got.comments,
    );
    expect(html).toContain('Your Teacher’s Comments');
    expect(html).toContain('<q class="sp-wr-tc-quote">Magnification</q>');
  });
});
