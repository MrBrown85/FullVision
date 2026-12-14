/**
 * With Reduce Motion off, the app moves exactly as it did before Reduce Motion
 * learned to fade (Colin, Dec 5 2026: reduced motion fades; everything else is
 * untouched; docs/decisions/2026-12-05-reduce-motion-fades.md). The fingerprint
 * in e2e/fixtures/reduce-motion-off.json was taken from the code before that
 * change: every element's computed transition and animation on four teacher
 * pages, the phone and the student page, and, for the surfaces that animate
 * when opened (the New Assessment dialog, a toast, the student list, the Help
 * panel, a phone tab and a student tab), each animation's timing and its look
 * at five points along it. Any difference fails. Retaken once on purpose, Dec 6
 * 2026, for one line: the student page's redesigned tab bar (#2408) gives the
 * lit tab a 0.22 s transform transition in place of the 100 ms scale. Dec 8 2026: the seven sample quizzes the
 * quizTypes switch adds to Assignments, each card's line the same as every other card's, added by hand. Dec 13 2026:
 * retaken after boot finishes (appBooted): the old one moved to the page while boot was still drawing, so /gradebook
 * had no student rows and no class picker. Only lines the booted pages add or that boot's draw sets differ.
 *
 * To take it again: FV_WRITE_FP=1 npx playwright test reduce-motion-identity, then prettier --write the fixture.
 * FV_SLOW=4 runs it with the CPU slowed four times (Chromium), as GitHub's runners are.
 */
import { test, expect } from '@playwright/test';
import { sampleQuizzesUnreturned } from './demo-quizzes.js';
import { appBooted } from './app-booted.js';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve } from 'path';

const FILE = resolve('e2e/fixtures/reduce-motion-off.json');
test.use({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'no-preference' });

/* Every element's transition and animation, one line each. */
const dumpStyles = () => {
  const out = {};
  const lab = el => {
    const c = typeof el.className === 'string' ? el.className.trim().split(/\s+/).sort().join('.') : '';
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (c ? '.' + c : '');
  };
  const add = (el, pseudo) => {
    const s = getComputedStyle(el, pseudo || null);
    const t = [s.transitionProperty, s.transitionDuration, s.transitionDelay, s.transitionTimingFunction].join(' | ');
    const a = [
      s.animationName,
      s.animationDuration,
      s.animationDelay,
      s.animationTimingFunction,
      s.animationFillMode,
    ].join(' | ');
    if (t === 'all | 0s | 0s | ease' && a.startsWith('none | 0s')) return;
    out[lab(el) + (pseudo || '')] = 'T ' + t + ' A ' + a;
  };
  document.querySelectorAll('body, body *').forEach(el => {
    add(el);
    add(el, '::before');
    add(el, '::after');
  });
  return out;
};

