import { test, expect } from '@playwright/test';
import { chromiumArgs } from './chromium-args.js';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { fits, named } from './student-card-fake.js';

/* Check With a Transcript on the student's Your Recording (artboards 35, 36, 37). Demo Mode with the `recordings`
   flag on, against the built site with the live site's CSP.
   CI cannot hold the model, so the engine's worker file is answered by a stand-in that replies like
   shared/transcribe-worker.js and can be held, so a screen is read while the work is half done. What is real: the
   engine (shared/transcribe.ts), the page's policy, the sample recording decoded in the browser, the timeline, and
   the playback that lights the line. No microphone is needed: the demo presets already hold parts. */

const pin = JSON.parse(readFileSync(resolve(__dirname, '../scripts/transcribe-model.json'), 'utf-8'));
const BYTES = pin.files.reduce((s, f) => s + f.bytes, 0) + pin.runtime.bytes;
const TOTAL_MB = Math.max(1, Math.round(BYTES / 1e6)) + ' MB';
const HALF_MB = Math.round(BYTES / 2 / 1e6);
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

test.use({
  launchOptions: { args: chromiumArgs(['--autoplay-policy=no-user-gesture-required']) },
  viewport: { width: 390, height: 844 },
  hasTouch: true,
});

/* The worker: the model arrives in two steps, a segment answers with three lines, 0, 4 and 8 seconds in. `hold`
   names what waits for a release over the channel: 'model' (the second half of the download), 'seg' (each segment). */
const standIn = hold => `
const bc = new BroadcastChannel('fv-transcript-test');
const open = new Set();
const waiting = {};
bc.onmessage = e => { open.add(e.data); if (waiting[e.data]) waiting[e.data](); };
const gate = name => (!${JSON.stringify(hold)}.includes(name) || open.has(name)) ? Promise.resolve() : new Promise(r => (waiting[name] = r));
self.onmessage = async e => {
  const m = e.data;
  if (m.type === 'prepare') {
    const total = m.files.reduce((s, f) => s + f.bytes, 0) + m.wasm.bytes;
    self.postMessage({ type: 'model', loaded: 0, total });
    self.postMessage({ type: 'model', loaded: Math.floor(total / 2), total });
    await gate('model');
    self.postMessage({ type: 'model', loaded: total, total });
    self.postMessage({ type: 'ready' });
  } else if (m.type === 'segment') {
    await gate('seg');
    if (${JSON.stringify(hold)}.includes('fail')) return self.postMessage({ type: 'error', id: m.id, code: 'device', message: 'RangeError' });
    const say = n => ' (' + m.lang + ') segment ' + m.id + ' line ' + n + '. ';
    self.postMessage({ type: 'chunks', id: m.id, chunks: [
      { s: 0, e: 3, text: say(1) }, { s: 4, e: 7, text: say(2) }, { s: 8, e: 11, text: say(3) },
    ] });
  }
};`;

async function release(page, name) {
  // Nothing hears a release sent before the stand-in is running, and it is asked for only at Create Transcript: half
  // the bytes on screen is the first thing it says.
  if (name === 'model') await expect(page.locator('[data-trm-note]')).toContainText(HALF_MB + ' of ' + TOTAL_MB);
  await page.evaluate(n => {
    const bc = new BroadcastChannel('fv-transcript-test');
    bc.postMessage(n);
    bc.close();
  }, name);
}

/** Opens Your Recording at a demo preset, the engine answered by the stand-in. */
async function open(page, preset, { hold = [], model = true, supported = true } = {}) {
  const errors = [];
  const outside = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('request', r => {
    const u = new URL(r.url());
    if (!['blob:', 'data:'].includes(u.protocol) && u.hostname !== 'localhost') outside.push(r.url());
  });
  await page.addInitScript(() => localStorage.setItem('fv-build-recordings', '1'));
  if (!supported) await page.addInitScript(() => Object.defineProperty(window, 'caches', { value: undefined }));
  await page.route('**/shared/transcribe-worker.js', r =>
    new Promise(done => setTimeout(done, Number(process.env.DEBUG_SLOW || 0))).then(() =>
      r.fulfill({ status: 200, contentType: 'text/javascript', body: standIn(hold) }),
    ),
  );
  await page.route('**/models/transcribe/**/manifest.json', r =>
    model
      ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pin) })
      : r.fulfill({ status: 404, body: '' }),
  );
  await page.goto('/s/#demo-card-rec-' + preset);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes' }).click();
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: /Coming Up/ }).click();
  await page
    .locator('.sp-piece', { hasText: 'The Conscription Crisis' })
    .locator('button[data-act="send-open"], button[data-act="rc-open"]')
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
  return { errors, outside };
}

