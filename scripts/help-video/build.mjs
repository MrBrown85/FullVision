#!/usr/bin/env node
/**
 * Builds the help site's tutorial videos (help/video/<name>.mp4, and a .jpg
 * poster) from Demo Mode, the way scripts/help-shots.mjs takes the pictures.
 *
 * Each article lists its video under `scenes:` in its front matter: a line
 * the narrator says and the steps shown while it is said.
 *
 *   scenes:
 *     - say: 'Pick the grade, then tick each course the class covers.'
 *       steps:
 *         - click role=radio[name="Grade 8"]
 *         - point .cw-rail @covers
 *
 * Steps use help-shots' verbs (click, fill <sel> | <text>, select <sel> |
 * <option>, upload <sel> | <repo file>, hover, press <key>, wait <ms>) plus
 * `point <selector>`, which zooms to the element and lights it without
 * touching it, and `scroll <selector>`, which glides it to the middle of the
 * window. A step happens as the narrator finishes the word after `@`;
 * with no `@` it waits for the label in the selector's name="…", and failing
 * that the steps are spread evenly.
 *
 * Three stages, all on this Mac:
 *   1. Narration: Kokoro (an open text-to-speech model run locally; nothing
 *      leaves the computer) reads each `say` line. Its length sets the clock.
 *   2. Recording: Playwright plays the steps in Demo Mode in real time to
 *      that clock, at 1440 by 900 and 2x: the mouse glides to each target
 *      (so hover states show), clicks as its word is said, and types letter
 *      by letter. Chrome's screencast saves every frame the page paints.
 *   3. Assembly: Remotion (src/) plays the frames with a zooming camera, a
 *      drawn cursor, click sounds, the narration and captions, the backing
 *      track (music.mjs, quieter under the voice), a title card and a Next
 *      card, and writes the MP4.
 *
 * One-time setup, in this folder:  npm install
 * Run from the repo root, by hand after a UI change, not in CI:
 *   node scripts/help-video/build.mjs                 every article with scenes
 *   node scripts/help-video/build.mjs create-a-class  one article
 *   --render-only   reuse the last narration and recording; redraw the video
 *   --check         run the steps in Demo Mode and save a still after each,
 *                   with no narration or video: a quick test of new scenes
 *
 * It records the new app: HELP_VIDEO_URL, else the site already running on
 * 8600, else its own copy of dist-help (scripts/help-site.mjs).
 * One video is made at a time on this Mac; a second waits (takeTurn).
 */

import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  rmSync,
  writeFileSync,
  readFileSync,
  copyFileSync,
  existsSync,
  renameSync,
  statSync,
} from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readArticles } from '../build-help.mjs';
import { helpSite } from '../help-site.mjs';
import { musicTrack } from './music.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const WORK = join(ROOT, 'test-results', 'help-video');
const OUT = join(ROOT, 'help', 'video');
const VOICE = process.env.HELP_VIDEO_VOICE || 'af_heart';
// The window the steps play in. trailer.mjs records the student page in a
// phone-sized one.
let SCREEN = { width: 1440, height: 900 };
export const setScreen = s => (SCREEN = s);

/* ── Steps ─────────────────────────────────────────────────── */

export function parseStep(raw) {
  const m = String(raw).match(/^(\w+)\s*(.*?)(?:\s+@(\S+))?$/);
  if (!m) throw new Error('Step not understood: ' + raw);
  const [, verb, rest, cue] = m;
  if (!['click', 'fill', 'select', 'upload', 'hover', 'press', 'wait', 'point', 'scroll', 'drag'].includes(verb))
    throw new Error('Unknown step verb: ' + raw);
  const i = rest.indexOf(' | ');
  const sel = i < 0 ? rest : rest.slice(0, i);
  const arg = i < 0 ? '' : rest.slice(i + 3);
  // The words a step waits for: its cue, else the name in the selector.
  const named = sel.match(/name=(?:"([^"]+)"|\/\^?([^/$]+)\$?\/)/);
  const label = cue || (named && (named[1] || named[2])) || '';
  return { raw, verb, sel, arg, label, targets: !['press', 'wait', 'scroll'].includes(verb) };
}

