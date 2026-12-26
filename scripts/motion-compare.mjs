#!/usr/bin/env node
// Presses the same button in today's app and in the new web app, on every page in Demo Mode, and lists what moves in one
// and not in the other, or for another length of time. A list for a person to act on, not a check: nothing runs it.
//
//   PORT=8491 node scripts/dev-local.mjs --demo                                          (today's app)
//   npx vite build --config vite.app.config.mjs
//   SUPABASE_URL=https://e2e-test.supabase.co SUPABASE_KEY=k npx vite preview --config vite.app.config.mjs \
//     --outDir dist-app --port 9491 --strictPort                                         (the new one)
//   node scripts/motion-compare.mjs [page …] [--out file.json]
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const TODAY = process.env.TODAY || 'http://localhost:8491';
const NEW = process.env.NEW || 'http://localhost:9491';
const WORKERS = Number(process.env.WORKERS) || 3;

const CLASS = 'course=sci8';
/** Each page, at its address in both apps, or at one in each, with what is pressed there to reach it. */
const PLACES = {
  dashboard: '/dashboard',
  assignments: '/assignments',
  bulletins: '/bulletins',
  observations: '/observations',
  gradebook: '/gradebook',
  'write-comments': `/reports?${CLASS}&tab=questionnaire`,
  'print-reports': `/reports?${CLASS}&tab=progress`,
  student: `/student?id=st1&${CLASS}`,
  'new-assessment': [['/assignments', '+ new assessment'], `/assignments/new?${CLASS}`],
  'class-settings': [`/dashboard?manage=details&${CLASS}`, `/class-settings?manage=details&${CLASS}`],
  'class-grading': [`/dashboard?manage=grading&${CLASS}`, `/class-settings?manage=grading&${CLASS}`],
  settings: [['/dashboard', 'account menu', 'settings'], '/settings'],
};

/** Never pressed: they leave, delete, print or open what is not the page's. */
const LEFT_ALONE =
  /delete|remove|sign out|reset|leave demo|demo mode|download|export|^print|save as|report a problem|go to today|google|microphone|record/i;
const MAX = Number(process.env.MAX) || 60;
/** Shorter differences than this are not seen. */
const SAME = 45;

/** Runs in the page: keeps every animation that starts, by script, by keyframes or by transition. */
function recorder() {
  const seen = (window.__motion = { log: [], since: 0, first: 0, gap: 0 });
  const nameOf = el => {
    const near = el.closest('[role],[aria-label],button,section,nav,dialog') ?? el;
    const said = near.getAttribute('aria-label') || near.getAttribute('role') || near.tagName.toLowerCase();
    return `${said} .${String(el.className?.baseVal ?? el.className ?? '').split(' ')[0]}`.slice(0, 60);
  };
  const MOVES = {
    transform: 'move',
    translate: 'move',
    scale: 'scale',
    height: 'size',
    maxHeight: 'size',
    width: 'size',
    marginTop: 'size',
    marginLeft: 'move',
    top: 'move',
    left: 'move',
    gridTemplateRows: 'size',
    clipPath: 'size',
    gridTemplateColumns: 'size',
    opacity: 'fade',
  };
  const keep = (el, motion, by) => {
    try {
      const { duration, easing, delay } = motion.effect.getComputedTiming();
      const frames = motion.effect.getKeyframes();
      const kinds = new Set();
      for (const key of Object.keys(MOVES)) {
        const values = new Set(frames.map(frame => frame[key]).filter(value => value !== undefined));
        if (values.size > 1 || (values.size === 1 && frames.some(frame => frame[key] === undefined)))
          kinds.add(MOVES[key]);
      }
      if (!kinds.size || typeof duration !== 'number') return;
      const { width, height } = el.getBoundingClientRect();
      if (motion.effect.getTiming().iterations === Infinity) return;
      seen.log.push({
        by,
        el: nameOf(el),
        kinds: [...kinds].sort(),
        ms: Math.round(duration + (delay || 0)),
        easing: frames[0]?.easing && frames[0].easing !== 'linear' ? frames[0].easing : easing,
        size: Math.round(width * height),
        at: Math.round(performance.now() - seen.since),
      });
    } catch {
      /* gone already */
    }
  };
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (...args) {
    const motion = animate.apply(this, args);
    keep(this, motion, 'script');
    return motion;
  };
  const known = new WeakSet();
  const heard = event => {
    const el = event.target;
    if (!(el instanceof Element)) return;
    for (const motion of el.getAnimations({ subtree: false })) {
      if (known.has(motion) || motion.constructor === Animation) continue;
      known.add(motion);
      keep(el, motion, motion.constructor === CSSTransition ? 'transition' : 'keyframes');
    }
  };
  document.addEventListener('animationstart', heard, true);
  document.addEventListener('transitionrun', heard, true);
  window.print = () => {};
  window.__watch = () => {
    seen.log = [];
    seen.first = 0;
    seen.gap = 0;
    seen.changes = 0;
    const root = document.body;
    const watcher = new MutationObserver(list => {
      seen.changes += list.length;
      if (!seen.first && seen.since)
        requestAnimationFrame(() => (seen.first ||= Math.round(performance.now() - seen.since)));
    });
    watcher.observe(root, { childList: true, subtree: true, attributes: true, characterData: true });
    addEventListener('pointerdown', () => (seen.since = performance.now()), { capture: true, once: true });
    seen.since = 0;
    let last = 0;
    const tick = now => {
      if (seen.since && last && now > seen.since) seen.gap = Math.max(seen.gap, Math.round(now - last));
      last = now;
      if (!seen.stop) requestAnimationFrame(tick);
    };
    seen.stop = false;
    requestAnimationFrame(tick);
    window.__done = () => {
      watcher.disconnect();
      seen.stop = true;
      return { log: seen.log, first: seen.first, gap: seen.gap, changes: seen.changes };
    };
  };
}

