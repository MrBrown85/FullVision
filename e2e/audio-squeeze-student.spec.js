import { test, expect } from '@playwright/test';
import { mkdtempSync, openSync, writeSync, ftruncateSync, closeSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { fits, named } from './student-card-fake.js';

/* Squeezing on the student's page (docs/plans/audio-submissions-plan.md, slice A12; artboard 9's row). Demo Mode
   with the `recordings` flag on, against the built site with the live site's CSP. Every way squeezing can not
   happen ends with the student's own file going up: not possible here, failed half way, cancelled, too big to
   decode safely, or bigger than the original. RecData.addPart is watched to see what went up. Screenshots at the
   artboard's size go to SQUEEZE_SHOTS when it is set. */

test.use({
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  },
  permissions: ['microphone'],
  viewport: { width: 390, height: 844 },
  hasTouch: true,
});

const SHOTS = process.env.SQUEEZE_SHOTS || '';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

/** A WAV in Node: `sec` seconds, `rate`, `bits` (8 or 16), mono; a tone, or noise. */
function wav(sec, { rate = 44100, bits = 16, noise = false, code = 1 } = {}) {
  const n = Math.round(sec * rate);
  const bps = bits / 8;
  const buf = Buffer.alloc(44 + n * bps);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * bps, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(code, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * bps, 28);
  buf.writeUInt16LE(bps, 32);
  buf.writeUInt16LE(bits, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * bps, 40);
  let seed = 7;
  for (let i = 0; i < n; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const v = noise ? seed / 0x7fffffff - 0.5 : 0.4 * Math.sin((2 * Math.PI * 330 * i) / rate);
    if (bits === 8)
      buf.writeUInt8(code === 7 ? 0x80 ^ (Math.round(v * 100) & 0x7f) : Math.round(128 + v * 120), 44 + i);
    else buf.writeInt16LE(Math.round(v * 30000), 44 + i * 2);
  }
  return buf;
}

/** Opens Demo Mode's card and the recording piece; watches what goes up. `hold` keeps every upload at 40%. */
async function start(page, { flag = true, hold = false, before } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (flag) await page.addInitScript(() => localStorage.setItem('fv-build-recordings', '1'));
  await page.addInitScript(hold => {
    window.__added = [];
    const watch = setInterval(() => {
      if (!window.RecData || !window.RecData.addPart) return;
      clearInterval(watch);
      const add = window.RecData.addPart;
      window.RecData.addPart = function (aid, file, onProgress) {
        window.__added.push({ mime: file.mime, size: file.blob.size, ms: file.ms, peaks: (file.peaks || []).length });
        if (hold) return new Promise(() => onProgress(0.4));
        return add.apply(this, arguments);
      };
    }, 1);
  }, hold);
  if (before) await before(page);
  await page.goto('/s/#demo-card-rec');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: /Upcoming/ }).click();
  if (!flag) return errors;
  const piece = page.locator('.sp-piece', { hasText: 'The Conscription Crisis' });
  await piece.locator('button[data-act="send-open"], button[data-act="rc-open"]').first().click();
  await expect(page.getByRole('heading', { name: 'How do you want to send it?' })).toBeVisible();
  return errors;
}

const choose = (page, file) => page.locator('input[data-rec-file]').first().setInputFiles(file);
const added = page => page.evaluate(() => window.__added);
const shot = (page, n) => (SHOTS ? page.screenshot({ path: join(SHOTS, n + '.png') }) : Promise.resolve());

/** A worker that answers like shared/audio-squeeze-worker.js: progress to `stopAt` of 5, then `then`. */
const standIn = (stopAt, then) => `
self.onmessage = async e => {
  const m = e.data;
  if (m.type !== 'file' && m.type !== 'begin') return;
  for (let i = 1; i <= ${stopAt}; i++) {
    await new Promise(r => setTimeout(r, 30));
    self.postMessage({ type: 'progress', id: m.id, done: i, total: 5 });
  }
  const piece = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]);
  self.postMessage({ type: 'piece', id: m.id, bytes: piece });
  ${then === 'fail' ? "self.postMessage({ type: 'error', id: m.id, code: 'failed', message: 'RangeError: out of memory' });" : ''}
};`;
const workerAs = body => page =>
  page.route('**/shared/audio-squeeze-worker.js', r =>
    r.fulfill({ status: 200, contentType: 'text/javascript', body }),
  );