const locate = (page, s) => page.locator(s.sel).filter({ visible: true }).first();

// An upload's own input is often hidden behind its button: the button, its label or what holds it stands in.
async function standIn(page, s) {
  const input = page.locator(s.sel).first();
  await input.waitFor({ timeout: 10000, state: 'attached' }).catch(() => {
    throw new Error(`step "${s.raw}": nothing on the page matches`);
  });
  if (await input.isVisible()) return input;
  const shown = await input.evaluateHandle(e => {
    const isShown = n => !!n && n.getClientRects().length > 0 && globalThis.getComputedStyle(n).visibility !== 'hidden';
    const near = [e.labels?.[0], e.previousElementSibling, e.nextElementSibling].find(isShown);
    if (near) return near;
    let up = e.parentElement;
    while (up && !isShown(up)) up = up.parentElement;
    return up;
  });
  return shown.asElement() ?? input;
}

async function findBox(page, s) {
  const el = s.verb === 'upload' ? await standIn(page, s) : locate(page, s);
  if (s.verb !== 'upload')
    await el.waitFor({ timeout: 10000 }).catch(() => {
      throw new Error(`step "${s.raw}": nothing on screen matches`);
    });
  const box = await el.boundingBox();
  if (!box || box.y < 0 || box.y + box.height > SCREEN.height + 1 || box.x >= SCREEN.width || box.x + box.width <= 0)
    throw new Error(`step "${s.raw}": the element is off screen`);
  // The mouse presses the middle, so nothing may lie over it (a footer that stays put as the page scrolls).
  if (['click', 'fill'].includes(s.verb)) {
    const isCovered = await el.evaluate(e => {
      const b = e.getBoundingClientRect();
      const top = globalThis.document.elementFromPoint(
        (Math.max(0, b.left) + Math.min(globalThis.innerWidth, b.right)) / 2,
        b.top + b.height / 2,
      );
      return !!top && !e.contains(top) && top.closest('label')?.control !== e;
    });
    if (isCovered) throw new Error(`step "${s.raw}": something covers the element; scroll to it first`);
  }
  // A row of a table that scrolls sideways runs past the window: keep the
  // part that shows.
  const x = Math.max(0, box.x);
  return { x, y: box.y, width: Math.min(SCREEN.width, box.x + box.width) - x, height: box.height };
}

// The cursor moves for every step but a `point` at something large, which is
// lit instead. Remotion draws the same rule (src/Tutorial.jsx).
const movesCursor = s => s.box && (s.verb !== 'point' || s.box.width * s.box.height < 60000);

// Every scene step that does something must be in the page's walk, in the same order: what is wrong, one line each.
// Null when the article has no walk yet.
export function scenesOffWalk(article) {
  if (!article.walk?.length) return null;
  const doing = raws =>
    raws.map(parseStep).filter(s => ['click', 'fill', 'select', 'upload', 'press', 'drag'].includes(s.verb));
  const same = (a, b) => a.verb === b.verb && a.sel === b.sel && a.arg === b.arg;
  const walk = doing(article.walk.flatMap(w => w.do || []));
  const wrong = [];
  let from = 0;
  article.scenes.forEach((scene, i) => {
    for (const s of doing(scene.steps || [])) {
      const at = walk.findIndex((w, k) => k >= from && same(w, s));
      if (at >= 0) from = at + 1;
      else
        wrong.push(
          `scene ${i + 1}: "${s.raw}" is ${walk.some(w => same(w, s)) ? 'out of order with' : 'not in'} the walk`,
        );
    }
  });
  return wrong;
}

/* ── 1. Narration ──────────────────────────────────────────── */