/** Every button in sight, by what it is called, once each. Those of a long list are taken three times at most. */
function buttonsIn() {
  const names = [];
  const alike = {};
  const over = [...document.querySelectorAll('[role=dialog],[role=alertdialog],[aria-modal=true]')].filter(
    el => el.offsetWidth && !el.closest('[inert]'),
  );
  for (const el of document.querySelectorAll(
    'button,[role=button],[role=tab],[role=menuitem],[role=menuitemradio],[role=option],[role=radio],[role=switch],summary,input[type=checkbox]',
  )) {
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height || box.bottom < 0 || box.top > innerHeight || el.disabled || el.closest('[inert]'))
      continue;
    if (over.length && !over.some(each => each.contains(el)) && !el.closest('[role=menu],[role=listbox]')) continue;
    const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    if (!top || !(el.contains(top) || top.contains(el))) continue;
    const name = (el.getAttribute('aria-label') || el.innerText || el.title || el.labels?.[0]?.innerText || '')
      .replace(/\s+/g, ' ')
      .replace(/[▾▸›⌄…]/g, '')
      .replace(/\d+/g, '#')
      .trim()
      .toLowerCase()
      .slice(0, 70);
    if (!name) continue;
    const like = `${el.tagName}.${String(el.className).split(' ')[0]}`;
    alike[like] = (alike[like] ?? 0) + 1;
    if (alike[like] > 12 || names.some(one => one.name === name)) continue;
    names.push({ name, x: box.x + box.width / 2, y: box.y + box.height / 2 });
  }
  return names;
}

const browser = await chromium.launch();

