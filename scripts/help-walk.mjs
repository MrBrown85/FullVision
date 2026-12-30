#!/usr/bin/env node
/**
 * Plays Help pages in Demo Mode, takes their pictures and lists everything wrong with them.
 *
 *   node scripts/help-walk.mjs <slug…>            plays each page's `walk` and writes its pictures in help/img
 *   node scripts/help-walk.mjs <slug…> --check    the same, with no pictures
 *   node scripts/help-walk.mjs --all --check       every page, as the nightly check plays them
 *
 * Picture k is taken just before the last action of step k, with its target ringed: the whole window for step 1, then
 * the step's `crop`, the open dialog or the main area. A step's own `done` and the page's are of a
 * finished screen (<slug>-<k>-done.jpg, <slug>-done.jpg), whole unless it has a `crop`. One list of faults is printed for each page, and any fault
 * makes this exit 1 and leaves the page's old pictures as they were. A line with ! is only a warning. The format is in
 * docs/help-authoring.md.
 *
 * HELP_URL names a running site (scripts/help-site.mjs); without it this serves test-results/help-site itself.
 * HELP_RING is the ring's look: a (the default), b (the rest a little darker) or c (with the step's number).
 */
/* global document, IntersectionObserver -- in the page */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { numberedSteps, pictureOf, readArticle } from './build-help.mjs';
import { boldIn, DOES, isIn, pageFaults, slugsIn } from './help-checks.mjs';
import { helpSite } from './help-site.mjs';
import {
  allOnScreen,
  countOf,
  isStep,
  lastAction,
  onScreen,
  openDemo,
  parseStep,
  playStep,
  targetOf,
} from './help-steps.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = join(ROOT, 'test-results', 'help-site');
const IMG = join(ROOT, 'help', 'img');
/** Pictures wait here until the page has passed. */
const NEW = join(ROOT, 'test-results', `help-walk-${process.pid}`);
const SCALE = 2;
const LONG_SIDE = 1400;
/** Room left round the ringed target in a crop, and the smallest crop, in CSS pixels. */
const ROOM = 32;
const SMALLEST = { width: 480, height: 300 };
const DIALOG = 'dialog[open], [role="dialog"], [role="alertdialog"]';

/* ── The ring: Colin chooses its look ──────────────────────── */

const RING = {
  gap: 6,
  line: '3px solid var(--active, #007aff)',
  radius: 10,
  dim: '0 0 0 9999px rgb(0 0 0 / 22%)',
  look: process.env.HELP_RING || 'a',
};

/** Drawn over everything, an open dialog too (a popover is). */
function drawRing([box, ring, number]) {
  const line = document.createElement('div');
  line.id = 'help-ring';
  line.popover = 'manual';
  const edge = ring.gap + 3;
  // Kept inside the window, so a ring round a button at its foot is not cut off.
  const left = Math.max(1, box.x - edge);
  const top = Math.max(1, box.y - edge);
  const right = Math.min(document.documentElement.clientWidth - 1, box.x + box.width + edge);
  const bottom = Math.min(document.documentElement.clientHeight - 1, box.y + box.height + edge);
  Object.assign(line.style, {
    all: 'unset',
    position: 'fixed',
    boxSizing: 'border-box',
    left: `${left}px`,
    top: `${top}px`,
    width: `${right - left}px`,
    height: `${bottom - top}px`,
    border: ring.line,
    borderRadius: `${ring.radius}px`,
    boxShadow: ring.look === 'b' ? ring.dim : 'none',
    pointerEvents: 'none',
  });
  if (ring.look === 'c') {
    const dot = document.createElement('div');
    dot.textContent = String(number);
    Object.assign(dot.style, {
      position: 'absolute',
      left: `${Math.max(-13, edge - box.x)}px`,
      top: `${Math.max(-13, edge - box.y)}px`,
      width: '24px',
      height: '24px',
      borderRadius: '50%',
      background: 'var(--active, #007aff)',
      color: '#fff',
      font: '700 14px/24px Inter, system-ui, sans-serif',
      textAlign: 'center',
    });
    line.append(dot);
  }
  document.body.append(line);
  line.showPopover();
}