export function narrate(article, dir) {
  article.scenes.forEach((scene, i) => {
    if (!scene.say) throw new Error(`${article.slug}: scene ${i + 1} needs "say"`);
  });
  // `speak` is how a line is said when that differs from how it is written.
  const lines = article.scenes.map(s => s.speak || s.say);
  writeFileSync(join(dir, 'lines.json'), JSON.stringify({ voice: VOICE, lines }));
  // Its own process: see narrate.mjs for why the exit code is not checked.
  spawnSync(process.execPath, [join(HERE, 'narrate.mjs'), dir], { cwd: HERE, stdio: ['ignore', 'ignore', 'inherit'] });
  const done = join(dir, 'narration.json');
  if (!existsSync(done)) throw new Error('narration failed');
  return JSON.parse(readFileSync(done, 'utf-8'));
}

/* ── Timing ────────────────────────────────────────────────── */

export const INTRO = 2.4; // the title card
const LEAD = 0.35; // silence before each line
const TAIL = 0.6; // after each line
export const OUTRO = 3.0; // the Next card
const MIN_GAP = 1.1; // between two steps
const SETTLE = 0.35; // after a step, before the cursor sets off again

// Where a step's words end in the line, as a share of the line (0 to 1).
export function cueShare(say, label) {
  if (!label) return null;
  const esc = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`\\b${esc}\\b`, 'i').exec(say);
  return m ? (m.index + m[0].length) / say.length : null;
}

// When each line is said, each caption shows and each step should happen.
export function schedule(article, voice) {
  const steps = [];
  const audio = [];
  const captions = [];
  let t = INTRO;
  for (const [i, scene] of article.scenes.entries()) {
    const start = t + LEAD;
    const len = voice[i].seconds;
    audio.push({ src: voice[i].file, from: start, seconds: len });

    // Each sentence on screen for its share of the line.
    // A sentence ends at . ! or ? before a space, so 2.6 stays whole.
    const sentences = scene.say.split(/(?<=[.!?])\s+/);
    let c = start;
    for (const sentence of sentences) {
      const d = (len * sentence.length) / scene.say.length;
      captions.push({ from: c, to: c + d, text: sentence.trim() });
      c += d;
    }

    // Steps land as their words are said; the rest spread between them.
    const parsed = (scene.steps || []).map(parseStep);
    const n = parsed.length;
    const at = parsed.map(s => cueShare(scene.say, s.label));
    for (let k = 0; k < n; k++) {
      if (at[k] != null) continue;
      const prev = k > 0 ? at[k - 1] : 0;
      let next = 1;
      let j = k + 1;
      while (j < n && at[j] == null) j++;
      if (j < n) next = at[j];
      at[k] = prev + (next - prev) / (j - k + 1);
    }
    let last = steps.length ? steps[steps.length - 1].t : 0;
    parsed.forEach((s, k) => {
      const when = Math.max(start + len * at[k] + 0.15, last + MIN_GAP, start + 0.6);
      steps.push({ ...s, scene: i, t: when });
      last = when;
    });
    t = Math.max(start + len + TAIL, last + 1.4);
  }
  for (const c of captions) c.to = Math.min(c.to + 0.25, t);
  return { steps, audio, captions, end: t };
}

/* ── 2. Recording ──────────────────────────────────────────── */

export async function startServer() {
  const running = process.env.HELP_VIDEO_URL || 'http://localhost:8600';
  const isUp = await fetch(running + '/login.html').then(
    r => r.ok,
    () => false,
  );
  if (process.env.HELP_VIDEO_URL || isUp) return { base: running, stop() {} };
  const folder = join(ROOT, 'dist-help');
  if (!existsSync(join(folder, 'login.html'))) throw new Error('no built site: see scripts/help-site.mjs');
  return helpSite(folder, 0);
}

// A real 2x window, not Playwright's emulated one: Chrome's screencast only
// sends frames at the window's own scale. Headless Chrome reports a small
// screen, which the app takes for a phone (shared/device.js), so the screen
// is set to the window's size.
export async function launch() {
  const { chromium } = await import('@playwright/test');
  return chromium.launch({
    args: ['--force-device-scale-factor=2', `--window-size=${SCREEN.width},${SCREEN.height}`],
  });
}

