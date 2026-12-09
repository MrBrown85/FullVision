import { test, expect } from '@playwright/test';
import { fourKinds, openDemo, quizAnswer } from './student-screens.js';

/* Every question type on the student's page fits (the quiz design polish pass): Demo Mode's sample quiz holds one of
   each (Choice, True or False, Number, Number With a Unit, Text, Text by Level, Short Answer, Fill in the Blanks,
   Matching, Ordering, a Passage and a Picture). At 320, 390 and 430 px wide, at each Text Size, in the page's font and
   a wide one: the page is no wider than the phone, nothing in a question's card or the passage runs past the card's
   edge, no button's words spill out of it, and every button and field in a card is at least 44 px tall. Next
   Unanswered and Send Answers each have their icon, and it fits: their words stay inside, and the count's bar, the
   count and the buttons are as tall and where they would be without it (the student quiz polish). In WebKit too
   (e2e/webkit/student/quiz-student-fit.txt).

   Then: a question's picture keeps its room from the first frame it is drawn in, answering and returned, so nothing
   under it moves when it comes; and no word on any of the student's quiz screens is grey (Colin's rule). */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function sampleOn(page, wide) {
  await page.addInitScript(
    ([css, on]) => {
      try {
        localStorage.setItem('fv-build-quizzes', '1');
        localStorage.setItem('fv-build-quizTypes', '1');
      } catch (e) {
        /* about:blank has no storage */
      }
      if (!on) return;
      const put = () => {
        const t = document.createElement('style');
        t.textContent = css;
        document.documentElement.appendChild(t);
      };
      if (document.documentElement) put();
      else document.addEventListener('DOMContentLoaded', put);
    },
    [WIDE, wide],
  );
}

/** What does not fit in each card: parts past its edges, buttons whose words spill, controls under 44 px. */
function misfits(page) {
  return page.locator('.sp-quiz-q, .sp-quiz-ps').evaluateAll(cards =>
    cards.flatMap(card => {
      const c = card.getBoundingClientRect();
      const id = card.getAttribute('data-qbox') || 'passage';
      const name = el => id + ' ' + el.tagName.toLowerCase() + '.' + String(el.className).split(' ')[0];
      const shown = [...card.querySelectorAll('*')].filter(el => el.getClientRects().length);
      return [
        ...shown
          .filter(el => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && (r.left < c.left - 1 || r.right > c.right + 1);
          })
          .map(el => 'outside: ' + name(el)),
        ...shown
          .filter(el => el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 1)
          .map(el => 'spills: ' + name(el)),
        ...shown
          .filter(el => el.matches('button, input:not([type="radio"]):not([type="checkbox"]), select, textarea'))
          .filter(el => el.getBoundingClientRect().height < 43.5)
          .map(el => 'under 44: ' + name(el) + ' ' + Math.round(el.getBoundingClientRect().height)),
      ];
    }),
  );
}

/** Next Unanswered's and Send Answers' icons: each drawn; the words beside each inside their button; and the count's
 *  bar, the count, Next Unanswered and Send Answers as tall and where they were before the icons. */