/* ── Pictures ──────────────────────────────────────────────── */

/** The part of a box that shows, and whether its whole height does: what holds it may have scrolled it away. */
const shownBox = el =>
  el.evaluate(
    e =>
      new Promise(done => {
        new IntersectionObserver(([{ intersectionRect: r, boundingClientRect: all }], seen) => {
          seen.disconnect();
          const isWhole = r.width > 0 && r.height >= all.height - 2;
          done({ x: r.x, y: r.y, width: r.width, height: r.height, isWhole });
        }).observe(e);
      }),
  );

const around = (a, b) => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const right = Math.max(a.x + a.width, b.x + b.width);
  const bottom = Math.max(a.y + a.height, b.y + b.height);
  return { x, y, width: right - x, height: bottom - y };
};

/** The least a crop may be, moved to lie in the window. */
function inWindow(box, { width: w, height: h }) {
  const width = Math.min(w, Math.max(box.width, SMALLEST.width));
  const height = Math.min(h, Math.max(box.height, SMALLEST.height));
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const x = Math.min(Math.max(0, middle.x - width / 2), w - width);
  const y = Math.min(Math.max(0, middle.y - height / 2), h - height);
  return { x, y, width, height };
}

async function cropOf(page, crop, target) {
  const dialog = page.locator(DIALOG).filter({ visible: true }).last();
  const panel = crop ? onScreen(page, crop) : (await dialog.count()) ? dialog : onScreen(page, 'main');
  if (!(await panel.count())) throw new Error(`nothing on screen matches its crop (${crop || 'main'})`);
  const box = await shownBox(panel);
  const { x, y, width, height } = target ?? box;
  const room = target ? { x: x - ROOM, y: y - ROOM, width: width + 2 * ROOM, height: height + 2 * ROOM } : box;
  // Cut to the window first, so the least size is of what shows.
  const all = around(box, room);
  const size = page.viewportSize();
  const left = Math.max(0, all.x);
  const top = Math.max(0, all.y);
  return inWindow(
    {
      x: left,
      y: top,
      width: Math.min(size.width, all.x + all.width) - left,
      height: Math.min(size.height, all.y + all.height) - top,
    },
    size,
  );
}

async function takePicture(page, file, clip) {
  mkdirSync(NEW, { recursive: true });
  const png = join(NEW, 'screen.png');
  await page.screenshot({ path: png, animations: 'disabled', caret: 'hide', ...(clip && { clip }) });
  const { width, height } = clip ?? page.viewportSize();
  const side = Math.min(LONG_SIDE, Math.round(SCALE * Math.max(width, height)));
  const args = ['-Z', String(side), '-s', 'format', 'jpeg', '-s', 'formatOptions', '72', png, '--out', join(NEW, file)];
  const sips = spawnSync('sips', args);
  rmSync(png);
  if (sips.status !== 0) throw new Error('sips (macOS) could not write the picture: ' + (sips.stderr ?? sips.error));
}

/** Puts a page's new pictures in place of all its old ones: a step may have been cut. */
function keepPictures(slug) {
  const isOwn = file => file.startsWith(slug + '-') && /^(\d+|\d+-done|done)\.jpg$/.test(file.slice(slug.length + 1));
  for (const file of readdirSync(IMG).filter(isOwn)) rmSync(join(IMG, file));
  for (const file of readdirSync(NEW)) renameSync(join(NEW, file), join(IMG, file));
}

/* ── Playing a page ────────────────────────────────────────── */

const firstLine = e => e.message.split('\n')[0];

async function onlyOne(page, sel, named, say, isUpload = false) {
  const count = await countOf(page, sel, isUpload);
  if (count > 1) say(`${count} things on screen match: say which (${named})`);
}

/** Everything on screen in words: its text, and its controls' names. */
async function wordsOn(page) {
  const body = page.locator('body');
  return (await body.innerText()) + '\n' + (await body.ariaSnapshot());
}