async function openDemo(browser, base, article) {
  const context = await browser.newContext({ viewport: null });
  await context.addInitScript(
    ([w, h]) => {
      Object.defineProperty(globalThis.screen, 'width', { get: () => w });
      Object.defineProperty(globalThis.screen, 'height', { get: () => h });
    },
    [SCREEN.width, SCREEN.height],
  );
  const page = await context.newPage();
  page.on('dialog', d => d.accept());
  if (article.open) {
    // A page with its own Demo Mode (the student page), opened directly.
    await page.goto(base + article.open);
    await page.waitForTimeout(1500);
  } else {
    await page.goto(base + '/login.html?demo=1');
    const roster = page.getByRole('complementary', { name: 'Student roster' });
    await roster.getByRole('listitem').first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(1200);
    if (article.demo && !page.url().endsWith(article.demo)) {
      await page.goto(base + article.demo);
      await page.waitForTimeout(1200);
    }
  }
  // Steps played at once before the clock starts (trailer.mjs's `setup`).
  for (const raw of article.setup || []) {
    await playNow(page, parseStep(raw));
    await page.waitForTimeout(500);
  }
  return { context, page };
}

// One step at once, with no mouse glide or clock.
async function playNow(page, s) {
  try {
    if (s.verb === 'click') await locate(page, s).click();
    if (s.verb === 'fill') await locate(page, s).fill(s.arg);
    if (s.verb === 'select') await locate(page, s).selectOption({ label: s.arg });
    if (s.verb === 'upload') await page.locator(s.sel).first().setInputFiles(join(ROOT, s.arg));
    if (s.verb === 'hover') await locate(page, s).hover();
    if (s.verb === 'press') await page.keyboard.press(s.sel);
    if (s.verb === 'wait') await page.waitForTimeout(Number(s.sel));
    if (s.verb === 'scroll')
      await locate(page, s).evaluate(e => e.scrollIntoView({ block: 'center', inline: 'center' }));
    if (s.verb === 'drag') {
      // drag <selector> | dx,dy: from the element's middle, by that many pixels.
      const box = await locate(page, s).boundingBox();
      const [dx, dy] = s.arg.split(',').map(Number);
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 12 });
      await page.mouse.up();
    }
  } catch (e) {
    throw new Error(`step "${s.raw}": ${e.message.split('\n')[0]}`);
  }
}

// --check: every step at once, a still after each.
export async function checkSteps(article, dir, base, browser) {
  const { context, page } = await openDemo(browser, base, article);
  const still = n => page.screenshot({ path: join(dir, `frame-${n}.png`), animations: 'disabled', caret: 'hide' });
  try {
    await still(0);
    let n = 0;
    for (const [i, scene] of article.scenes.entries()) {
      for (const raw of scene.steps || []) {
        const s = parseStep(raw);
        if (s.targets) await findBox(page, s);
        await playNow(page, s);
        let frame = '(none)';
        if (s.verb !== 'point') {
          await page.waitForTimeout(800);
          await still(++n);
          frame = `frame-${n}`;
        }
        console.log(`  scene ${i + 1}: ${s.verb} ${s.label} → ${frame}`);
      }
    }
  } finally {
    await context.close();
  }
}

const ease = p => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

