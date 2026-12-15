/**
 * The transcript in the grader (audio submissions, A10b; boards 38, 39, 40 and artboard 15). Demo Mode,
 * Science 8, Priya's two-part sample recording on sci8a5, behind the build flag `recordings`.
 *
 * CI cannot hold the 77 MB model, so the worker file is answered by a stand-in that replies like
 * shared/transcribe-worker.js (as e2e/transcribe.spec.js does). What is real: the page's policy, the
 * panel, the sound read through RecordingData.openPart as a Blob and decoded in the page, the cut to kept
 * ranges, the timeline, progress, Stop, the save, and every request staying on this site.
 */
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

const PIECE = 'sci8a5';
const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);
const pin = JSON.parse(readFileSync(resolve(__dirname, '../scripts/transcribe-model.json'), 'utf-8'));

// The page's own worker (sw.js) would answer for the stand-in; the page's policy and files are the real ones.
test.use({
  serviceWorkers: 'block',
  viewport: { width: 1440, height: 900 },
  launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
});

/* Replies like the real worker. Spanish is the slow one (a run the test can stop); each segment gives three lines. */
const STAND_IN = `
self.onmessage = async e => {
  const m = e.data;
  if (m.type === 'prepare') {
    const total = m.files.reduce((s, f) => s + f.bytes, 0) + m.wasm.bytes;
    self.postMessage({ type: 'model', loaded: 0, total });
    await new Promise(r => setTimeout(r, 150));
    self.postMessage({ type: 'model', loaded: Math.round(total / 2), total });
    await new Promise(r => setTimeout(r, 150));
    self.postMessage({ type: 'model', loaded: total, total });
    self.postMessage({ type: 'ready' });
  } else if (m.type === 'segment') {
    await new Promise(r => setTimeout(r, m.lang === 'es' ? 6000 : 30));
    self.postMessage({ type: 'chunks', id: m.id, chunks: [
      { s: 0, e: 3, text: ' Plates move slowly over the mantle. ' },
      { s: 3.5, e: 7, text: ' They meet at three kinds of boundary. ' },
      { s: 7.5, e: 10, text: ' [BLANK_AUDIO] ' },
      { s: 8, e: 10.5, text: ' That is why we get earthquakes. ' },
    ] });
  }
};`;

async function openDemo(page, { flag = true, students = false, engine = true } = {}) {
  const outside = [];
  page.on('request', r => {
    const u = new URL(r.url());
    if (!['blob:', 'data:'].includes(u.protocol) && u.hostname !== 'localhost') outside.push(r.url());
  });
  await page.route('**/shared/transcribe-worker.js', r =>
    r.fulfill({ status: 200, contentType: 'text/javascript', body: STAND_IN }),
  );
  await page.route('**/models/transcribe/**/manifest.json', r =>
    engine
      ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pin) })
      : r.fulfill({ status: 404, body: '' }),
  );
  await page.addInitScript(on => {
    try {
      localStorage.setItem('fv-build-recordings', on ? '1' : '0');
    } catch (e) {
      /* storage blocked */
    }
  }, flag);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(
    () =>
      typeof RecordingData !== 'undefined' &&
      !!getActiveCourse() &&
      RecordingData.of(getActiveCourse(), 'sci8a5', 'st9'),
  );
  if (students) await seedStudents(page);
  return { outside };
}

/** The students sent a transcript with the recording: three lines to a part, and 40 lines early on for scrolling. */
async function seedStudents(page, many = false) {
  await page.evaluate(
    ({ many }) => {
      const cid = getActiveCourse();
      const key = 'gb-student-recordings-' + cid;
      const store = JSON.parse(localStorage.getItem(key));
      const it = store.items.find(i => i.sid === 'st9');
      const [p1, p2] = it.rec.parts.map(p => p.id);
      const lines = [];
      if (many)
        for (let i = 0; i < 40; i++)
          lines.push({ at: i * 250, part: p1, text: 'Line number ' + (i + 1) + ' of the early part.' });
      else
        lines.push(
          { at: 0, part: p1, text: 'Plates are big slabs of rock.' },
          { at: 3500, part: p1, text: 'They float on the mantle.' },
          { at: 7200, part: p1, text: 'They move a few centimetres a year.' },
        );
      lines.push(
        { at: 11753, part: p2, text: 'Boundaries are where plates meet.' },
        { at: 15000, part: p2, text: 'Some slide past each other.' },
        { at: 19000, part: p2, text: 'Others pull apart.' },
      );
      it.rec.transcript = { by: 'students', lang: 'en', lines };
      localStorage.setItem(key, JSON.stringify(store));
    },
    { many },
  );
}