function iconsFit(page) {
  return page.evaluate(() => {
    const out = [];
    const bar = document.querySelector('.sp-quiz-progress');
    const count = document.querySelector('#sp-quiz-count');
    const buttons = {
      next: document.querySelector('#sp-quiz-next'),
      send: document.querySelector('.sp-quiz-foot .sp-quiz-primary'),
    };
    const box = el => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height].map(n => Math.round(n * 2) / 2);
    };
    // A button is as tall and as high with its icon; only its words' width changes.
    const all = () => ({
      bar: box(bar),
      count: box(count),
      next: box(buttons.next).slice(1, 2).concat(box(buttons.next)[3]),
      send: box(buttons.send).slice(1, 2).concat(box(buttons.send)[3]),
    });
    for (const [name, b] of Object.entries(buttons)) {
      const cs = getComputedStyle(b, '::before');
      if (!/url\(/.test(cs.maskImage || cs.webkitMaskImage || '')) out.push(name + ': no icon');
      if (b.scrollWidth > b.clientWidth + 1) out.push(name + ': its words spill');
      if (b.getBoundingClientRect().height < 43.5) out.push(name + ': under 44 px');
    }
    // Next Unanswered inside the bar's padding, and beside the count only where they do not touch.
    const z = bar.getBoundingClientRect().width / bar.offsetWidth || 1;
    const pad = parseFloat(getComputedStyle(bar).paddingRight) * z;
    const n = buttons.next.getBoundingClientRect();
    const c = count.getBoundingClientRect();
    if (n.right > bar.getBoundingClientRect().right - pad + 1) out.push('next: past the bar’s padding');
    if (n.top < c.bottom && n.left < c.right + 1) out.push('next: on the count');
    const with_ = all();
    const off = document.createElement('style');
    // The bar as it was before the icons: no icon, 12 px between the count and Next Unanswered, 4 px each side of it.
    off.textContent =
      '#sp-quiz-next::before, .sp-quiz-primary::before { display: none !important; }' +
      '.sp-quiz-progress { column-gap: 12px !important; } .sp-quiz-progress .sp-quiz-link { padding: 0 4px !important; }';
    document.head.appendChild(off);
    const without = all();
    off.remove();
    for (const k of Object.keys(with_))
      if (String(with_[k]) !== String(without[k]))
        out.push(k + ' moved or grew with the icons: ' + without[k] + ' → ' + with_[k]);
    return out;
  });
}

test.describe('every question type fits on the student’s page', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  for (const font of ['own', 'wide'])
    for (const size of ['normal', 'large', 'larger'])
      test(`at 320, 390 and 430 px, ${size} Text Size, ${font} font`, async ({ page }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await sampleOn(page, font === 'wide');
        await openDemo(page, { size }, 'demo-card');
        await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
        await expect(page.locator('.sp-quiz-q')).toHaveCount(13);
        // Its picture drawn, so the card it is in is measured with it.
        await expect(page.locator('.sp-quiz-q .sp-quiz-pic-img[src]')).toHaveCount(1);
        for (const width of [320, 390, 430]) {
          await page.setViewportSize({ width, height: 844 });
          await page.waitForTimeout(100);
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
            'the page at ' + width,
          ).toBeLessThanOrEqual(width);
          expect(await misfits(page), 'at ' + width).toEqual([]);
          expect(await iconsFit(page), 'Next Unanswered and Send Answers at ' + width).toEqual([]);
        }
        expect(errors).toEqual([]);
      });
});

/* A question's picture keeps its room from the first frame it is drawn in (the student quiz polish): the page asks for
   the quiz's pictures, with their sizes, before it draws the quiz (s/quiz-picture.js ready), so the box a picture sits
   in is as tall the moment it is drawn as once the picture is in, and nothing under it moves. Before, the first
   showing drew an empty box and pushed what was under it down when the picture came. The sample picture is held back
   a moment, as a school's network would. Each box's height is read as it is put on the page (a MutationObserver runs
   before the frame is painted) and again once its picture is in. */
async function watchPictures(page) {
  await page.route('**/assets/sample-quiz/bean-trial.svg', async route => {
    await new Promise(done => setTimeout(done, 400));
    await route.continue();
  });
  await page.addInitScript(() => {
    const seen = (window.__pics = []);
    new MutationObserver(() => {
      for (const el of document.querySelectorAll('.sp-quiz-pic'))
        if (!seen.some(s => s.el === el)) seen.push({ el, first: el.getBoundingClientRect().height });
    }).observe(document, { childList: true, subtree: true });
  });
}
async function picturesHeld(page) {
  await expect(page.locator('.sp-quiz-pic-img[src]').first()).toBeVisible();
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.sp-quiz-pic-img')].every(i => i.complete && i.naturalWidth > 0),
  );
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  return page.evaluate(() =>
    window.__pics
      .filter(s => s.el.isConnected)
      .map(s => ({ first: Math.round(s.first), now: Math.round(s.el.getBoundingClientRect().height) })),
  );
}