const VIEW = { viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' };

/** Demo Mode as it starts, which every press begins from: a press can close the student list for good. */
async function demoOf(app) {
  const context = await browser.newContext(VIEW);
  const page = await context.newPage();
  await page.goto(`${app}/login.html?demo=1`);
  await page.waitForURL(/dashboard/, { timeout: 30_000 });
  await page.waitForTimeout(1500);
  const state = await context.storageState({ indexedDB: true });
  await context.close();
  return state;
}
const demo = { [TODAY]: await demoOf(TODAY), [NEW]: await demoOf(NEW) };

/** `run`, on the place freshly opened. */
async function on(app, place, run) {
  const context = await browser.newContext({ ...VIEW, storageState: demo[app] });
  try {
    await context.addInitScript(recorder);
    const page = await context.newPage();
    page.on('dialog', dialog => void dialog.dismiss().catch(() => {}));
    page.on('filechooser', () => {});
    context.on('page', other => other !== page && void other.close().catch(() => {}));
    const [address, ...first] = [
      Array.isArray(PLACES[place]) ? PLACES[place][app === TODAY ? 0 : 1] : PLACES[place],
    ].flat();
    await page.goto(app + address);
    await page.waitForFunction(() => document.querySelectorAll('button').length > 2, null, { timeout: 20_000 });
    await page.waitForTimeout(900);
    for (const name of first) {
      const one = (await page.evaluate(buttonsIn)).find(each => each.name === name);
      if (!one) throw new Error(`${place} is not reached: no "${name}"`);
      await page.mouse.click(one.x, one.y);
      await page.waitForTimeout(700);
    }
    return await run(page);
  } finally {
    await context.close();
  }
}

/** Presses `names` one after another from a fresh page, and says what the last one moved. Null when one is not there. */
async function press(page, names) {
  for (const [at, name] of names.entries()) {
    const one = (await page.evaluate(buttonsIn)).find(each => each.name === name);
    if (!one) return null;
    await page.mouse.move(one.x, one.y);
    await page.waitForTimeout(at === names.length - 1 ? 260 : 60);
    if (at === names.length - 1) await page.evaluate(() => window.__watch());
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(at === names.length - 1 ? 650 : 450);
  }
  const did = await page.evaluate(() => window.__done?.()).catch(() => null);
  return did && { ...did, after: await page.evaluate(buttonsIn).catch(() => []) };
}

/** The part of what moved that is seen: how long, and how. Small things are the button's own. */
function gist(did) {
  const big = did.log.filter(({ size }) => size > 3000 || size === 0);
  if (!big.length) return { ms: 0, kinds: '', what: '' };
  const longest = big.reduce((a, b) => (b.ms > a.ms ? b : a));
  const kinds = [...new Set(big.flatMap(each => each.kinds))].sort().join('+');
  return { ms: longest.ms, kinds, what: longest.el, easing: longest.easing };
}

const differs = (a, b) =>
  !a.ms && !b.ms
    ? ''
    : !b.ms
      ? 'MISSING'
      : !a.ms
        ? 'EXTRA'
        : Math.abs(a.ms - b.ms) > SAME
          ? 'TIMING'
          : a.kinds !== b.kinds
            ? 'KIND'
            : '';

const rows = [];
async function compare(place) {
  const both = run => Promise.all([TODAY, NEW].map(app => on(app, place, run)));
  try {
    const lists = await both(page => page.evaluate(buttonsIn));
    const [a, b] = lists.map(list => new Set(list.map(({ name }) => name).filter(name => !LEFT_ALONE.test(name))));
    const paths = [...a].filter(name => b.has(name)).map(name => [name]);
    rows.push({
      place,
      only: { today: [...a].filter(name => !b.has(name)), new: [...b].filter(name => !a.has(name)) },
    });
    const base = new Set([...a, ...b]);
    const each = async names => {
      const did = await both(page => press(page, names)).catch(error => [{ error: String(error).slice(0, 200) }]);
      const [was, now] = did;
      if (!was?.log || !now?.log) {
        rows.push({
          place,
          names,
          error: was?.error || now?.error || `not there ${was ? '' : 'today'} ${now ? '' : 'new'}`,
        });
        return;
      }
      const [m, n] = [gist(was), gist(now)];
      rows.push({
        place,
        names,
        verdict: differs(m, n),
        today: m,
        new: n,
        first: [was.first, now.first],
        gap: [was.gap, now.gap],
        changed: [was.changes, now.changes],
        logs: [was.log, now.log],
      });
      if (names.length > 1) return;
      const there = new Set(now.after.map(({ name }) => name));
      for (const { name } of was.after)
        if (there.has(name) && !base.has(name) && !LEFT_ALONE.test(name)) {
          base.add(name);
          paths.push([...names, name]);
        }
    };
    let at = 0;
    const next = async () => {
      while (at < Math.min(paths.length, MAX)) await each(paths[at++]);
    };
    await Promise.all([next(), next(), next()]);
    await next();
  } catch (error) {
    rows.push({ place, error: String(error).slice(0, 300) });
  }
}

const args = process.argv.slice(2);
const out = args.includes('--out') ? args.splice(args.indexOf('--out'), 2)[1] : null;
const left = args.length ? args : Object.keys(PLACES);
await Promise.all(
  Array.from({ length: WORKERS }, async () => {
    for (let place = left.shift(); place; place = left.shift()) await compare(place);
  }),
);
await browser.close();
if (out) writeFileSync(out, JSON.stringify(rows, null, 1));

const show = ({ ms, kinds }) => (ms ? `${ms} ms ${kinds}` : 'nothing');
for (const place of Object.keys(PLACES)) {
  const of = rows.filter(row => row.place === place);
  const pressed = of.filter(row => row.names && !row.error);
  if (!of.length) continue;
  console.log(`\n## ${place}: ${pressed.length} pressed in both, ${pressed.filter(row => row.verdict).length} differ`);
  for (const row of of.filter(each => each.error))
    console.log(`  could not: ${row.names?.join(' > ') ?? ''} ${row.error}`);
  for (const row of pressed) {
    const slow = row.first[1] > 100 ? `  [starts after ${row.first[1]} ms; today ${row.first[0]}]` : '';
    if (row.verdict || slow)
      console.log(
        `  ${(row.verdict || 'same').padEnd(8)}${row.names.join(' > ')}: today ${show(row.today)}, new ${show(row.new)}${slow}`,
      );
  }
}