test('a chosen WAV is made smaller, then goes up as Opus: the row keeps its name and the size it started at', async ({
  page,
}) => {
  const errors = await start(page, { hold: true });
  const file = wav(30);
  await choose(page, { name: 'my-talk.wav', mimeType: 'audio/wav', buffer: file });
  const row = page.locator('.sp-rec-uploading');
  await expect(row.locator('[data-doing]')).toHaveText('Uploading');
  await expect(row).toContainText('my-talk.wav · 2.5 MB');
  await expect(page.getByRole('progressbar', { name: 'Part 1 uploading' })).toHaveAttribute('aria-valuenow', '40');
  await expect(page.getByRole('button', { name: 'Send When Part 1 Is Up' })).toBeDisabled();
  const [up] = await added(page);
  expect(up.mime).toBe('audio/webm');
  expect(up.size).toBeLessThan(file.length / 15); // 2.6 MB of mono WAV: about 130 KB
  expect(Math.abs(up.ms - 30000)).toBeLessThan(25);
  expect(up.peaks).toBe(240);
  await fits(page);
  await named(page);
  expect(errors).toEqual([]);
});

test('while it is made smaller: Making It Smaller, the percent, Cancel; Cancel sends the original (artboard 9)', async ({
  page,
}) => {
  await start(page, { hold: true, before: workerAs(standIn(2, 'wait')) });
  const file = wav(5);
  await choose(page, { name: 'garageband-final.wav', mimeType: 'audio/wav', buffer: file });
  const row = page.locator('.sp-rec-uploading');
  await expect(page.getByRole('progressbar', { name: 'Part 1 making smaller' })).toHaveAttribute('aria-valuenow', '40');
  await expect(row.locator('[data-doing]')).toHaveText('Making It Smaller');
  await expect(row).toContainText('garageband-final.wav · 431 KB');
  await expect(row.locator('[data-pct]')).toHaveText('40%');
  const cancel = page.getByRole('button', { name: 'Cancel Making Part 1 Smaller' });
  await expect(cancel).toBeVisible();
  await expect(cancel.locator('svg')).toHaveCount(1);
  await fits(page);
  await named(page);
  await shot(page, '9');
  for (const width of [320, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await fits(page);
  }
  await page.addStyleTag({ content: WIDE });
  await page.setViewportSize({ width: 320, height: 844 });
  await fits(page);
  const box = await cancel.boundingBox();
  const rowBox = await row.boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(rowBox.x + rowBox.width);
  await cancel.click();
  await expect(row.locator('[data-doing]')).toHaveText('Uploading');
  await expect(cancel).toHaveCount(0);
  await expect.poll(() => added(page)).toEqual([expect.objectContaining({ mime: 'audio/wav', size: file.length })]);
});

test('squeezing that fails half way sends the original', async ({ page }) => {
  await start(page, { before: workerAs(standIn(3, 'fail')) });
  const file = wav(3);
  await choose(page, { name: 'take.wav', mimeType: 'audio/wav', buffer: file });
  await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
  expect(await added(page)).toEqual([expect.objectContaining({ mime: 'audio/wav', size: file.length })]);
});

test('a device that cannot squeeze sends the original, as before', async ({ page }) => {
  await start(page, {
    before: p =>
      p.addInitScript(() => {
        const w = setInterval(
          () => window.AudioSqueeze && (clearInterval(w), (window.AudioSqueeze.supported = () => false)),
          1,
        );
      }),
  });
  const file = wav(3);
  await choose(page, { name: 'take.wav', mimeType: 'audio/wav', buffer: file });
  await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
  expect(await added(page)).toEqual([expect.objectContaining({ mime: 'audio/wav', size: file.length })]);
});

test('a squeeze that would make the file bigger keeps the original', async ({ page }) => {
  await start(page);
  // Noise at 3 kHz, 8-bit: 24 kbps, less than Opus spends on noise at 32 kbps.
  const file = wav(4, { rate: 3000, bits: 8, noise: true });
  await choose(page, { name: 'tiny.wav', mimeType: 'audio/wav', buffer: file });
  await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
  expect(await added(page)).toEqual([expect.objectContaining({ mime: 'audio/wav', size: file.length })]);
});

test('a file read whole (here a mu-law WAV) is squeezed when it fits in memory, and goes up as it is when it would not', async ({
  page,
}) => {
  test.skip(test.info().project.name.startsWith('webkit'), 'WebKit does not decode mu-law WAV');
  await start(page);
  const file = wav(4, { rate: 8000, bits: 8, code: 7 });
  await choose(page, { name: 'phone.wav', mimeType: 'audio/wav', buffer: file });
  await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
  await page.evaluate(() => (window.AudioSqueezeStream.budget = () => 1024));
  await choose(page, { name: 'phone2.wav', mimeType: 'audio/wav', buffer: file });
  await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(2);
  const [first, second] = await added(page);
  expect(first.mime).toBe('audio/webm');
  expect(second).toEqual(expect.objectContaining({ mime: 'audio/wav', size: file.length }));
});

test('a WAV over 100 MB is no longer refused: it is squeezed and goes up', async ({ page }) => {
  test.setTimeout(90000);
  const dir = mkdtempSync(join(tmpdir(), 'fvsq-'));
  const path = join(dir, 'lecture.wav');
  const head = wav(0, { rate: 48000 });
  const size = 120 * 1024 * 1024;
  head.writeUInt32LE(size - 8, 4);
  head.writeUInt32LE(size - 44, 40);
  const fd = openSync(path, 'w');
  writeSync(fd, head);
  ftruncateSync(fd, size); // 20 minutes 50 s of silence at 48 kHz, 16-bit mono
  closeSync(fd);
  await start(page, { hold: true });
  await choose(page, path);
  await expect(page.locator('.sp-rec-uploading [data-doing]')).toHaveText('Uploading', { timeout: 60000 });
  await expect(page.locator('.sp-rec-uploading')).toContainText('lecture.wav · 120 MB');
  await expect(page.getByText('That File Is Too Big')).toHaveCount(0);
  const [up] = await added(page);
  expect(up.mime).toBe('audio/webm');
  expect(up.size).toBeLessThan(5 * 1024 * 1024);
  expect(Math.round(up.ms / 1000)).toBe(1311); // (120 MB - 44) / 96,000 bytes a second
});

test('a video keeps only its sound: it goes up as Opus audio, without its picture', async ({ page }) => {
  test.skip(
    test.info().project.name.startsWith('webkit'),
    'WebKit records MP4 video, which this Chromium-made clip stands in for',
  );
  await start(page);
  const b64 = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 320, height: 240 });
    const g = canvas.getContext('2d');
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const dest = ctx.createMediaStreamDestination();
    osc.connect(dest);
    osc.start();
    const stream = new MediaStream([...canvas.captureStream(15).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8,opus' });
    const chunks = [];
    rec.ondataavailable = e => chunks.push(e.data);
    const done = new Promise(r => (rec.onstop = r));
    const draw = setInterval(
      () => ((g.fillStyle = '#' + Math.floor(Math.random() * 4095).toString(16)), g.fillRect(0, 0, 320, 240)),
      60,
    );
    rec.start(500);
    await new Promise(r => setTimeout(r, 2500));
    rec.stop();
    await done;
    clearInterval(draw);
    const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
    let bin = '';
    bytes.forEach(b => (bin += String.fromCharCode(b)));
    return btoa(bin);
  });
  const buffer = Buffer.from(b64, 'base64');
  await choose(page, { name: 'class-clip.webm', mimeType: 'video/webm', buffer });
  await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
  const [up] = await added(page);
  expect(up.mime).toBe('audio/webm');
  expect(up.ms).toBeGreaterThan(2000);
  const tracks = await page.evaluate(async () => {
    const list = await window.RecData.list();
    const urls = await window.RecData.urls(list.find(r => r.summary.parts).assessmentId);
    const v = document.createElement('video');
    v.muted = true;
    v.src = Object.values(urls)[0];
    await new Promise(r => (v.onloadedmetadata = r));
    return { width: v.videoWidth, duration: v.duration };
  });
  expect(tracks.width).toBe(0); // no picture went up
});

