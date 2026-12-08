import { test, expect } from '@playwright/test';
import { openDemo } from './student-screens.js';

/* A quiz given back while a classmate still has to write it (Writes Later, quiz slice H2; the board's PhoneHeld), on
   the student page in Demo Mode at 320 and 390 px with the live site's CSP, in the page's font and a wide one. The
   student takes the sample and sends it; the demo teacher returns it while a classmate writes it later
   (StudentPage._test.quizDemoReturn with wait); the returned view shows her own answers under one line saying when
   she will see which were right, with no mark, no right answer and no teacher's note. Nothing is sent to a server. */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function demo(page, font) {
  const posts = [];
  page.on('request', req => {
    if (/functions\/v1\//.test(req.url())) posts.push(req.url());
  });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (font === 'wide')
    await page.addInitScript(css => {
      const put = () => {
        const t = document.createElement('style');
        t.textContent = css;
        document.documentElement.appendChild(t);
      };
      if (document.documentElement) put();
      else document.addEventListener('DOMContentLoaded', put);
    }, WIDE);
  await openDemo(page, {}, 'demo-card');
  return { posts, errors };
}

const start = page => page.locator('[data-act="quiz-open"]').locator('visible=true').first();

for (const width of [320, 390]) {
  for (const font of ['own', 'wide']) {
    test(`${width} px, ${font} font: the answers wait; her own answers, nothing of right or wrong`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 });
      const { posts, errors } = await demo(page, font);
      await start(page).click();
      for (const q of await page.locator('.sp-quiz-q').all()) {
        if (await q.locator('input[data-kind="number"]').count()) await q.locator('input').fill('10');
        else if (await q.locator('textarea').count()) await q.locator('textarea').fill('The line goes up each week.');
        else await q.locator('[data-act="quiz-pick"]').first().click();
      }
      await page.locator('[data-act="quiz-send-ask"]').click();
      await page.locator('[data-act="quiz-send"]').click();
      await expect(page.locator('#sp-quiz-sent')).toBeVisible();
      expect(await page.evaluate(() => StudentPage._test.quizDemoReturn({ shows: 'answers', wait: true }))).toBe(true);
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
      const held = page.locator('.sp-quiz-held');
      await expect(held).toHaveText(
        'You’ll see which were right, and the right answers, once everyone has written it.',
      );
      const rows = page.locator('.sp-quiz-ra');
      await expect(rows).toHaveCount(6);
      await expect(page.locator('.sp-quiz-ra .sp-quiz-mk')).toHaveCount(6);
      for (const mk of await page.locator('.sp-quiz-ra .sp-quiz-mk').all()) await expect(mk).toBeHidden();
      const text = await view.innerText();
      expect(text).toContain('Your answer: The plants with more light grew taller each week.');
      expect(text).not.toMatch(/Right Answer|Not Right|Partly Right|From Your Teacher|Look Again/);
      expect(text).not.toContain('You found two of the three');
      // The line and each answer fit the screen, with no sideways scroll.
      const fit = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const els = [...document.querySelectorAll('.sp-quiz-held, .sp-quiz-ra')];
        return {
          inside: els.every(el => el.getBoundingClientRect().right <= vw + 1),
          scroll: document.documentElement.scrollWidth <= vw + 1,
        };
      });
      expect(fit).toEqual({ inside: true, scroll: true });
      expect(posts).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}