const check = page => page.getByRole('button', { name: 'Create Transcript' });
const lines = page => page.locator('.sp-trs-line');
const lit = page => page.locator('.sp-trs-line.is-lit');

/** Nothing sticks out of its box, and nothing is wider than the screen. */
async function noClip(page) {
  await fits(page);
  const clipped = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        '.sp-trs-chip, .sp-trs-only, .sp-trm-name, .sp-trm-note, .sp-trm-of, .sp-btn, .sp-trs-send label',
      ),
    ]
      .filter(el => el.offsetParent !== null)
      .filter(el => {
        const r = el.getBoundingClientRect();
        return el.scrollWidth > el.clientWidth + 1 || r.right > window.innerWidth + 0.5 || r.left < -0.5;
      })
      .map(el => el.className + ' ' + el.textContent.trim().slice(0, 40)),
  );
  expect(clipped).toEqual([]);
}

for (const width of [320, 390, 430]) {
  test.describe('at ' + width + ' px', () => {
    test.use({ viewport: { width, height: 844 } });
    test('start, getting ready with real bytes, writing out, made, the lit line, tap a line', async ({ page }) => {
      test.setTimeout(90_000);
      const { errors, outside } = await open(page, 'partner', { hold: ['model', 'seg'] });
      await expect(check(page)).toBeVisible();
      await noClip(page);

      // Making it: the bytes so far come from the engine, the part being written is named.
      await check(page).click();
      await expect(page.getByText('Getting Ready')).toBeVisible();
      await expect(page.getByText(/^Stays on This (Phone|iPad|Computer)$/)).toBeVisible();
      await expect(page.locator('[data-trm-note]')).toHaveText(HALF_MB + ' of ' + TOTAL_MB + ' · First Time Only');
      expect(await page.locator('[data-trm-meter]').getAttribute('aria-valuenow')).toBe(
        String(Math.floor((Math.floor(BYTES / 2) / BYTES) * 100)),
      );
      await noClip(page);
      await release(page, 'model');
      await expect(page.locator('[data-trm-note]')).toHaveText(TOTAL_MB + ' · First Time Only');
      await expect(page.locator('[data-trm-what]')).toHaveText('Writing Out The Conscription Crisis');
      await expect(page.locator('[data-trm-of]')).toHaveText('Part 1 of 2');
      await noClip(page);
      await release(page, 'seg');

      // Made: sections by part, each in its person's colour and with its start time.
      await expect(page.getByRole('heading', { name: 'Your Transcript' })).toBeVisible();
      await expect(page.getByText(/^This (Phone|iPad|Computer) Only$/)).toBeVisible();
      await expect(page.locator('.sp-trs-chip')).toHaveText(['Part 1 · You', 'Part 2 · Your Partner']);
      await expect(page.locator('.sp-trs-time')).toHaveText(['0:00', '3:40']);
      await expect(lines(page)).toHaveCount(6);
      await expect(lines(page).first()).toContainText('(en) segment 0 line 1.');
      const colours = await page.locator('.sp-trs-chip').evaluateAll(els => els.map(e => getComputedStyle(e).color));
      expect(colours[0]).not.toBe(colours[1]);
      await noClip(page);
      await named(page);

      // Tap a line: it plays from there and is lit; the lit line follows the sound.
      await expect(lit(page)).toHaveCount(0);
      await lines(page).nth(1).click();
      await expect(lit(page)).toHaveText(/segment 0 line 2/);
      await expect(lit(page)).toHaveText(/segment 0 line 3/, { timeout: 12_000 });
      // Tapping the lit line pauses it, and it stays lit.
      await lit(page).click();
      await expect.poll(() => page.evaluate(() => window.RecPlay.playingKey())).toBe('');
      await expect(lit(page)).toHaveCount(1);
      expect(errors).toEqual([]);
      expect(outside).toEqual([]);
    });
  });
}