test.describe('a question’s picture keeps its room from the first frame', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  // And on a slow phone (the CPU slowed 4x, Chromium only): the wait for the picture still ends before 1.5 s.
  for (const rate of [1, 4])
    test(`answering${rate > 1 ? ', CPU ' + rate + 'x' : ''}: the box is as tall when first drawn as once its picture is in`, async ({
      page,
      browserName,
    }) => {
      test.skip(rate > 1 && browserName !== 'chromium', 'slows the CPU through Chrome DevTools');
      await sampleOn(page, false);
      await watchPictures(page);
      await openDemo(page, {}, 'demo-card');
      if (rate > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });
      await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
      const held = await picturesHeld(page);
      expect(held.length).toBeGreaterThan(0);
      expect(held[0].now).toBeGreaterThan(100);
      for (const h of held) expect(h.first, 'first drawn, then with its picture').toBe(h.now);
    });

  test('returned: the box is as tall when first drawn as once its picture is in', async ({ page }) => {
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    for (const q of await page.locator('.sp-quiz-q').all()) await quizAnswer(q);
    await page.locator('[data-act="quiz-send-ask"]').click();
    await page.locator('[data-act="quiz-send"]').click();
    await expect(page.locator('#sp-quiz-sent')).toBeVisible();
    expect(await page.evaluate(() => StudentPage._test.quizDemoReturn({ shows: 'answers', addTotal: true }))).toBe(
      true,
    );
    // A fresh page: nothing of the picture is known yet.
    await watchPictures(page);
    await openDemo(page, {}, 'demo-card');
    await page.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
    await page
      .locator('.sp-ml-row[data-act="feedback"][data-piece="demo-quiz-check"]')
      .locator('visible=true')
      .first()
      .click();
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    await expect(page.locator('.sp-quiz[data-quiz-mode="returned"]')).toBeVisible();
    const held = await picturesHeld(page);
    expect(held.length).toBeGreaterThan(0);
    for (const h of held) expect(h.first, 'first drawn, then with its picture').toBe(h.now);
  });
});

/* No word on the student's quiz is grey (Colin's rule: no grey helper text; the board drew "Question 1 of 13" grey,
   and the rule wins): every word drawn on a quiz screen, answering (with a passage, a picture and a question's
   Levels open), Send Your Answers?, Ready to Send, Sent, Pick Up Where You Left Off, returned (each way a teacher
   shows it, Writes Later's held answers, Fix Your Answers), a question changed since it was answered, and a card's
   "Opens" line, is in the page's ink or a colour that means something (a link, Not Answered), never a grey. */
function greyWords(page) {
  return page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('.sp-quiz *, .sp-quiz-opens-line, .sp-quiz-opens-line *')) {
      if (!el.getClientRects().length || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
        continue;
      const [r, g, b] = getComputedStyle(el)
        .color.match(/[\d.]+/g)
        .map(Number);
      if (Math.max(r, g, b) - Math.min(r, g, b) < 16 && r > 60 && r < 230)
        out.push(
          el.tagName.toLowerCase() +
            '.' +
            String(el.className).split(' ')[0] +
            ' "' +
            el.textContent.trim().slice(0, 40) +
            '"',
        );
    }
    return [...new Set(out)];
  });
}