// Plays the steps to the narration's clock and keeps every painted frame.
export async function recordLive(article, dir, base, browser, plan) {
  const { context, page } = await openDemo(browser, base, article);
  const cast = join(dir, 'cast');
  mkdirSync(cast, { recursive: true });
  const frames = [];
  const cursor = [];
  const steps = [];
  let T0 = 0;
  const now = () => Date.now() / 1000 - T0;
  const until = async t => {
    const wait = (t - now()) * 1000;
    if (wait > 0) await new Promise(ok => setTimeout(ok, wait));
  };
  let pos = { x: SCREEN.width * 0.66, y: SCREEN.height * 0.7 };
  const moveTo = async (x, y) => {
    await page.mouse.move(x, y);
    cursor.push({ t: now(), x, y });
  };

  const cdp = await context.newCDPSession(page);
  cdp.on('Page.screencastFrame', f => {
    const file = `cast/f-${String(frames.length).padStart(5, '0')}.jpg`;
    writeFileSync(join(dir, file), Buffer.from(f.data, 'base64'));
    frames.push({ t: Math.max(0, f.metadata.timestamp - T0), file });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  try {
    await page.mouse.move(pos.x, pos.y);
    await page.waitForTimeout(400);
    T0 = Date.now() / 1000;
    cursor.push({ t: 0, ...pos });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1 });

    let lastAction = 0;
    for (const planned of plan.steps) {
      const s = { ...planned };
      // Set off once the last step has settled, about 0.85 s before the word.
      await until(Math.max(lastAction + SETTLE, s.t - 0.95));
      s.box = s.targets ? await findBox(page, s) : null;
      if (movesCursor(s)) {
        const to = { x: s.box.x + s.box.width / 2, y: s.box.y + s.box.height / 2 };
        const start = now();
        const end = Math.max(s.t - 0.1, start + 0.25);
        const from = pos;
        for (let t = start; t < end; t += 1 / 60) {
          await until(t);
          const p = ease((t - start) / (end - start));
          await moveTo(from.x + (to.x - from.x) * p, from.y + (to.y - from.y) * p - Math.sin(p * Math.PI) * 18);
        }
        await moveTo(to.x, to.y);
        pos = to;
      }
      await until(s.t);
      s.t = now();
      try {
        if (s.verb === 'click') {
          await page.mouse.down();
          await page.mouse.up();
        } else if (s.verb === 'fill') {
          await page.mouse.down();
          await page.mouse.up();
          await page.keyboard.press('ControlOrMeta+A');
          await page.keyboard.press('Backspace');
          await page.keyboard.type(s.arg, { delay: 55 });
        } else if (s.verb === 'select') await locate(page, s).selectOption({ label: s.arg });
        else if (s.verb === 'upload') await page.locator(s.sel).first().setInputFiles(join(ROOT, s.arg));
        else if (s.verb === 'press') await page.keyboard.press(s.sel);
        else if (s.verb === 'scroll') {
          await locate(page, s).evaluate(e =>
            e.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' }),
          );
          await page.waitForTimeout(600); // the glide, before the next step measures
        }
      } catch (e) {
        throw new Error(`step "${s.raw}": ${e.message.split('\n')[0]}`);
      }
      lastAction = now();
      steps.push({ verb: s.verb, label: s.label, scene: s.scene, box: s.box, t: s.t });
    }
    const seconds = Math.max(plan.end, lastAction + 1.4) + OUTRO;
    await until(seconds);
    await cdp.send('Page.stopScreencast');
    return { frames, cursor, steps, seconds };
  } catch (e) {
    // What the screen showed when a step failed, to see why.
    await page.screenshot({ path: join(dir, 'failed.png') }).catch(() => {});
    throw new Error(e.message + ` (screen: ${join(dir, 'failed.png')})`);
  } finally {
    await context.close();
  }
}

/* ── 3. Assembly ───────────────────────────────────────────── */

// A soft tick for each click: a short sine with a fast decay, made here so
// there is no sound file to license.
export function clickSound(file) {
  const rate = 44100;
  const n = Math.round(rate * 0.05);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const v =
      0.5 * Math.sin(2 * Math.PI * 1900 * t) * Math.exp(-t / 0.006) +
      0.25 * Math.sin(2 * Math.PI * 950 * t) * Math.exp(-t / 0.012);
    buf.writeInt16LE(Math.round(v * 32767 * 0.8), 44 + i * 2);
  }
  writeFileSync(file, buf);
}