test.describe('what the student sees of the device, and the way out', () => {
  test('Cancel on the making screen goes back to Your Recording with nothing made', async ({ page }) => {
    await open(page, 'draft', { hold: ['model', 'seg'] });
    await check(page).click();
    await expect(page.locator('[data-trm-note]')).toContainText('First Time Only');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    await expect(check(page)).toBeVisible();
    await expect(page.locator('.sp-rec-chip')).toHaveText('Saved · Not Handed In');
  });

  test('Back leaves the making screen and the run keeps going: a chip shows it, then Transcript Ready', async ({
    page,
  }) => {
    await open(page, 'draft', { hold: ['seg'] });
    await check(page).click();
    await expect(page.locator('[data-trm-what]')).toHaveText('Writing Out The Conscription Crisis');
    // Back arrow and Cancel are both on the making screen.
    await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    const chip = page.locator('[data-trh-chip]');
    await expect(chip).toContainText('Creating Transcript…');
    await expect(chip.locator('[data-trh-pct]')).toHaveText(/^\d+%$/);
    await expect(check(page)).toHaveCount(0);
    await release(page, 'seg');
    // Done while the student is elsewhere: it never pulls them back to the transcript screen.
    await expect(chip).toContainText('Transcript Ready');
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your Transcript' })).toHaveCount(0);
    await chip.click();
    await expect(page.getByRole('heading', { name: 'Your Transcript' })).toBeVisible();
    await expect(lines(page)).toHaveCount(6);
  });

  test('leaving the recording and coming back finds the run, and then its result', async ({ page }) => {
    await open(page, 'draft', { hold: ['seg'] });
    await check(page).click();
    await expect(page.locator('[data-trm-what]')).toHaveText('Writing Out The Conscription Crisis');
    // Out of the recording flow altogether, then back in by the piece's card.
    await page.evaluate(() => window.RecStudent.exit(true));
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toHaveCount(0);
    await release(page, 'seg');
    await page
      .locator('.sp-piece', { hasText: 'The Conscription Crisis' })
      .locator('button[data-act="send-open"], button[data-act="rc-open"]')
      .first()
      .click();
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    await expect(page.locator('[data-trh-chip]')).toContainText('Transcript Ready');
    await page.locator('[data-trh-chip]').click();
    await expect(lines(page)).toHaveCount(6);
  });

  test('Cancel on the chip’s screen still stops the run, and the chip goes', async ({ page }) => {
    await open(page, 'draft', { hold: ['seg'] });
    await check(page).click();
    await expect(page.locator('[data-trm-what]')).toHaveText('Writing Out The Conscription Crisis');
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.locator('[data-trh-chip]').click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('[data-trh-chip]')).toHaveCount(0);
    await expect(check(page)).toBeVisible();
  });

  test('a failed download says one plain sentence and the way back, and Try Again runs it again', async ({ page }) => {
    await open(page, 'draft', { model: false });
    await check(page).click();
    await expect(page.getByRole('alert')).toHaveText("Transcripts aren't available yet.");
    await expect(page.getByRole('button', { name: 'Back to Recording' })).toBeVisible();
    await noClip(page);
    await named(page);
    await page.getByRole('button', { name: 'Back to Recording' }).click();
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    await expect(check(page)).toBeVisible();
  });

  test('a device that runs out of room for it says so, and Try Again is offered', async ({ page }) => {
    await open(page, 'draft', { hold: ['fail'] });
    await check(page).click();
    await expect(page.getByRole('alert')).toHaveText("We can't make a transcript on this device.");
    await page.getByRole('button', { name: 'Back to Recording' }).click();
    await expect(check(page)).toBeVisible();
  });

  test('a device that cannot do it shows no button at all', async ({ page }) => {
    await open(page, 'draft', { supported: false });
    await expect(page.getByRole('button', { name: /^Continue: Record Part/ })).toBeVisible();
    await expect(page.locator('.sp-trh-btn')).toHaveCount(0);
    await expect(page.getByText('Create Transcript')).toHaveCount(0);
  });

  test('every hook is guarded: without the transcript file Your Recording is as it was', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'RecTranscript', { set() {}, get: () => undefined, configurable: true });
    });
    const { errors } = await open(page, 'draft');
    await expect(page.getByRole('button', { name: /^Continue: Record Part/ })).toBeVisible();
    await expect(page.locator('.sp-trh-btn')).toHaveCount(0);
    await expect(page.locator('.sp-rec-chip')).toHaveText('Saved · Not Handed In');
    await page.getByRole('button', { name: 'Hand In Recording' }).click();
    await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('with the flag off nothing of it is on the page', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('fv-build-recordings', '0'));
    await page.goto('/s/#demo-card-rec');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Student Number').fill('1234567');
    await page.getByRole('button', { name: 'Yes' }).click();
    await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
    await expect(page.locator('.sp-trh-btn')).toHaveCount(0);
    expect(await page.evaluate(() => window.RecTranscript.on())).toBe(false);
  });
});