test.describe('no grey words on the student’s quiz', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const start = page => page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
  const answerAll = async page => {
    for (const q of await page.locator('.sp-quiz-q').all()) await quizAnswer(q);
  };
  async function returned(page, opts) {
    await openDemo(page, {}, 'demo-card');
    await start(page);
    await answerAll(page);
    await page.locator('[data-act="quiz-send-ask"]').click();
    await page.locator('[data-act="quiz-send"]').click();
    await expect(page.locator('#sp-quiz-sent')).toBeVisible();
    expect(await page.evaluate(o => StudentPage._test.quizDemoReturn(o), opts)).toBe(true);
    await openDemo(page, {}, 'demo-card');
    await page.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
    await page
      .locator('.sp-ml-row[data-act="feedback"][data-piece="demo-quiz-check"]')
      .locator('visible=true')
      .first()
      .click();
    await start(page);
    await expect(page.locator('.sp-quiz[data-quiz-mode="returned"]')).toBeVisible();
  }

  test('answering, sending, sent, and picking up again', async ({ page }) => {
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    await start(page);
    await expect(page.locator('.sp-quiz-q')).toHaveCount(13);
    await expect(page.locator('.sp-quiz-pic-img[src]')).toHaveCount(1);
    await page.locator('.sp-quiz-lv-btn').first().click();
    const seen = { answering: await greyWords(page) };
    await quizAnswer(page.locator('.sp-quiz-q').first());
    await page.locator('[data-act="quiz-back"]').click();
    await start(page);
    await expect(page.locator('#sp-quiz-resume')).toBeVisible();
    seen['pick up where you left off'] = await greyWords(page);
    await page.locator('[data-act="quiz-carry-on"]').click();
    await page.locator('[data-act="quiz-send-ask"]').click();
    await expect(page.locator('.sp-quiz-todo-list')).toBeVisible();
    seen['send your answers?'] = await greyWords(page);
    await page.locator('[data-act="quiz-back-to-questions"]').first().click();
    await answerAll(page);
    await page.locator('[data-act="quiz-send-ask"]').click();
    seen['ready to send'] = await greyWords(page);
    await page.locator('[data-act="quiz-send"]').click();
    await expect(page.locator('#sp-quiz-sent')).toBeVisible();
    seen.sent = await greyWords(page);
    expect(seen).toEqual({
      answering: [],
      'pick up where you left off': [],
      'send your answers?': [],
      'ready to send': [],
      sent: [],
    });
  });

  for (const opts of [{ shows: 'answers', addTotal: true }, { shows: 'right' }, { shows: 'grade', addTotal: true }])
    test('returned, ' + opts.shows, async ({ page }) => {
      await sampleOn(page, false);
      await returned(page, opts);
      expect(await greyWords(page)).toEqual([]);
    });

  test('returned while a classmate still writes it, and Fix Your Answers', async ({ page }) => {
    await sampleOn(page, false);
    // The six-question sample, whose answers Writes Later and Fix Your Answers count on: the first four kinds.
    await fourKinds(page);
    await returned(page, { shows: 'answers', wait: true });
    await expect(page.locator('.sp-quiz-held')).toBeVisible();
    expect(await greyWords(page), 'Writes Later').toEqual([]);
    await page.evaluate(() => localStorage.removeItem('gb-student-quiz-demo'));
    await returned(page, { shows: 'answers', corrections: 'half' });
    await expect(page.locator('.sp-quiz-fix').first()).toBeVisible();
    expect(await greyWords(page), 'Fix Your Answers').toEqual([]);
  });

  test('a question changed since it was answered, and a card that opens later', async ({ page }) => {
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    await start(page);
    // A question answered, then changed by the teacher; the next save finds it (e2e/quiz-changed-student.spec.js).
    await page.locator('[data-qbox="dq2"] [data-act="quiz-pick"]').first().click();
    await expect(page.locator('#sp-quiz-saved')).toContainText('Saved');
    await page.evaluate(() =>
      StudentPage._test.quizDemoChange('dq2', 'Which of these did both trays get the same of?'),
    );
    await page.locator('[data-qbox="dq1"] [data-act="quiz-pick"]').first().click();
    await expect(page.locator('[data-qbox="dq2"] .sp-quiz-chg')).toBeVisible();
    expect(await greyWords(page), 'changed').toEqual([]);
    await page.locator('[data-act="quiz-back"]').click();
    await page.evaluate(() => {
      const d = new Date();
      d.setDate(d.getDate() + 3);
      const p = n => (n < 10 ? '0' : '') + n;
      const iso = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
      StudentQuizLater.demoLater('demo-quiz-check', iso, iso);
    });
    await page.locator('[data-act="segment"][data-segment="upcoming"]').locator('visible=true').first().click();
    await expect(page.locator('.sp-quiz-opens-line').locator('visible=true')).toHaveCount(1);
    expect(await greyWords(page), 'Opens').toEqual([]);
  });
});