test('a take already in Opus goes up exactly as recorded', async ({ page }) => {
  test.skip(test.info().project.name.startsWith('webkit'), 'WebKit has no fake microphone here');
  await start(page);
  const recorded = await page.evaluate(() => window.AudioRecorder.support());
  test.skip(!recorded.record || !/opus/.test(recorded.mime), 'this browser does not record Opus');
  await page.getByRole('button', { name: 'Record Here' }).click();
  await expect(page.getByRole('button', { name: 'Stop and save this part' })).toBeVisible();
  await page.waitForTimeout(2500);
  await page.getByRole('button', { name: 'Stop and save this part' }).click();
  await expect(page.getByRole('button', { name: 'Keep This Part' })).toBeEnabled();
  await page.getByRole('button', { name: 'Keep This Part' }).click();
  await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
  const [up] = await added(page);
  expect(up.mime).toMatch(/^audio\/webm/);
  const parts = await page.evaluate(async () => {
    const list = await window.RecData.list();
    const rec = await window.RecData.load(list.find(r => r.summary.parts)?.assessmentId);
    return rec.parts.map(p => p.mime);
  });
  expect(parts[0]).toBe(up.mime); // the recorder's own type, never re-encoded
});

test('a take recorded as AAC (an older iPhone) becomes Opus before it is kept', async ({ page }) => {
  await start(page);
  const made = await page.evaluate(async () => {
    // A real AAC take: the browser's own AAC encoder (WebCodecs), framed as ADTS, if this browser has one.
    if (typeof AudioEncoder === 'undefined') return null;
    const cfg = { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 1, bitrate: 64000 };
    const ok = await AudioEncoder.isConfigSupported(cfg).catch(() => ({ supported: false }));
    if (!ok.supported) return null;
    const frames = [];
    const enc = new AudioEncoder({
      output: c => {
        const b = new Uint8Array(c.byteLength);
        c.copyTo(b);
        frames.push(b);
      },
      error: () => {},
    });
    enc.configure(cfg);
    for (let i = 0; i < 150; i++) {
      // Breathy sound (noise over a tone), like a voice: AAC at 64 kbps spends what it is given on it.
      const d = new Float32Array(960).map(
        (_, k) => 0.2 * Math.sin((2 * Math.PI * 300 * (i * 960 + k)) / 48000) + 0.2 * (Math.random() - 0.5),
      );
      enc.encode(
        new AudioData({
          format: 'f32',
          sampleRate: 48000,
          numberOfFrames: 960,
          numberOfChannels: 1,
          timestamp: i * 20000,
          data: d,
        }),
      );
    }
    await enc.flush();
    const adts = frames.map(f => {
      const len = f.length + 7;
      return new Uint8Array([
        0xff,
        0xf1,
        (1 << 6) | (3 << 2),
        (1 << 6) | (len >> 11),
        (len >> 3) & 0xff,
        ((len & 7) << 5) | 0x1f,
        0xfc,
        ...f,
      ]);
    });
    const blob = new Blob(adts, { type: 'audio/aac' });
    const decodes = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await blob.arrayBuffer()).then(
      () => true,
      () => false,
    );
    const up = { id: 't1', n: 1, take: { blob, mime: 'audio/aac', ms: 3000, peaks: [], key: 'fvrec:x' } };
    await window.RecFileSqueeze.take(up);
    return { decodes, before: blob.size, after: up.take.blob.size, mime: up.take.mime, same: up.take.blob === blob };
  });
  test.skip(!made, 'this browser cannot make an AAC file to test with');
  if (made.decodes) {
    expect(made.mime).toBe('audio/webm');
    expect(made.after).toBeLessThan(made.before);
  } else {
    // A browser that cannot read AAC (Chromium without its licensed codecs) keeps the take exactly as it was.
    expect(made).toEqual(expect.objectContaining({ mime: 'audio/aac', same: true }));
  }
});

test('with the flag off nothing a student sees changes, and the squeeze worker is never started', async ({ page }) => {
  const asked = [];
  page.on('request', r => /audio-squeeze-worker/.test(r.url()) && asked.push(r.url()));
  await start(page, { flag: false });
  await expect(page.locator('input[data-rec-file], .sp-rec-uploading')).toHaveCount(0);
  expect(asked).toEqual([]);
});