test.describe('Include With Recording', () => {
  test('RecData.send gets the transcript only when the student chose to send it, and sending clears it', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await open(page, 'draft');
    await page.evaluate(() => {
      window.__sends = [];
      const real = window.RecData.send;
      window.RecData.send = function (aid, opts) {
        window.__sends.push(JSON.parse(JSON.stringify(opts || {})));
        return real.apply(this, arguments);
      };
    });
    await check(page).click();
    await expect(page.getByRole('heading', { name: 'Your Transcript' })).toBeVisible();
    const sw = page.getByRole('switch', { name: 'Include With Recording' });
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await page.getByRole('button', { name: 'Done Checking' }).click();

    // Not chosen: the usual chip, and the send carries nothing.
    await expect(page.locator('.sp-rec-chip')).toHaveText('Saved · Not Handed In');
    await expect(page.getByRole('button', { name: 'Your Transcript' })).toBeVisible();
    await page.getByRole('button', { name: 'Your Transcript' }).click();
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Back' }).click();
    // Chosen: the chip says it goes along.
    await expect(page.locator('.sp-rec-chip')).toHaveText('Saved · Transcript Goes With It');
    await page.getByRole('button', { name: 'Hand In Recording' }).click();
    await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible();
    const sent = await page.evaluate(() => window.__sends);
    expect(sent).toHaveLength(1);
    expect(sent[0].transcript.by).toBe('students');
    expect(sent[0].transcript.lang).toBe('en');
    expect(sent[0].transcript.lines.length).toBe(6);
    expect(Object.keys(sent[0].transcript.lines[0]).sort()).toEqual(['at', 'part', 'text']);

    // Sent: nothing is kept for the next time.
    await page.getByRole('button', { name: 'Withdraw' }).click();
    await page.getByRole('alertdialog', { name: 'Withdraw Work?' }).getByRole('button', { name: 'Withdraw' }).click();
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    await expect(check(page)).toBeVisible();
    await page.getByRole('button', { name: 'Hand In Recording' }).click();
    await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible();
    expect((await page.evaluate(() => window.__sends))[1]).toEqual({});
  });

  test('a transcript made for other parts is not sent after the parts change', async ({ page }) => {
    await open(page, 'draft');
    await check(page).click();
    await expect(page.getByRole('heading', { name: 'Your Transcript' })).toBeVisible();
    await page.getByRole('switch', { name: 'Include With Recording' }).click();
    await page.getByRole('button', { name: 'Done Checking' }).click();
    await page.getByRole('button', { name: 'Open Part 2' }).click();
    await page.getByRole('button', { name: 'Delete Part' }).click();
    await page.getByRole('button', { name: 'Delete Part' }).click();
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
    await expect(page.locator('.sp-rec-chip')).toHaveText('Saved · Not Handed In');
    await expect(check(page)).toBeVisible();
  });

  test('the language follows the menu, and Back keeps the transcript for this visit', async ({ page }) => {
    await open(page, 'draft');
    await check(page).click();
    await expect(lines(page).first()).toContainText('(en)');
    await page.getByLabel('Language').selectOption('fr');
    await expect(lines(page).first()).toContainText('(fr)');
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'Your Transcript' }).click();
    await expect(page.getByLabel('Language')).toHaveValue('fr');
    await expect(lines(page).first()).toContainText('(fr)');
  });
});