/** The stage is drawn at 1920 by 1080; a video is rendered at two thirds of that, 1280 by 720. */
export const SMALLER = ['--scale=' + (process.env.HELP_VIDEO_SCALE || '0.66666667')];

export function remotion(dir, command, out, flags = [], comp = 'Tutorial') {
  const common = [
    command,
    'src/index.jsx',
    comp,
    out,
    ...flags,
    `--props=${join(dir, 'timeline.json')}`,
    `--public-dir=${dir}`,
    '--log=error',
  ];
  const r = spawnSync(join(HERE, 'node_modules', '.bin', 'remotion'), common, { cwd: HERE, stdio: 'inherit' });
  if (r.status !== 0) throw new Error('remotion failed');
}

// The video, and its poster: the title card, as JPEG like help-shots' pictures.
function render(dir, a) {
  const mp4 = join(dir, 'video.mp4');
  const png = join(dir, 'poster.png');
  // 1280 wide, about 4 MB a minute, for a school's internet: the app's small text still reads, and the file is half
  // what 1920 wide made. The .mp4 is not committed here (publish.mjs sends it to the videos' own repository).
  const crf = process.env.HELP_VIDEO_CRF || '26';
  remotion(dir, 'render', mp4, [
    ...SMALLER,
    '--codec=h264',
    '--crf=' + crf,
    '--x264-preset=slow',
    '--audio-bitrate=128k',
  ]);
  remotion(dir, 'still', png, ['--frame=45']);
  copyFileSync(mp4, join(OUT, a.video));
  const jpg = join(OUT, a.video.replace(/\.mp4$/, '.jpg'));
  const sips = spawnSync('sips', [
    '-Z',
    '1280',
    '-s',
    'format',
    'jpeg',
    '-s',
    'formatOptions',
    '78',
    png,
    '--out',
    jpg,
  ]);
  if (sips.status !== 0) throw new Error(String(sips.stderr));
}