/* Each running animation: its target, timing and its look at 0, 25, 50, 75 and 99%. */
const sampleAnimations = () => {
  const lab = el =>
    el.tagName.toLowerCase() +
    (el.id ? '#' + el.id : '') +
    '.' +
    String(el.className).trim().split(/\s+/).sort().join('.');
  const props = [
    'opacity',
    'transform',
    'width',
    'marginRight',
    'marginLeft',
    'height',
    'top',
    'left',
    'backgroundColor',
    'boxShadow',
  ];
  // A transition that changes nothing on screen (a focus ring already in its end colour) is left out: it is not
  // motion, and whether it is still running 40 ms after the click depends on how fast the runner is.
  return document
    .getAnimations()
    .filter(a => a.effect && a.effect.target)
    .map(a => {
      a.pause();
      const tm = a.effect.getComputedTiming();
      const el = a.effect.target;
      const d = Number(tm.duration) || 0;
      const frames = [0, 0.25, 0.5, 0.75, 0.99].map(f => {
        a.currentTime = (tm.delay || 0) + d * f;
        const s = getComputedStyle(el);
        return props.map(p => s[p]);
      });
      // A length depends on the fonts (a label is wider on CI's Linux than on a Mac), and so does a transform
      // measured from the layout (a pill gliding from one tab's width to another's), so a length or any number in
      // a matrix is kept as how far along its own move it is (0 to 1), or "=" when it doesn't move. Opacity,
      // colours and timing are kept exactly.
      const nums = v => {
        const out = [];
        const isMatrix = /^matrix/.test(v);
        v.replace(/-?\d*\.?\d+(px)?/g, (m, px) => {
          out.push({ n: parseFloat(m), len: !!px || isMatrix });
          return m;
        });
        return out;
      };
      const looks = frames.map(vals =>
        vals
          .map((v, j) => {
            const a0 = nums(frames[0][j]);
            const aN = nums(frames[frames.length - 1][j]);
            const toks = nums(v);
            let i = 0;
            return v.replace(/-?\d*\.?\d+(px)?/g, m => {
              const tok = toks[i];
              const from = a0[i];
              const to = aN[i];
              i++;
              if (!tok.len || !from || !to) return m;
              const span = to.n - from.n;
              return Math.abs(span) < 0.01 ? '=' : String(Math.round(((tok.n - from.n) / span) * 1000) / 1000);
            });
          })
          .join(','),
      );
      return {
        target: lab(el),
        name: a.animationName || a.transitionProperty || '',
        type: a.constructor.name,
        duration: d,
        delay: tm.delay,
        easing: tm.easing,
        looks,
      };
    })
    .filter(x => x.looks.some(l => l !== x.looks[0]))
    .sort((x, y) => JSON.stringify(x).localeCompare(JSON.stringify(y)));
};

async function teacherDemo(page, route) {
  await page.route('**/help/index.json', r => r.fulfill({ contentType: 'application/json', body: '[]' }));
  // The sample class's grades as they were: Demo Mode's confirm and return of two sample quizzes is not made.
  await sampleQuizzesUnreturned(page);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  if (route !== '/dashboard') await page.evaluate(r => window.Router.navigate(r), route);
  await page.locator('.page-main').waitFor();
  // The start-up screen goes once the first page is drawn; it is no part of a page's fingerprint. With the quizCard
  // switch on, a GitHub runner drew the first page late enough that /gradebook's dump still held it, fading.
  await expect(page.locator('#app-loading')).toHaveCount(0, { timeout: 15000 });
  await page.waitForTimeout(1500);
}

/* What opening a surface starts, the same on any runner: the pointer moved off, earlier motion run to its end, then the
   page's animation clock held still (DevTools' playback rate 0) while the surface opens, so every animation the
   open starts is caught at its first frame and nothing that follows it starts. The page's own timers are held with
   it (holdTimers): a slide's fallback end (ui.js's _panelOnSettled, 360 ms) runs on a timer, not on the held clock,
   and on a slow runner it fired before the read, fading in the class picker after the student list's slide and
   taking help-sliding off the Help panel mid-slide (GitHub, main, Dec 9 2026). */
const READ_AT = 40;
async function opened(page, open) {
  await page.mouse.move(0, 0);
  await page.evaluate(() =>
    document.getAnimations().forEach(a => {
      if (a.effect && a.effect.getComputedTiming().endTime !== Infinity) a.finish();
    }),
  );
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  await page.evaluate(holdTimers, READ_AT);
  await open();
  await page.waitForTimeout(READ_AT);
  const out = await page.evaluate(sampleAnimations);
  await page.evaluate(() => window.__fvTimers.release());
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
  await cdp.detach();
  return out;
}

/* From now until release(), a timer the page sets for later than the read (more than `readAt` ms) waits, and then
   runs its full delay from release(), as the animation clock it paces was held too. A timer due by the read runs as
   usual: it is part of what the open draws. clearTimeout works on a held timer and on one released. */