async function openGrader(page, sid = 'st9') {
  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + PIECE + '"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

const panel = dialog => dialog.locator('.gra-tr');
const toggle = dialog => dialog.locator('[data-tr="toggle"]');
async function openPanel(dialog) {
  if ((await toggle(dialog).getAttribute('aria-expanded')) !== 'true') await toggle(dialog).click();
  await expect(toggle(dialog)).toHaveAttribute('aria-expanded', 'true');
}

/* A click on a line, read in the same step: the line lights, the clock moves to it and the panel's own box
   follows. (The e2e server has no Range support, so the Demo sound may fall back to 0:00 a moment after a seek.) */
const clickLine = (dialog, i) =>
  dialog.evaluate((d, i) => {
    d.querySelector('.gra-tr-line[data-i="' + i + '"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const lit = d.querySelector('.gra-tr-line.is-lit');
    return {
      lit: lit && lit.dataset.i,
      now: d.querySelector('[data-gra-now]').textContent,
      top: d.querySelector('[data-tr-lines]').scrollTop,
    };
  }, i);
const asMs = t => t.split(':').reduce((n, x) => n * 60 + Number(x), 0) * 1000;
const clock = async dialog => asMs((await dialog.locator('[data-gra-now]').textContent()) || '0:00');
const saved = page =>
  page.evaluate(
    p => {
      const k = JSON.parse(localStorage.getItem('gb-student-recordings-' + getActiveCourse()));
      return k.items.find(i => i.sid === 'st9').transcript;
    },
    { p: PIECE },
  );

test('with the flag off the grader is as it was', async ({ page }) => {
  await openDemo(page, { flag: false });
  const dialog = await openGrader(page);
  await expect(dialog.locator('.gra')).toHaveCount(0);
  await expect(dialog.locator('.gra-tr')).toHaveCount(0);
  await expect(dialog.locator('[data-tr]')).toHaveCount(0);
});

test('closed at first, and open or closed is kept for this teacher (38)', async ({ page }) => {
  await openDemo(page);
  const dialog = await openGrader(page);
  await expect(panel(dialog)).toBeVisible();
  await expect(toggle(dialog)).toContainText('Transcript');
  await expect(toggle(dialog).locator('svg')).toHaveCount(2);
  await expect(toggle(dialog)).toHaveAttribute('aria-expanded', 'false');
  await expect(panel(dialog)).toContainText('None Sent');
  await expect(dialog.locator('.gra-tr-body')).toHaveCount(0);
  await openPanel(dialog);
  await expect(dialog.locator('[data-tr="make"]')).toContainText('Make a Transcript Here');
  await page.reload();
  const again = await openGrader(page);
  await expect(toggle(again)).toHaveAttribute('aria-expanded', 'true');
  await toggle(again).click();
  await page.reload();
  await expect(toggle(await openGrader(page))).toHaveAttribute('aria-expanded', 'false');
});

test('none sent: make one, stop it, make it again, and it is saved and labelled (38, 40)', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { outside } = await openDemo(page);
  const dialog = await openGrader(page);
  await openPanel(dialog);
  const total = pin.files.reduce((s, f) => s + f.bytes, 0) + pin.runtime.bytes;
  // Spanish is the slow one in the stand-in: there is time to see the run and stop it.
  await dialog.locator('[data-tr-lang]').selectOption('es');
  await dialog.locator('[data-tr="make"]').click();
  await expect(dialog.locator('.gra-tr-step-name').first()).toHaveText('Getting Ready');
  await expect(panel(dialog)).toContainText('Saved With This Submission · You Only');
  await expect(dialog.locator('.gra-tr-step-name').nth(1)).toHaveText('Writing Out What Plates Are');
  await expect(dialog.locator('.gra-tr-step-count')).toHaveText('Part 1 of 2');
  // The size shown is the engine's own total, not a number typed into the screen.
  await expect(dialog.locator('[data-tr-mb]')).toHaveText(
    Math.round(total / 1e6) + ' MB · First Time on This Computer',
  );
  await shot(page, '38');
  // The recording keeps playing and grading keeps working while it runs.
  await dialog.locator('[data-gra="play"]').click();
  await expect.poll(() => clock(dialog), { timeout: 8000 }).toBeGreaterThanOrEqual(1000);
  await dialog.locator('.grdt-crit').first().locator('button').first().click();
  await dialog.locator('[data-tr="stop"]').click();
  await expect(dialog.locator('[data-tr="stop"]')).toHaveCount(0);
  await expect(dialog.locator('[data-tr="make"]')).toBeVisible();
  await expect(panel(dialog)).toContainText('None Sent');
  await expect(dialog.locator('.gra-tr-error')).toHaveCount(0);
  expect(await saved(page)).toBeNull();
  // Again, in English this time.
  await dialog.locator('[data-tr-lang]').selectOption('en');
  await dialog.locator('[data-tr="make"]').click();
  await expect(panel(dialog)).toContainText('Made on Your Computer · Not Checked by the Students', {
    timeout: 20000,
  });
  await expect(panel(dialog)).toContainText('You Only');
  const sections = dialog.locator('.gra-tr-sec-head');
  await expect(sections).toHaveCount(2);
  await expect(sections.nth(0)).toContainText('What Plates Are · Priya Kaur');
  await expect(dialog.locator('.gra-tr-line').first().locator('.gra-tr-words')).toHaveText(
    'Plates move slowly over the mantle.',
  );
  const t = await saved(page);
  expect(t).toMatchObject({ by: 'teacher', lang: 'en' });
  // The blank marker is dropped; the second part's lines sit after the first part's 11.753 s.
  expect(t.lines.filter(l => l.part.endsWith('-2'))[0].at).toBeGreaterThanOrEqual(11753);
  expect(t.lines.some(l => /BLANK/.test(l.text))).toBe(false);
  await shot(page, '40');
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test('sent by the students: sections by part, a lit line, click a line, a pin beside its line (39)', async ({
  page,
}) => {
  await openDemo(page, { students: true });
  const dialog = await openGrader(page);
  await openPanel(dialog);
  await expect(panel(dialog)).toContainText('Sent by the Students');
  await expect(dialog.locator('.gra-tr-sec-head')).toHaveText([
    'What Plates Are · Priya Kaur',
    'The Boundaries · Priya Kaur',
  ]);
  await expect(dialog.locator('.gra-tr-line')).toHaveCount(6);
  await expect(dialog.locator('.gra-tr-time')).toHaveText(['0:00', '0:03', '0:07', '0:11', '0:15', '0:19']);
  // The comment at 0:06 falls in the line that began at 0:03; the one at 0:15 in the line at 0:15.
  await expect(dialog.locator('.gra-tr-line[data-i="1"] .gra-tr-pin')).toHaveText('0:06');
  await expect(dialog.locator('.gra-tr-line[data-i="4"] .gra-tr-pin')).toHaveText('0:15');
  // Click a line: it plays from there and is the lit one.
  expect(await clickLine(dialog, 4)).toMatchObject({ lit: '4', now: '0:15' });
  expect(await clickLine(dialog, 1)).toMatchObject({ lit: '1', now: '0:03' });
  // A real click on the words plays from there too.
  await dialog.locator('.gra-tr-line[data-i="2"] .gra-tr-words').click();
  await expect(dialog.locator('[data-gra="play"]')).toHaveAttribute('aria-label', 'Pause');
  await dialog.locator('[data-gra="play"]').click();
  await shot(page, '39');
  // Only the students' words: nothing for the teacher to make over them yet, and no lock.
  await expect(panel(dialog)).not.toContainText('Not Checked');
});

test('the lit line follows playback and scrolls inside the panel, never the page', async ({ page }) => {
  await openDemo(page);
  await seedStudents(page, true);
  const dialog = await openGrader(page);
  await openPanel(dialog);
  const scroll = dialog.locator('.grader-work-scroll');
  const before = await scroll.evaluate(e => e.scrollTop);
  const pageY = await page.evaluate(() => window.scrollY);
  // Playing from the start lights the lines one after another (the sample's own sound is short; lines are 0.25 s apart).
  await dialog.locator('[data-gra="play"]').click();
  await expect(dialog.locator('.gra-tr-line.is-lit')).toHaveAttribute('data-i', /^([3-9]|\d\d)$/, { timeout: 8000 });
  await dialog.locator('[data-gra="play"]').click();
  // A click on a late line moves the lit line there and the panel's own box to it, in one step.
  const after = await dialog.evaluate(d => {
    const line = d.querySelector('.gra-tr-line[data-i="36"]');
    const box = d.querySelector('[data-tr-lines]');
    line.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const b = box.getBoundingClientRect();
    const r = d.querySelector('.gra-tr-line.is-lit').getBoundingClientRect();
    return {
      top: box.scrollTop,
      lit: d.querySelector('.gra-tr-line.is-lit').dataset.i,
      inside: r.top >= b.top - 1 && r.bottom <= b.bottom + 1,
    };
  });
  expect(after.lit).toBe('36');
  expect(after.top).toBeGreaterThan(100);
  expect(after.inside).toBe(true);
  expect(await scroll.evaluate(e => e.scrollTop)).toBe(before);
  expect(await page.evaluate(() => window.scrollY)).toBe(pageY);
});

test("Comment on These Words opens the grader's own comment at that moment", async ({ page }) => {
  await openDemo(page, { students: true });
  const dialog = await openGrader(page);
  await openPanel(dialog);
  const button = dialog.locator('[data-tr="comment-words"]');
  await expect(button).toBeDisabled();
  // Select words in the second part's line, then comment on them.
  await dialog.locator('.gra-tr-line[data-i="5"] .gra-tr-words').evaluate(el => {
    const r = document.createRange();
    r.setStart(el.firstChild, 0);
    r.setEnd(el.firstChild, 6);
    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(r);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await expect(button).toBeEnabled();
  const plays = await clock(dialog);
  await button.click();
  await expect(dialog.locator('[data-gra-picker]')).toBeVisible();
  await expect(dialog.locator('[data-gra-picker]')).toContainText('0:19');
  await dialog.locator('[data-gra-picker] .gra-pick').first().click();
  await expect
    .poll(() => page.evaluate(p => RecordingData.comments(getActiveCourse(), p.aid, 'st9').length, { aid: PIECE }))
    .toBe(3);
  const added = await page.evaluate(p => RecordingData.comments(getActiveCourse(), p.aid, 'st9'), { aid: PIECE });
  expect(added.some(c => c.at >= 18900 && c.at <= 19100)).toBe(true);
  expect(plays).toBeLessThan(19000);
  // Its pin shows beside the line it falls in.
  await expect(dialog.locator('.gra-tr-line[data-i="5"] .gra-tr-pin')).toHaveText('0:19');
});

test("the students' and your own are both kept and you switch between them", async ({ page }) => {
  await openDemo(page, { students: true });
  const dialog = await openGrader(page);
  await openPanel(dialog);
  await expect(dialog.locator('[data-tr="make"]')).toContainText('Make My Own');
  await dialog.locator('[data-tr="make"]').click();
  await expect(panel(dialog)).toContainText('Made on Your Computer', { timeout: 20000 });
  await expect(dialog.locator('[data-tr="pick"]')).toHaveCount(2);
  await dialog.locator('[data-tr="pick"][data-which="students"]').click();
  await expect(panel(dialog)).toContainText('Sent by the Students');
  await expect(dialog.locator('.gra-tr-words').first()).toHaveText('Plates are big slabs of rock.');
  await dialog.locator('[data-tr="pick"][data-which="mine"]').click();
  await expect(dialog.locator('.gra-tr-words').first()).toHaveText('Plates move slowly over the mantle.');
  // Opening it again shows the students' first.
  await page.reload();
  const again = await openGrader(page);
  await openPanel(again);
  await expect(panel(again)).toContainText('Sent by the Students');
  await expect(again.locator('[data-tr="pick"]')).toHaveCount(2);
});

test('a download that cannot be had gets one plain sentence and the panel stays usable', async ({ page }) => {
  await openDemo(page, { engine: false });
  const dialog = await openGrader(page);
  await openPanel(dialog);
  await dialog.locator('[data-tr="make"]').click();
  await expect(dialog.locator('.gra-tr-error')).toHaveText("Transcripts aren't available yet.");
  await expect(dialog.locator('[data-tr="make"]')).toBeEnabled();
  await expect(dialog.locator('[data-gra="play"]')).toBeEnabled();
});

test('the timing parts hold with the CPU slowed 4×', async ({ page }) => {
  test.setTimeout(120000);
  const cdp = await page.context().newCDPSession(page);
  await openDemo(page);
  await seedStudents(page, true);
  const dialog = await openGrader(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await openPanel(dialog);
  const at = await clickLine(dialog, 30);
  expect(at.lit).toBe('30');
  expect(at.now).toBe('0:07');
  expect(at.top).toBeGreaterThan(50);
  await dialog.locator('[data-tr="make"]').click();
  await expect(panel(dialog)).toContainText('Made on Your Computer', { timeout: 60000 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

for (const [width, height] of [
  [1366, 640],
  [1536, 740],
  [1920, 950],
]) {
  for (const font of FONTS) {
    test(`the panel fits at ${width} x ${height} (${font} font)`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openDemo(page);
      await seedStudents(page, true);
      const dialog = await openGrader(page);
      await useFont(page, font);
      await openPanel(dialog);
      await dialog.locator('.gra-tr').scrollIntoViewIfNeeded();
      const fit = await dialog.evaluate(d => {
        const card = d.querySelector('.gra-card').getBoundingClientRect();
        const box = d.querySelector('.gra-tr');
        const inCard = [...box.querySelectorAll('button, select, .gra-tr-chip, .gra-tr-line')].filter(el => {
          const r = el.getBoundingClientRect();
          return r.left < card.left - 1 || r.right > card.right + 1;
        });
        const wide = [...box.querySelectorAll('*')].filter(
          el => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow === 'visible',
        );
        return { outside: inCard.map(e => e.className), wide: wide.map(e => e.className) };
      });
      expect(fit).toEqual({ outside: [], wide: [] });
      await expect(dialog.locator('[data-tr="comment-words"]')).toBeVisible();
    });
  }
}
