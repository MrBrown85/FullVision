import { test, expect } from '@playwright/test';
import { fourKinds, openDemo } from './student-screens.js';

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
  // The six-question sample this spec counts on (six answers back): the first four kinds.
  await fourKinds(page);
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
        'You will see which were right, and the right answers, after everyone has written the quiz.',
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

/* A student the teacher gave a later day (quiz-list's writes_on and opens_on; set on Demo Mode's sample with
   StudentQuizLater.demoLater): the card is dated by the day, sits in Coming Up, and says "Opens <day>" in place of a
   quiz button, in the wide font at 320 and 390 px. */
for (const width of [320, 390]) {
  test(`${width} px, wide font: a later day: the card sits in Coming Up and says Opens, with no quiz button`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    const { posts, errors } = await demo(page, 'wide');
    const day = await page.evaluate(() => {
      const d = new Date();
      d.setDate(d.getDate() + 3);
      const p = n => (n < 10 ? '0' : '') + n;
      const iso = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
      StudentQuizLater.demoLater('demo-quiz-check', iso, iso);
      return { iso, words: StudentQuizLater.opensWords({ quizOpensOn: iso }) };
    });
    await page.locator('[data-act="segment"][data-segment="upcoming"]').locator('visible=true').first().click();
    const line = page.locator('.sp-quiz-opens-line').locator('visible=true');
    await expect(line).toHaveCount(1);
    await expect(line).toHaveText(day.words);
    await expect(line.locator('svg')).toHaveCount(1);
    // No quiz button for that piece anywhere on the screen: the sample is the class's one quiz.
    await expect(
      page.locator('[data-act="quiz-open"][data-piece="demo-quiz-check"]').locator('visible=true'),
    ).toHaveCount(0);
    const fit = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const el = [...document.querySelectorAll('.sp-quiz-opens-line')].find(x => x.offsetParent);
      const r = el.getBoundingClientRect();
      return { inside: r.left >= 0 && r.right <= vw + 1, scroll: document.documentElement.scrollWidth <= vw + 1 };
    });
    expect(fit).toEqual({ inside: true, scroll: true });
    expect(posts).toEqual([]);
    expect(errors).toEqual([]);
  });
}
