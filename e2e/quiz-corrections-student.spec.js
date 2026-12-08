import { test, expect } from '@playwright/test';
import { openDemo } from './student-screens.js';

/* Fix Your Answers on the student page (Corrections, quiz slice H3; the board's PhoneFix), in Demo Mode with the live
   site's CSP, at 320 and 390 px, at each Text Size (a 320 px phone at Larger lays out at 246 px), in the page's font
   and a wide one. The student takes the sample and sends it; the demo teacher returns it with Corrections on at Half
   (StudentPage._test.quizDemoReturn); the returned view asks her to fix the two she got wrong, shows no right answer,
   counts her fixes and lets Send Fixes go once one is written; sent, it says so and shows each fix, What Went Wrong
   and the right answers. Nothing is sent to a server. Runs in WebKit too (e2e/webkit/student/). */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function wide(page) {
  await page.addInitScript(css => {
    const put = () => {
      const t = document.createElement('style');
      t.textContent = css;
      document.documentElement.appendChild(t);
    };
    if (document.documentElement) put();
    else document.addEventListener('DOMContentLoaded', put);
  }, WIDE);
}

const start = page => page.locator('[data-act="quiz-open"]').locator('visible=true').first();

/* Everything of the returned view on the screen, and the page never scrolls sideways. */
const fit = page =>
  page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const out = [];
    document
      .querySelectorAll(
        '.sp-quiz-returned .sp-quiz-ra, .sp-quiz-fix *, .sp-quiz-fix-foot *, .sp-quiz-fix-sent, .sp-quiz-fixed',
      )
      .forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width && (r.right > W + 1 || r.left < -1)) out.push((el.className || el.tagName) + ' off the screen');
        if (el.matches('button, .sp-quiz-saved') && el.scrollWidth > el.clientWidth + 1)
          out.push(el.className + ' cut');
      });
    if (document.documentElement.scrollWidth > W + 1) out.push('the page scrolls sideways');
    return out;
  });