function holdTimers(readAt) {
  const w = window;
  if (!w.__fvTimers) {
    const set = w.setTimeout.bind(w);
    const clear = w.clearTimeout.bind(w);
    const held = new Map();
    const moved = new Map();
    let next = 1e9;
    const t = { on: false };
    t.release = () => {
      t.on = false;
      held.forEach(([fn, ms, args], id) => moved.set(id, set(fn, ms, ...args)));
      held.clear();
    };
    w.setTimeout = (fn, ms, ...args) => {
      if (!t.on || !(Number(ms) > readAt)) return set(fn, ms, ...args);
      held.set(next, [fn, ms, args]);
      return next++;
    };
    w.clearTimeout = id => {
      if (held.delete(id)) return;
      clear(moved.has(id) ? moved.get(id) : id);
      moved.delete(id);
    };
    w.__fvTimers = t;
  }
  w.__fvTimers.on = true;
}

const got = {};
const record = (k, v) => {
  got[k] = v;
};

/* A page of its own for each surface, so one run takes the whole fingerprint (a test per surface would be split
   across the browser shards, each with its own `got`). */
async function fresh(browser, viewport) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: 'no-preference' });
  const page = await context.newPage();
  if (process.env.FV_SLOW) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_SLOW) });
  }
  return page;
}

async function teacherPages(browser) {
  for (const route of ['/dashboard', '/assignments', '/gradebook', '/observations']) {
    const page = await fresh(browser, { width: 1440, height: 900 });
    await teacherDemo(page, route);
    record('styles ' + route, await page.evaluate(dumpStyles));
    await page.context().close();
  }
}

async function teacherSurfaces(browser) {
  const page = await fresh(browser, { width: 1440, height: 900 });
  await teacherDemo(page, '/assignments');
  record(
    'dialog',
    await opened(page, () =>
      page
        .getByRole('button', { name: /^(\+ )?New Assessment$/ })
        .first()
        .click(),
    ),
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  record(
    'toast',
    await opened(page, () => page.evaluate(() => window.showUndoToast && window.showUndoToast('Moved', () => {}))),
  );
  await page.waitForTimeout(300);
  record('sidebar', await opened(page, () => page.click('[data-action="toggleSidebar"]')));
  await page.waitForTimeout(600);
  // The slide has ended and the class picker's fade with it, so neither lands in the next read.
  await expect(page.locator('#page-layout')).not.toHaveClass(/sidebar-(sliding|settled)/);
  record('help', await opened(page, () => page.click('[data-action="toggleHelp"]')));
  await page.waitForTimeout(600);
  await expect(page.locator('#page-layout')).not.toHaveClass(/help-sliding/);
  record('styles after panels', await page.evaluate(dumpStyles));
  await page.context().close();
}

async function phone(browser) {
  const page = await fresh(browser, { width: 393, height: 852 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await page.waitForTimeout(1500);
  record('phone styles', await page.evaluate(dumpStyles));
  const tabs = page.locator('.m-tab-bar [data-tab], .m-tabbar [data-tab], nav [data-tab]');
  if ((await tabs.count()) > 1) record('phone tab', await opened(page, () => tabs.nth(1).click()));
  await page.context().close();
}

async function student(browser) {
  const page = await fresh(browser, { width: 1440, height: 900 });
  await page.goto('/s/#demo-card-send');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  const tab = id =>
    page
      .locator('.sp-tab[data-tab="' + id + '"]')
      .locator('visible=true')
      .first();
  await tab('assignments').click();
  await page.locator('.sp-deck .sp-piece').first().waitFor();
  await page.waitForTimeout(1200);
  record('student styles', await page.evaluate(dumpStyles));
  record('student tab', await opened(page, () => tab('learning').click()));
  await page.context().close();
}

test('Reduce Motion off: the same as the fingerprint taken before the change', async ({ browser }) => {
  test.setTimeout(180_000);
  await teacherPages(browser);
  await teacherSurfaces(browser);
  await phone(browser);
  await student(browser);
  if (process.env.FV_WRITE_FP) {
    writeFileSync(FILE, JSON.stringify(got, null, 1) + '\n');
    return;
  }
  expect(existsSync(FILE)).toBe(true);
  const want = JSON.parse(readFileSync(FILE, 'utf8'));
  expect(Object.keys(got).sort()).toEqual(Object.keys(want).sort());
  for (const k of Object.keys(want)) expect(got[k], k).toEqual(want[k]);
});