/** Plays one step of a page. */
async function play(page, step, say, isPictured = false) {
  try {
    const el = targetOf(page, step);
    if (step.targets) {
      await el.waitFor({ timeout: 6000, state: step.verb === 'upload' ? 'attached' : 'visible' }).catch(() => {
        throw new Error('not on screen');
      });
      // The picture has said so already for the step it shows.
      if (!isPictured && !['upload', 'scroll'].includes(step.verb) && !(await shownBox(el)).isWhole)
        say(`not in the window: scroll to it first (${step.raw})`);
    }
    if (step.targets) await onlyOne(page, step.sel, step.raw, say, step.verb === 'upload');
    await playStep(page, step);
    await page.waitForTimeout(350);
  } catch (e) {
    say(`${firstLine(e)} (${step.raw})`);
  }
}

/** Picture k, with what step k presses ringed. */
async function pictureStep(page, a, k, steps, say, isWriting) {
  const { ring, crop } = a.walk[k - 1];
  const upTo = steps.filter(s => s.targets && s.verb !== 'scroll');
  const last = upTo.at(-1) ?? steps.findLast(s => s.targets);
  const sel = ring || last?.sel;
  if (!sel) return say('nothing to ring: give it a ring');
  try {
    await page.waitForTimeout(500);
    const el = onScreen(page, sel);
    await el.waitFor({ timeout: 6000 }).catch(() => {
      throw new Error('not on screen');
    });
    const box = await shownBox(el);
    if (!box.isWhole) say(`not in the window: scroll to it first (${sel})`);
    if (ring) await onlyOne(page, ring, `ring: ${ring}`, say);
    if (!box.width || !box.height) return;
    const clip = k === 1 ? undefined : await cropOf(page, crop, box);
    if (!isWriting) return;
    await page.evaluate(drawRing, [box, RING, k]);
    await takePicture(page, pictureOf(a.slug, k), clip);
    await page.evaluate(() => document.getElementById('help-ring')?.remove());
  } catch (e) {
    // Playing the step says the same of its own target. An upload's is often hidden, so it needs a ring.
    if (!ring && last.verb !== 'upload' && e.message === 'not on screen' && !isWriting) return;
    say(`no picture, ${firstLine(e)} (${sel})`);
  }
}

/** The screen once a job is done: the proof of it, and its picture. */
async function finish(page, a, k, { see, crop }, say, isWriting) {
  try {
    if (see) await onScreen(page, see).waitFor({ timeout: 8000 });
  } catch {
    say(`done: not on screen at the end (${see})`);
  }
  try {
    await page.waitForTimeout(700);
    const clip = crop ? await cropOf(page, crop) : undefined;
    if (isWriting) await takePicture(page, pictureOf(a.slug, k), clip);
  } catch (e) {
    say(`done: no picture, ${firstLine(e)}`);
  }
}

/**
 * Watches for a finished screen's `see` while its job is played. One that was there at the start, or that came and went on
 * the way, proves nothing. One that was there before the last thing done is only a warning: it may have come of the job.
 */
function watchFor(see) {
  const seen = [];
  let isEarly = false;
  return {
    async look(page, isDoing) {
      const isThere = (await allOnScreen(page, see).count()) > 0;
      seen.push(isThere);
      if (isDoing) isEarly = isThere;
    },
    judge(say, warn) {
      if (seen[0]) say(`done: the proof was there before the job (${see})`);
      else if (seen.some((was, i) => was && seen.slice(i).includes(false)))
        say(`done: the proof was on screen on the way, before the job was done (${see})`);
      else if (isEarly) warn(`done: the proof was there before the last thing done. Is it the job's? (${see})`);
    },
  };
}

/** For each job of a page, from one new Demo Mode to the next, the finished screens still to come. */
function proofsOf(a) {
  const proofs = [];
  let job = 0;
  for (const [i, { fresh, done }] of a.walk.entries()) {
    if (fresh) job++;
    if (done?.see) proofs.push({ job, after: i, watch: watchFor(done.see) });
  }
  if (a.done?.see) proofs.push({ job, after: a.walk.length, watch: watchFor(a.done.see) });
  return proofs;
}