// One video at a time on this Mac, across every checkout: a busy Mac spoils the timing. The folder is the lock and
// holds its owner's process number; a lock whose process is gone is cleared.
const TURN = '/tmp/fullvision-help-video.lock';
async function takeTurn() {
  let hasSaid = false;
  for (;;) {
    try {
      mkdirSync(TURN);
      writeFileSync(join(TURN, 'pid'), String(process.pid));
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    const pid = turnHolder();
    if (pid && !isAlive(pid)) {
      // Moved aside first, so of two waiting makers only one clears it.
      const aside = `${TURN}.${process.pid}`;
      try {
        renameSync(TURN, aside);
        rmSync(aside, { recursive: true });
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
      continue;
    }
    if (!hasSaid) console.log(`waiting: process ${pid || '?'} is making a video`);
    hasSaid = true;
    await new Promise(ok => setTimeout(ok, 2000));
  }
  process.on('exit', giveTurn);
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(1));
}
function turnHolder() {
  try {
    return Number(readFileSync(join(TURN, 'pid'), 'utf-8'));
  } catch {
    // Taken this instant, its number not written yet; or a maker that died before writing it.
    const age = existsSync(TURN) ? Date.now() - statSync(TURN).mtimeMs : 0;
    return age > 10000 ? -1 : 0;
  }
}
function isAlive(pid) {
  if (pid < 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}
function giveTurn() {
  if (turnHolder() === process.pid) rmSync(TURN, { recursive: true, force: true });
}

export const length = s => {
  const whole = Math.round(s);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

const namesPressed = a =>
  a.scenes
    .flatMap(scene => scene.steps || [])
    .map(raw => raw.match(/name="([^"]+)"/)?.[1])
    .filter(Boolean);

async function main() {
  const args = process.argv.slice(2);
  const renderOnly = args.includes('--render-only');
  const check = args.includes('--check');
  const only = args.filter(a => !a.startsWith('--'));
  const all = readArticles();
  const articles = all.filter(a => a.scenes.length && (!only.length || only.includes(a.slug)));
  if (!articles.length) {
    console.log('No videos to build.');
    return 0;
  }
  if (!check && !existsSync(join(HERE, 'node_modules', 'remotion'))) {
    console.error('Run "npm install" in scripts/help-video first.');
    return 1;
  }
  mkdirSync(OUT, { recursive: true });
  let server = null;
  let browser = null;
  let failed = 0;
  if (!check) await takeTurn();
  try {
    for (const a of articles) {
      if (!a.video || !/\.mp4$/.test(a.video)) throw new Error(`${a.slug}: scenes need "video: <name>.mp4"`);
      const dir = join(WORK, a.slug);
      const [width, height] = String(a.window || '1440x900')
        .split('x')
        .map(Number);
      try {
        const wrong = scenesOffWalk(a);
        if (!wrong) console.log(`${a.slug}: no walk yet, so its scenes are not checked against one`);
        else if (wrong.length) throw new Error(wrong.join('; '));
        // The browser opens at the window's size, so a page with another size needs its own.
        if (browser && (width !== SCREEN.width || height !== SCREEN.height)) {
          await browser.close();
          browser = null;
        }
        setScreen({ width, height });
        if (check) {
          // Its own folder, so a check never spoils the last recording.
          const checkDir = join(WORK, a.slug + '-check');
          if (existsSync(checkDir)) rmSync(checkDir, { recursive: true });
          mkdirSync(checkDir, { recursive: true });
          if (!server) server = await startServer();
          if (!browser) browser = await launch();
          await checkSteps(a, checkDir, server.base, browser);
          console.log(`✓ ${a.slug}: every step ran; stills in test-results/help-video/${a.slug}-check/`);
          continue;
        }
        if (!renderOnly) {
          if (existsSync(dir)) rmSync(dir, { recursive: true });
          mkdirSync(dir, { recursive: true });
          console.log(`${a.slug}: narration`);
          const voice = narrate(a, dir);
          const plan = schedule(a, voice);
          console.log(`${a.slug}: recording Demo Mode in real time (${length(plan.end + OUTRO)})`);
          if (!server) server = await startServer();
          if (!browser) browser = await launch();
          const rec = await recordLive(a, dir, server.base, browser, plan);
          clickSound(join(dir, 'click.wav'));
          const next = all.find(x => x.slug === a.next[0]);
          const timeline = {
            title: a.title,
            next: next ? next.title : '',
            // Bold in the captions: the page's labels, and what the steps press by name ("Grade 8", not just "Grade").
            labels: [...a.labels, ...namesPressed(a)],
            screen: SCREEN,
            seconds: rec.seconds,
            audio: plan.audio,
            captions: plan.captions,
            steps: rec.steps,
            frames: rec.frames,
            cursor: rec.cursor,
          };
          writeFileSync(join(dir, 'timeline.json'), JSON.stringify(timeline));
        }
        const timeline = JSON.parse(readFileSync(join(dir, 'timeline.json'), 'utf-8'));
        // The backing track, made to the video's length, with when the narrator speaks so it can sit lower then.
        musicTrack(join(dir, 'music.wav'), timeline.seconds);
        timeline.music = { src: 'music.wav', speech: timeline.audio.map(x => [x.from, x.from + x.seconds]) };
        writeFileSync(join(dir, 'timeline.json'), JSON.stringify(timeline));
        console.log(`${a.slug}: rendering ${length(timeline.seconds)}, ${timeline.frames.length} frames recorded`);
        render(dir, a);
        console.log(`✓ ${a.slug} → help/video/${a.video} (${length(timeline.seconds)})`);
        if (a.length !== length(timeline.seconds))
          console.log(`  set "length: ${length(timeline.seconds)}" in help/articles/${a.slug}.md`);
      } catch (e) {
        failed++;
        console.error('✗', a.slug, e.message.split('\n')[0]);
      }
    }
  } finally {
    if (browser) await browser.close();
    if (server) server.stop();
  }
  return failed ? 1 : 0;
}

// trailer.mjs imports the stages above; the help videos run only from the command line.
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) process.exit(await main());
