/* What a page's motion is made of, for the two fingerprints of it with Reduce Motion off (e2e/reduce-motion-identity*.spec.js):
   every element's computed transition and animation, and what opening a surface starts. */
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { expect } from '@playwright/test';

/* Every element's transition and animation, one line each. */
export const dumpStyles = () => {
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

/* What opening a surface starts, the same on any runner: the pointer moved off, earlier motion run to its end, then the
   page's animation clock held still (DevTools' playback rate 0) while the surface opens, so every animation the
   open starts is caught at its first frame and nothing that follows it starts. The page's own timers are held with
   it (holdTimers): a slide's fallback end (ui.js's _panelOnSettled, 360 ms) runs on a timer, not on the held clock,
   and on a slow runner it fired before the read, fading in the class picker after the student list's slide and
   taking help-sliding off the Help panel mid-slide (GitHub, main, Dec 9 2026). */
const READ_AT = 40;
export async function opened(page, open) {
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

/* A page of its own for each surface, so one run takes the whole fingerprint (a test per surface would be split
   across the browser shards, each with its own `got`). */
export async function fresh(browser, viewport) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: 'no-preference' });
  const page = await context.newPage();
  if (process.env.FV_SLOW) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_SLOW) });
  }
  return page;
}

/** Holds `got` to the fingerprint kept in e2e/fixtures/, or takes it again with FV_WRITE_FP=1. */
export function sameAsKept(got, fixture) {
  const file = resolve('e2e/fixtures', fixture);
  if (process.env.FV_WRITE_FP) {
    writeFileSync(file, JSON.stringify(got, null, 1) + '\n');
    return;
  }
  expect(existsSync(file)).toBe(true);
  const want = JSON.parse(readFileSync(file, 'utf8'));
  expect(Object.keys(got).sort()).toEqual(Object.keys(want).sort());
  for (const k of Object.keys(want)) expect(got[k], k).toEqual(want[k]);
}