async function playPage(browser, base, a, isWriting) {
  const faults = [];
  const warnings = [];
  const texts = numberedSteps(a.body);
  const proofs = proofsOf(a);
  let job = 0;
  let demo = await openDemo(browser, base, a, SCALE);
  for (const raw of a.setup) await play(demo.page, parseStep(raw), fault => faults.push(`setup: ${fault}`));
  for (const [i, entry] of a.walk.entries()) {
    const k = i + 1;
    const say = fault => faults.push(`step ${k}: ${fault}`);
    if (entry.fresh) {
      job++;
      await demo.context.close();
      demo = await openDemo(browser, base, a, SCALE);
    }
    const { page } = demo;
    // pageFaults has listed the ones that are no step.
    const steps = (entry.do || []).filter(isStep).map(parseStep);
    const at = lastAction(steps);
    let words = '';
    for (const [j, step] of steps.entries()) {
      for (const proof of proofs)
        if (proof.job === job && proof.after >= i) await proof.watch.look(page, DOES.test(step.raw));
      words += await wordsOn(page);
      if (j === at) await pictureStep(page, a, k, steps.slice(0, j + 1), say, isWriting);
      await play(page, step, say, j === at && !entry.ring);
    }
    words += await wordsOn(page);
    for (const bold of new Set(boldIn(texts[i] ?? '')))
      if (!isIn(words, bold)) say(`bold "${bold}" is not on screen in this step`);
    if (entry.done) await finish(page, a, `${k}-done`, entry.done, say, isWriting);
    proofs.find(({ after }) => after === i)?.watch.judge(say, warning => warnings.push(`step ${k}: ${warning}`));
  }
  if (a.done) await finish(demo.page, a, 'done', a.done, fault => faults.push(fault), isWriting);
  const last = proofs.find(({ after }) => after === a.walk.length);
  last?.watch.judge(
    fault => faults.push(fault),
    warning => warnings.push(warning),
  );
  await demo.context.close();
  return { faults, warnings };
}

/* ── Every page asked for ──────────────────────────────────── */

const args = process.argv.slice(2);
const isWriting = !args.includes('--check');
// --all: every page there is, as the nightly check plays them.
const wanted = args.includes('--all')
  ? [...slugsIn()].filter(slug => existsSync(join(ROOT, 'help', 'articles', slug + '.md'))).sort()
  : args.filter(arg => !arg.startsWith('--'));
if (!wanted.length) {
  console.error('Which page? node scripts/help-walk.mjs <slug…> [--check], or --all');
  process.exit(1);
}
if (!process.env.HELP_URL && !existsSync(SITE)) {
  console.error(`No built site in ${SITE}. Build it first:
  FV_SITE=new SUPABASE_URL=https://e2e-test.supabase.co SUPABASE_KEY=k bash scripts/build.sh test-results/help-site
or name a running one with HELP_URL.`);
  process.exit(1);
}
const site = process.env.HELP_URL ? { base: process.env.HELP_URL, stop() {} } : await helpSite(SITE, 0);
const browser = await chromium.launch();
const slugs = slugsIn();
let failed = 0;
for (const slug of wanted) {
  const faults = [];
  const warnings = [];
  let count = 0;
  try {
    const a = readArticle(join(ROOT, 'help', 'articles', slug + '.md'));
    count = a.walk.length;
    if (count > 8) warnings.push(`${count} steps. More than eight may be two jobs.`);
    faults.push(...pageFaults(a, { slugs }));
    if (count) {
      const played = await playPage(browser, site.base, a, isWriting);
      faults.push(...played.faults);
      warnings.push(...played.warnings);
      if (isWriting && !faults.length) keepPictures(slug);
    }
  } catch (e) {
    faults.push(firstLine(e));
  }
  rmSync(NEW, { recursive: true, force: true });
  if (faults.length) failed++;
  const pictures = isWriting && count ? ', pictures in help/img' : '';
  console.log(faults.length ? `✗ ${slug}: ${faults.length} to fix` : `✓ ${slug}: ${count} steps${pictures}`);
  for (const fault of faults) console.log('  - ' + fault);
  for (const warning of warnings) console.log('  ! ' + warning);
}
await browser.close();
site.stop();
process.exit(failed ? 1 : 0);