for (const width of [320, 390]) {
  for (const size of ['normal', 'large', 'larger']) {
    for (const font of ['own', 'wide']) {
      test(`${width} px at ${size}, ${font} font: fix the two Not Right, Send Fixes, then the right answers`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 844 });
        const posts = [];
        page.on('request', req => {
          if (/functions\/v1\//.test(req.url())) posts.push(req.url());
        });
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        if (font === 'wide') await wide(page);
        await openDemo(page, {}, 'demo-card');
        await start(page).click();
        for (const q of await page.locator('.sp-quiz-q').all()) {
          if (await q.locator('input[data-kind="number"]').count()) await q.locator('input').fill('10');
          else if (await q.locator('input[data-kind="short"]').count()) await q.locator('input').fill('Centimetres');
          else if (await q.locator('textarea').count()) await q.locator('textarea').fill('The line goes up each week.');
          else await q.locator('[data-act="quiz-pick"]').first().click();
        }
        await page.locator('[data-act="quiz-send-ask"]').click();
        await page.locator('[data-act="quiz-send"]').click();
        await expect(page.locator('#sp-quiz-sent')).toBeVisible();
        expect(
          await page.evaluate(() => StudentPage._test.quizDemoReturn({ shows: 'answers', corrections: 'half' })),
        ).toBe(true);
        await openDemo(page, { size }, 'demo-card');
        await page.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
        await page
          .locator('.sp-ml-row[data-act="feedback"][data-piece="demo-quiz-check"]')
          .locator('visible=true')
          .first()
          .click();
        await start(page).click();
        const view = page.locator('.sp-quiz[data-quiz-mode="returned"]');
        await expect(view).toBeVisible();
        await expect(page.locator('.sp-quiz-fix-lead')).toHaveText(
          'Fix the 2 you got wrong and say what went wrong. A right fix earns half the points back.',
        );
        await expect(page.locator('.sp-quiz-fix')).toHaveCount(2);
        expect(await view.innerText()).not.toMatch(/Right Answer|Also accepted/);
        const count = page.locator('#sp-quiz-fix-count');
        const send = page.locator('[data-act="quiz-fix-send"]');
        await expect(count).toHaveText('0 of 2 fixed');
        await expect(send).toBeDisabled();
        await expect(send.locator('svg')).toHaveCount(1);
        expect(await fit(page)).toEqual([]);
        // Question 2 (pick all that apply): light, water and air. Question 3 (True or False): False.
        const two = page.locator('[data-fix-box="dq2"]');
        await expect(two.getByRole('group')).toBeVisible();
        for (const id of ['dq2-a', 'dq2-b', 'dq2-d'])
          await two.locator('[data-act="quiz-fix-pick"][data-value="' + id + '"]').click();
        await expect(two.locator('[aria-checked="true"]')).toHaveCount(3);
        await expect(count).toHaveText('1 of 2 fixed');
        await expect(send).toBeEnabled();
        const three = page.locator('[data-fix-box="dq3"]');
        // By the keyboard: one Tab stop on the set, and the arrow key chooses False and takes the focus with it.
        await three.getByRole('radio', { name: 'True' }).focus();
        await page.keyboard.press('ArrowDown');
        await expect(three.getByRole('radio', { name: 'False' })).toHaveAttribute('aria-checked', 'true');
        await expect(three.getByRole('radio', { name: 'False' })).toBeFocused();
        await expect(three.getByRole('radio', { name: 'False' })).toHaveAttribute('tabindex', '0');
        await three.getByLabel('What Went Wrong').fill('A pattern is not proof.');
        await expect(count).toHaveText('2 of 2 fixed');
        expect(await fit(page)).toEqual([]);
        // FIX_SHOTS=<folder>: pictures to set beside the board's PhoneFix.
        const shot = name =>
          process.env.FIX_SHOTS && size === 'normal' && font === 'own'
            ? page.screenshot({ path: process.env.FIX_SHOTS + '/student-' + width + '-' + name + '.png' })
            : null;
        await page
          .locator('.sp-quiz-fix')
          .first()
          .evaluate(el => el.scrollIntoView({ block: 'center' }));
        await shot('fixing');
        await send.click();
        await expect(page.locator('#sp-quiz-fix-sent')).toHaveText(
          'Fixes sent. Your teacher checks them before they count.',
        );
        await expect(page.locator('.sp-quiz-fix-lead')).toHaveText('Fixes sent. The right answers are below.');
        await expect(page.locator('.sp-quiz-fix')).toHaveCount(0);
        const text = await view.innerText();
        expect(text).toContain('Your fix: False');
        expect(text).toContain('What went wrong: A pattern is not proof.');
        expect(text).toContain('Right Answer: False');
        expect(await fit(page)).toEqual([]);
        await page
          .locator('.sp-quiz-fixed')
          .first()
          .evaluate(el => el.scrollIntoView({ block: 'center' }));
        await shot('sent');
        expect(posts).toEqual([]);
        expect(errors).toEqual([]);
      });
    }
  }
}

/* Show Answers to Everyone: the demo teacher returns it with Corrections on and fixing already ended. Nothing to fix,
   no Send Fixes, and the right answers are there. */
