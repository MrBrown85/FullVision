import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* The Quiz Creator's finish, every question type, in Demo Mode (the quiz design polish pass): the Add Question bar's
   buttons each hold their kind's name; the open question's foot is one height with its labels in line; a long
   descriptor is shown whole; Class Results' rows share their columns. And its motion, frame by frame with the CPU
   slowed 4x: a row opened, closed, moved and put back glides with everything under it (the Add Question bar, the Undo
   bar, a passage's questions) in order, never one part jumping ahead of the rest; a question opened below an open
   one lands with its head in view; a picture keeps its room from the first frame; Reduce Motion slides nothing. */

const PLANT = 'sci8-quiz-plant-growth';
const LEVEL = 'sci8-quiz-growth-explain';
const TRIAL = 'sci8-quiz-bean-trial';

async function teacherDemo(page) {
  await page.addInitScript(
    flags => flags.forEach(f => localStorage.setItem('fv-build-' + f, '1')),
    ['quizzes', 'quizCreator2', 'quizTypes', 'quizCard'],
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
async function openQuiz(page, aid) {
  await page.evaluate(id => document.querySelector('[data-action="editAssess"][data-aid="' + id + '"]').click(), aid);
  await expect(page.locator('.qz .quiz-row').first()).toBeVisible();
}
const item = (page, n) => page.locator('.qz-main > .qz-list > li').nth(n);

test.describe('the Quiz Creator’s finish', () => {
  test.use({ serviceWorkers: 'block', bypassCSP: true });
  test.beforeEach(async ({ page }) => demoStudentPageOff(page));

  for (const font of FONTS)
    test(`Add Question: every kind’s button holds its name, one width, ${font} font`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await teacherDemo(page);
      await openQuiz(page, PLANT);
      await useFont(page, font);
      for (const width of [1280, 1440, 1680]) {
        await page.setViewportSize({ width, height: 900 });
        const btns = await page
          .locator('.qz-add-btn')
          .evaluateAll(els =>
            els.map(e => ({ name: e.textContent, over: e.scrollWidth - e.clientWidth, w: e.offsetWidth })),
          );
        expect(btns.length).toBeGreaterThanOrEqual(9);
        for (const b of btns) expect(b.over, b.name + ' at ' + width).toBeLessThanOrEqual(0);
        expect(new Set(btns.map(b => b.w)).size, 'one width at ' + width).toBe(1);
      }
    });

  for (const font of FONTS)
    test(`the open question’s foot is one height, its labels in line, and a long descriptor shows whole, ${font} font`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await teacherDemo(page);
      await openQuiz(page, LEVEL);
      await useFont(page, font);
      // Question 5 is a Text question assessed by level, with Assessed By in its foot.
      await item(page, 4).locator('.quiz-row').click();
      const ed = page.locator('.qz-item.is-open .qz-edit');
      await expect(ed.locator('.qz-edit-foot .qz-seg')).toBeVisible();
      for (const width of [1280, 1440, 1680]) {
        await page.setViewportSize({ width, height: 900 });
        const foot = await ed.locator('.qz-edit-foot').evaluate(f => ({
          heights: [...f.querySelectorAll('.qz-tag, .qz-seg, .qz-step, .qz-done')].map(c =>
            Math.round(c.getBoundingClientRect().height),
          ),
          labels: [...f.querySelectorAll('.qz-label')].map(l => Math.round(l.getBoundingClientRect().top)),
        }));
        expect(new Set(foot.heights).size, 'heights at ' + width + ': ' + foot.heights).toBe(1);
        expect(new Set(foot.labels).size, 'labels at ' + width + ': ' + foot.labels).toBe(1);
        // Each descriptor wraps in its box: none of its words is cut off.
        const cut = await ed
          .locator('[data-quiz-f="desc"]')
          .evaluateAll(els => els.map(e => Math.max(e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight)));
        expect(cut, 'descriptors at ' + width).toEqual([0, 0, 0, 0]);
      }
      // A long one wraps onto more lines; Enter starts no new paragraph.
      const box = ed.getByRole('textbox', { name: 'Extending descriptor' });
      const long = 'Compares the results of a trial in depth and explains why they differ, '.repeat(3).trim();
      await box.fill(long);
      await box.press('Enter');
      await expect(box).toHaveValue(long);
      expect(await box.evaluate(e => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
      expect(await box.evaluate(e => e.getBoundingClientRect().height)).toBeGreaterThan(60);
    });

  test('a new question of each kind has one gap between its parts: nothing empty takes a row', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await teacherDemo(page);
    await page.locator('[data-atb="new"]').click();
    await page.locator('[data-action="newQuiz"]').click();
    await expect(page.locator('.qz-item.is-open')).toBeVisible();
    const kinds = await page.locator('.qz-add [data-qc="add"]').evaluateAll(els => els.map(e => e.dataset.v));
    expect(kinds.length).toBeGreaterThanOrEqual(8);
    for (const kind of kinds) {
      await page.locator('.qz-add [data-v="' + kind + '"]').click();
      const empty = await page
        .locator('.qz-item.is-open .qz-edit')
        .evaluate(ed =>
          [...ed.children]
            .filter(c => getComputedStyle(c).display !== 'none' && c.getBoundingClientRect().height === 0)
            .map(c => c.className),
        );
      expect(empty, 'empty rows in a new ' + kind).toEqual([]);
    }
  });

  test('Class Results: every row’s bar and counts start where the row above’s do', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await teacherDemo(page);
    for (const aid of [PLANT, LEVEL]) {
      await page.goto('/gradebook?course=sci8');
      await page.waitForSelector('#gb-data .gb-stats-row td');
      await page.evaluate(id => ClassResults.open('sci8', id), aid);
      await expect(page.locator('.crq-row').first()).toBeVisible();
      const cols = await page.locator('.crq-row').evaluateAll(rows =>
        rows.map(r => {
          const at = sel => {
            const e = r.querySelector(sel);
            return e ? Math.round(e.getBoundingClientRect().left) : null;
          };
          return { q: at('.crq-q'), tag: at('.crq-tag'), bar: at('.crq-bar'), pct: at('.crq-pct') };
        }),
      );
      for (const k of ['q', 'tag', 'bar', 'pct'])
        expect(new Set(cols.map(c => c[k]).filter(x => x != null)).size, k + ' on ' + aid).toBe(1);
      // A count still to assess sits under the counts and widens nothing: the share right sits close after them.
      const gap = await page
        .locator('.crq-row')
        .first()
        .evaluate(
          r =>
            r.querySelector('.crq-pct').getBoundingClientRect().left -
            r.querySelector('.crq-nums').getBoundingClientRect().right,
        );
      expect(gap, 'between the counts and the share on ' + aid).toBeLessThanOrEqual(16);
      expect(await page.locator('#class-results').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await page.keyboard.press('Escape');
    }
  });
});

/* ── Motion ───────────────────────────────────────────────────────────── */

/* The questions and passages down the card, the Add Question bar and the Undo bar: what a glide moves, top level. */
const PARTS = '.qz-main > .qz-list > li, .qz-add, .qz-undo';

/** From now until stop: where each part is before the change, each glide the page asks for (Element.animate, as
 *  teacher/quiz-glide.ts asks), and every frame drawn. The glides are read as they are asked, so a slow machine that
 *  draws no frame in the middle of one (GitHub's runners with the CPU slowed 4x) still shows what moved and how. */
function record(page) {
  return page.evaluate(parts => {
    const key = el => el.getAttribute('data-k') || el.className.split(' ')[0];
    const tops = () =>
      [...document.querySelectorAll(parts)].map(el => ({ k: key(el), top: el.getBoundingClientRect().top }));
    const W = (window.__rec = { on: true, frames: [], glides: [], before: tops(), tops });
    if (!window.__animateWas) {
      window.__animateWas = Element.prototype.animate;
      Element.prototype.animate = function (k, o) {
        const r = window.__rec;
        if (r && r.on && this.matches(parts)) {
          const from = Array.isArray(k) && k[0] && /translateY\((-?[\d.]+)px\)/.exec(k[0].transform || '');
          r.glides.push({ k: key(this), dy: from ? Number(from[1]) : 0, ms: typeof o === 'object' ? o.duration : o });
        }
        return window.__animateWas.call(this, k, o);
      };
    }
    // Parts drawn away from their place in a frame: a slide.
    const slid = () =>
      [...document.querySelectorAll('.qz-list li, .qz-add, .qz-undo, .qz-side, [data-glide]')].filter(
        el => !['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(getComputedStyle(el).transform),
      ).length;
    const tick = () => {
      if (!W.on) return;
      W.frames.push({ f: tops(), slides: slid() });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, PARTS);
}
/** Once every glide has ended: the record, with where each part landed. */
async function stop(page) {
  await page.waitForTimeout(300);
  await page.waitForFunction(() =>
    document.getAnimations().every(a => a.playState !== 'running' || !isFinite(a.effect.getComputedTiming().endTime)),
  );
  return page.evaluate(() => {
    const W = window.__rec;
    W.on = false;
    return { frames: W.frames, glides: W.glides, before: W.before, after: W.tops() };
  });
}

/** Each part that moved glided there from where it was on screen (a glide asked of it, from its old place, on the
 *  motion token's 220 ms), and all of them start, and so stay, in their order down the card: none starts above one
 *  before it. Every frame drawn says the same. Two that swap places pass each other; the rest keep their order. */
function glidedInOrder(rec, what, swapped = []) {
  const was = Object.fromEntries(rec.before.map(x => [x.k, x.top]));
  const start = [];
  for (const { k, top } of rec.after) {
    const glide = rec.glides.filter(g => g.k === k).pop();
    if (k in was && Math.abs(top - was[k]) > 20) {
      expect(glide, `${what}: ${k} moved ${Math.round(top - was[k])} px with no glide`).toBeTruthy();
      expect(Math.abs(top + glide.dy - was[k]), `${what}: ${k} glides from where it was`).toBeLessThanOrEqual(2);
      expect(glide.ms, `${what}: ${k}'s glide`).toBeGreaterThanOrEqual(150);
    }
    start.push({ k, top: top + (glide ? glide.dy : 0) });
  }
  const inOrder = (list, when) => {
    const f = list.filter(x => !swapped.includes(x.k));
    for (let j = 1; j < f.length; j++)
      expect(f[j].top, `${what}: ${when}, ${f[j].k} above ${f[j - 1].k}`).toBeGreaterThan(f[j - 1].top);
  };
  inOrder(start, 'as the glide starts');
  rec.frames.forEach((fr, i) => inOrder(fr.f, 'frame ' + i));
}

test.describe('the Quiz Creator’s motion, with the CPU slowed 4x', () => {
  test.use({ serviceWorkers: 'block', bypassCSP: true, viewport: { width: 1440, height: 900 } });
  test.beforeEach(async ({ page }) => demoStudentPageOff(page));

  test('a row opened, closed, moved and put back glides with everything under it, in order', async ({ page }) => {
    test.setTimeout(90000);
    await teacherDemo(page);
    await openQuiz(page, PLANT);
    await item(page, 0).scrollIntoViewIfNeeded();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    // Opened with none open: the rows under it and Add Question move down together, under it.
    await record(page);
    await item(page, 1).locator('.quiz-row').click();
    glidedInOrder(await stop(page), 'opened');
    // Done: they come back up together.
    await page.locator('.qz-item.is-open [data-qc="done"]').scrollIntoViewIfNeeded();
    await record(page);
    await page.locator('.qz-item.is-open [data-qc="done"]').click();
    glidedInOrder(await stop(page), 'closed');
    // One opened below an open one: the one above closes, and the one opened lands with its head in view.
    await item(page, 0).locator('.quiz-row').click();
    await page.waitForTimeout(600);
    await item(page, 3).scrollIntoViewIfNeeded();
    await record(page);
    await item(page, 3).locator('.quiz-row').click();
    glidedInOrder(await stop(page), 'opened below an open one');
    // Its head is inside what its scrolling box shows, not above it.
    const below = await page.locator('.qz-item.is-open .qz-edit-bar').evaluate(e => {
      let p = e.parentElement;
      while (p && !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY)))
        p = p.parentElement;
      return e.getBoundingClientRect().top - (p ? p.getBoundingClientRect().top : 0);
    });
    expect(below, 'the open question’s head in view').toBeGreaterThanOrEqual(0);
    await page.locator('.qz-item.is-open [data-qc="done"]').click();
    await page.waitForTimeout(600);
    // Move Down, then Undo: the two swap places, and the Undo bar comes and goes in its place.
    const pair = [await item(page, 1).getAttribute('data-k'), await item(page, 2).getAttribute('data-k')];
    await item(page, 1).locator('.qz-more').click();
    await page.locator('.qz-menu').getByRole('menuitem', { name: 'Move Down' }).scrollIntoViewIfNeeded();
    await record(page);
    await page.locator('.qz-menu').getByRole('menuitem', { name: 'Move Down' }).click();
    glidedInOrder(await stop(page), 'moved down', pair);
    await page.locator('.qz-undo [data-qc="undo"]').scrollIntoViewIfNeeded();
    await record(page);
    await page.locator('.qz-undo [data-qc="undo"]').click();
    glidedInOrder(await stop(page), 'put back', pair);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });

  test('a passage’s questions glide with its row, and its picture keeps its room from the first frame', async ({
    page,
  }) => {
    test.setTimeout(90000);
    await teacherDemo(page);
    await openQuiz(page, TRIAL);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    // Question 2 under the passage has the sample's picture: opened, the question is the height it keeps from the
    // moment it is drawn, before any frame (the picture was asked for, with its size, when the quiz was drawn), and
    // what is under it glides. Its height is read as the drawing lands, not by frames, which a slow machine skips.
    await page.locator('.qz-ps-list > li').nth(1).scrollIntoViewIfNeeded();
    await page.evaluate(() => {
      window.__drawn = [];
      new MutationObserver(() => {
        const ed = document.querySelector('.qz-item.is-open .qz-edit');
        if (ed) window.__drawn.push(ed.getBoundingClientRect().height);
      }).observe(document.getElementById('quiz-mount'), { childList: true, subtree: true, attributes: true });
    });
    await record(page);
    await page.locator('.qz-ps-list > li').nth(1).locator('.quiz-row').click();
    glidedInOrder(await stop(page), 'opened under the passage');
    await expect(page.locator('.qz-item.is-open .qz-pic .sp-quiz-pic-img')).toHaveAttribute('src', /.+/);
    const drawn = await page.evaluate(() => window.__drawn);
    const now = await page.locator('.qz-item.is-open .qz-edit').evaluate(e => e.getBoundingClientRect().height);
    expect(drawn.length, 'the open question drawn').toBeGreaterThan(0);
    for (const h of drawn)
      expect(
        Math.abs(h - now),
        'the open question’s height as drawn and once its picture shows: ' + drawn + ' / ' + now,
      ).toBeLessThanOrEqual(1);
    await page.locator('.qz-item.is-open [data-qc="done"]').click();
    await page.waitForTimeout(600);
    // The passage opened and shut: its row and its questions move as one.
    await page.locator('.qz-ps-row').scrollIntoViewIfNeeded();
    await record(page);
    await page.locator('.qz-ps-row').click();
    glidedInOrder(await stop(page), 'passage opened');
    await page.locator('.qz-item.is-open [data-qc="psDone"]').scrollIntoViewIfNeeded();
    await record(page);
    await page.locator('.qz-item.is-open [data-qc="psDone"]').click();
    glidedInOrder(await stop(page), 'passage shut');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });

  test('an Ordering item moved glides to its place', async ({ page }) => {
    await teacherDemo(page);
    await openQuiz(page, 'sci8-quiz-how-we-see');
    await item(page, 0).locator('.quiz-row').click();
    const rows = page.locator('.qz-item.is-open .qz-ord-row');
    const second = await rows.nth(1).locator('input').inputValue();
    // Each glide asked of an item, as it is asked.
    await page.evaluate(() => {
      window.__glides = [];
      const was = Element.prototype.animate;
      Element.prototype.animate = function (k, o) {
        if (this.classList.contains('qz-ord-row')) window.__glides.push(JSON.stringify(k));
        return was.call(this, k, o);
      };
    });
    await rows.nth(1).locator('[data-qc="itemUp"]').click();
    await expect(rows.nth(0).locator('input')).toHaveValue(second);
    const glides = await page.evaluate(() => window.__glides);
    expect(glides.length, 'the two items that swapped glide').toBe(2);
    expect(glides.every(g => g.includes('translateY'))).toBe(true);
  });

  test('under Reduce Motion nothing slides, and the Levels chevron still turns', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await teacherDemo(page);
    await openQuiz(page, PLANT);
    await record(page);
    await item(page, 1).locator('.quiz-row').click();
    let frames = await stop(page);
    expect(
      frames.frames.reduce((n, f) => n + f.slides, 0),
      'slides while opening',
    ).toBe(0);
    await item(page, 3).locator('.qz-more').click();
    await record(page);
    await page.locator('.qz-menu').getByRole('menuitem', { name: 'Move Down' }).click();
    frames = await stop(page);
    expect(
      frames.frames.reduce((n, f) => n + f.slides, 0),
      'slides while moving',
    ).toBe(0);
    // Preview as a Student's Levels: a chevron's turn is not motion (docs/design.md), so it keeps its transition.
    await page.goto('/assignments?course=sci8');
    await page.waitForSelector('[data-action="showNewForm"]');
    await openQuiz(page, LEVEL);
    await item(page, 4).locator('.quiz-row').click();
    await page.locator('.qz').getByRole('button', { name: 'Preview as a Student' }).click();
    const chev = page.locator('.qz-pv-lv > .qz-quiet .qz-chev').first();
    await expect(chev).toBeVisible();
    expect(await chev.evaluate(e => parseFloat(getComputedStyle(e).transitionDuration))).toBeGreaterThan(0);
  });
});