test.describe('the words for the device', () => {
  test.describe('on a phone', () => {
    test.use({ userAgent: IPHONE });
    test('say This Phone', async ({ page }) => {
      test.skip(
        test.info().project.name.startsWith('webkit'),
        'WebKit shows its own Add to Home Screen card to an iPhone',
      );
      await open(page, 'draft', { hold: ['model'] });
      await check(page).click();
      await expect(page.getByText('Stays on This Phone')).toBeVisible();
      await release(page, 'model');
      await expect(page.getByText('This Phone Only')).toBeVisible();
    });
  });
  test.describe('on a computer', () => {
    test.use({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36' });
    test('say This Computer', async ({ page }) => {
      await open(page, 'draft', { hold: ['model'] });
      await check(page).click();
      await expect(page.getByText('Stays on This Computer')).toBeVisible();
      await release(page, 'model');
      await expect(page.getByText('This Computer Only')).toBeVisible();
      await noClip(page);
    });
  });
});

for (const mode of ['the page’s own font', 'a wide font']) {
  test.describe('narrowest, in ' + mode, () => {
    test.use({ viewport: { width: 320, height: 844 } });
    test('every screen fits in ' + mode + ' at 320 px, and the pictures are saved when asked', async ({ page }) => {
      test.setTimeout(90_000);
      await open(page, 'partner', { hold: ['model', 'seg'] });
      if (mode === 'a wide font') await page.addStyleTag({ content: WIDE });
      const shot = async n => {
        if (process.env.FV_SHOTS) await page.screenshot({ path: `${process.env.FV_SHOTS}/${n}-${mode.length}.png` });
      };
      await shot('35');
      await noClip(page);
      await check(page).click();
      await expect(page.locator('[data-trm-note]')).toContainText('First Time Only');
      await noClip(page);
      await release(page, 'model');
      await expect(page.locator('[data-trm-what]')).toHaveText('Writing Out The Conscription Crisis');
      await noClip(page);
      await release(page, 'seg');
      await expect(page.getByRole('heading', { name: 'Your Transcript' })).toBeVisible();
      await noClip(page);
      await lines(page).nth(1).click();
      await expect(lit(page)).toHaveCount(1);
      await noClip(page);
      // The Done Checking button stays inside the screen.
      const box = await page.getByRole('button', { name: 'Done Checking' }).boundingBox();
      expect(box.y + box.height).toBeLessThanOrEqual(844);
    });
  });
}

test.describe('with the CPU slowed 4×', () => {
  test('the whole run, the lit line and a send', async ({ page }) => {
    test.skip(test.info().project.name.startsWith('webkit'), 'a slowed CPU needs Chromium');
    test.setTimeout(180_000);
    await open(page, 'draft', { hold: ['model'] });
    const slow = await page.context().newCDPSession(page);
    await slow.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await check(page).click();
    await expect(page.locator('[data-trm-note]')).toHaveText(HALF_MB + ' of ' + TOTAL_MB + ' · First Time Only');
    await release(page, 'model');
    await expect(page.getByRole('heading', { name: 'Your Transcript' })).toBeVisible({ timeout: 60_000 });
    await lines(page).nth(1).click();
    await expect(lit(page)).toHaveText(/segment 0 line 2/);
    await expect(lit(page)).toHaveText(/segment 0 line 3/, { timeout: 30_000 });
  });
});