test('390 px, fixing ended: no Fix It, no Send Fixes, the right answers', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await openDemo(page, {}, 'demo-card');
  await start(page).click();
  for (const q of await page.locator('.sp-quiz-q').all()) {
    if (await q.locator('input[data-kind="number"]').count()) await q.locator('input').fill('10');
    else if (await q.locator('input[data-kind="short"]').count()) await q.locator('input').fill('Centimetres');
    else if (await q.locator('textarea').count()) await q.locator('textarea').fill('The line goes up each week.');
    else await q.locator('[data-act="quiz-pick"]').first().click();
  }
  await page.locator('[data-act="quiz-send-ask"]').click();
  await page.locator('[data-act="quiz-send"]').click();
  await expect(page.locator('#sp-quiz-sent')).toBeVisible();
  expect(
    await page.evaluate(() =>
      StudentPage._test.quizDemoReturn({ shows: 'answers', corrections: 'half', closed: true }),
    ),
  ).toBe(true);
  await openDemo(page, {}, 'demo-card');
  await page.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
  await page
    .locator('.sp-ml-row[data-act="feedback"][data-piece="demo-quiz-check"]')
    .locator('visible=true')
    .first()
    .click();
  await start(page).click();
  const view = page.locator('.sp-quiz[data-quiz-mode="returned"]');
  await expect(view).toBeVisible();
  await expect(page.locator('.sp-quiz-fix')).toHaveCount(0);
  await expect(page.locator('[data-act="quiz-fix-send"]')).toHaveCount(0);
  await expect(page.locator('.sp-quiz-fix-lead')).toHaveCount(0);
  expect(await view.innerText()).toContain('Right Answer: False');
  expect(errors).toEqual([]);
});

/* Number With a Unit (behind quizTypes): Fix It reads what is typed as the quiz reads the answer, the unit beside the
   box and "= 2.25" under it for a fraction, so "9/4 cm" is a fix; sent, it reads back in words. */
test('390 px, a Number With a Unit fixed with a fraction and its unit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    try {
      localStorage.setItem('fv-build-quizzes', '1');
      localStorage.setItem('fv-build-quizTypes', '1');
    } catch (e) {
      /* about:blank has no storage */
    }
  });
  await openDemo(page, {}, 'demo-card');
  await start(page).click();
  await page.locator('input[data-q="dq10"]').fill('10 cm');
  await page.locator('[data-act="quiz-send-ask"]').click();
  await page.locator('[data-act="quiz-send"]').click();
  await expect(page.locator('#sp-quiz-sent')).toBeVisible();
  expect(await page.evaluate(() => StudentPage._test.quizDemoReturn({ shows: 'answers', corrections: 'half' }))).toBe(
    true,
  );
  // The demo teacher returns the sample's own try, whose 2 1/4 cm is Right: here it says 10 cm, marked Not Right.
  await page.evaluate(() => {
    const st = JSON.parse(localStorage.getItem('gb-student-quiz-demo'));
    st.attempts.filter(a => a.number === st.returned.counted_try)[0].answers.dq10 = '10 cm';
    st.returned.marked.questions.dq10 = { earned: 0, result: 'wrong' };
    localStorage.setItem('gb-student-quiz-demo', JSON.stringify(st));
  });
  await openDemo(page, {}, 'demo-card');
  await page.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
  await page
    .locator('.sp-ml-row[data-act="feedback"][data-piece="demo-quiz-check"]')
    .locator('visible=true')
    .first()
    .click();
  await start(page).click();
  const fix = page.locator('[data-fix-box="dq10"]');
  await expect(fix).toBeVisible();
  await expect(fix.locator('.sp-quiz-unit')).toHaveText('cm');
  const box = fix.locator('input[data-fix-q="dq10"]');
  await expect(box).toHaveAttribute('inputmode', 'text');
  const read = fix.locator('.sp-quiz-read');
  const count = page.locator('#sp-quiz-fix-count');
  const before = Number((await count.innerText()).split(' ')[0]);
  await box.fill('lots');
  await expect(read).toHaveText('Not a Number');
  await expect(read).toHaveClass(/is-warn/);
  await box.fill('9/4 cm');
  await expect(read).toHaveText('= 2.25');
  await expect(read).not.toHaveClass(/is-warn/);
  await expect(count).toHaveText(new RegExp('^' + (before + 1) + ' of '));
  await page.locator('[data-act="quiz-fix-send"]').click();
  await expect(page.locator('#sp-quiz-fix-sent')).toBeVisible();
  expect(await page.locator('.sp-quiz[data-quiz-mode="returned"]').innerText()).toContain('Your fix: 9/4 cm');
  expect(errors).toEqual([]);
});
