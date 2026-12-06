import { test, expect } from '@playwright/test';
import { PHONE, CHROMEBOOK, fits, named, contrast } from './student-card-fake.js';

/* Whose each row is (G5 of group work graded two ways; docs/plans/graded-for-plan.md; the board "The Student Page,
   Whose Each Row Is"), in Demo Mode against the built site with the live site's CSP: #demo-card-split adds a
   returned pair piece, Jigsaw, whose Notes and Highlights are Cece's own and whose Simulation is the pair's. Under
   Your Feedback each row says You or Your Group, on its own line under the row's name and level, in the page's font
   and in a wide one, on a phone, on a Chromebook and at the Larger text size. Nothing is sent.
   Set G5_SHOTS to a folder to save a picture of each screen. */

const SHOTS = process.env.G5_SHOTS || '';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function picture(page, name) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

async function demo(page, hash) {
  const posts = [];
  page.on('request', req => {
    if (/functions\/v1\//.test(req.url())) posts.push(req.url());
  });
  await page.goto('/s/#' + hash);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await expect(page.getByRole('button', { name: /^To Do \d+$/ })).toBeVisible();
  return posts;
}

async function openFeedback(page, id, title) {
  await page.locator('.sp-tab[data-tab="learning"]:visible').click();
  await expect(page.locator('.sp-ml-work')).toBeVisible();
  await page.locator('.sp-ml-row[data-act="feedback"][data-piece="' + id + '"]').click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeFocused();
}

// Each row: its name, its level and whose it is; and the line sits under the head, inside the row. On a phone a
// row is Your Rubric's card (s/fb-rubric.js); where the screen is wide, a row of the printed grid, its line on the
// row under it (s/fb-rubric-grid.js).
async function rows(page) {
  return page.locator('.sp-fbr-card:visible, .sp-fbg-row:visible').evaluateAll(list =>
    list.map(el => {
      const grid = el.classList.contains('sp-fbg-row');
      const said = grid ? el.nextElementSibling : el;
      const head = (grid ? el : el.querySelector('.sp-fbr-head')).getBoundingClientRect();
      const whose = said && said.querySelector('.sp-fb-whose');
      const w = whose ? whose.getBoundingClientRect() : null;
      const box = (grid ? el.closest('table') : el).getBoundingClientRect();
      // The words on one line: one box for the text node, whatever the zoom.
      const range = document.createRange();
      if (whose) range.selectNodeContents(whose.lastChild);
      return {
        name: el.querySelector(grid ? '.sp-fbg-crit' : '.sp-fbr-name').textContent,
        level: el.querySelector('.sp-fbr-given').textContent,
        whose: whose ? whose.textContent : '',
        under: !!w && w.top >= head.bottom - 0.5,
        inside: !!w && w.left >= box.left - 0.5 && w.right <= box.right + 0.5 && w.bottom <= box.bottom + 0.5,
        oneLine: !!w && range.getClientRects().length === 1,
      };
    }),
  );
}

async function checkJigsaw(page) {
  await openFeedback(page, 'demo-jigsaw', 'Jigsaw');
  await expect(page.locator('.sp-fb-sub')).toHaveText(/^Returned \S+ \d+$/);
  await expect(page.getByRole('heading', { name: 'Your Rubric' })).toBeVisible();
  const want = [
    { name: 'Notes and Highlights', level: 'Proficient', whose: 'You' },
    { name: 'Simulation', level: 'Proficient', whose: 'Your Group' },
  ];
  expect(await rows(page)).toEqual(want.map(r => ({ ...r, under: true, inside: true, oneLine: true })));
  await expect(page.locator('.sp-fb-whose:visible svg')).toHaveCount(2);
  await fits(page);
  await named(page);
  await contrast(page);
}

for (const [label, wide] of [
  ['page font', false],
  ['wide font', true],
]) {
  test.describe(`on a phone, ${label}`, () => {
    test.use(PHONE);

    test('Jigsaw: You on the notes, Your Group on the simulation; nothing sent', async ({ page }) => {
      if (wide)
        await page.addInitScript(css => {
          const put = () => {
            const s = document.createElement('style');
            s.textContent = css;
            document.documentElement.appendChild(s);
          };
          if (document.documentElement) put();
          else document.addEventListener('DOMContentLoaded', put);
        }, WIDE);
      const posts = await demo(page, 'demo-card-split');
      await checkJigsaw(page);
      // The wide font really is on (the built site's CSP lets a test's style in).
      const font = await page
        .locator('.sp-fb-whose:visible')
        .first()
        .evaluate(el => getComputedStyle(el).fontFamily);
      expect(/Verdana/.test(font)).toBe(wide);
      await picture(page, 'phone-' + (wide ? 'wide' : 'page') + '-jigsaw');
      expect(posts).toEqual([]);
    });
  });
}

test.describe('on a phone', () => {
  test.use(PHONE);

  test('the sample class without #demo-card-split is as it was: no Jigsaw, no labels', async ({ page }) => {
    await demo(page, 'demo-card');
    await page.locator('.sp-tab[data-tab="learning"]:visible').click();
    await expect(page.locator('.sp-ml-row[data-piece="demo-jigsaw"]')).toHaveCount(0);
    await openFeedback(page, 'demo-lab', 'Cell Microscope Lab');
    await page.getByRole('button', { name: 'Your Rubric' }).click();
    await expect(page.locator('.sp-fbr-card:visible')).toHaveCount(2);
    await expect(page.locator('.sp-fb-whose')).toHaveCount(0);
    await picture(page, 'phone-lab-unchanged');
  });

  test('at the Larger text size the line still sits under each row and the page fits', async ({ page }) => {
    await demo(page, 'demo-card-split');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.locator('.sp-set-size[data-size="larger"]').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('html.sp-size-larger')).toHaveCount(1);
    await checkJigsaw(page);
    await picture(page, 'phone-larger-jigsaw');
  });
});

test.describe('on a Chromebook', () => {
  test.use(CHROMEBOOK);

  test('Your Feedback beside the list says whose each row is', async ({ page }) => {
    await demo(page, 'demo-card-split');
    await checkJigsaw(page);
    await picture(page, 'chromebook-jigsaw');
  });
});
