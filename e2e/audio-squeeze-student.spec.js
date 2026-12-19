import { test, expect } from '@playwright/test';
import { chromiumArgs } from './chromium-args.js';
import { mkdtempSync, openSync, writeSync, ftruncateSync, closeSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { fits, named } from './student-card-fake.js';
import { wav, start, choose, added, standIn, workerAs } from './audio-squeeze-helpers.js';

/* Squeezing on the student's page (docs/plans/audio-submissions-plan.md, slice A12; artboard 9's row). Demo Mode
   with the `recordings` flag on, against the built site with the live site's CSP. Every way squeezing can not
   happen ends with the student's own file going up: not possible here, failed half way, Send the Original, too big
   to decode safely, or bigger than the original. A phone or tablet: e2e/audio-squeeze-phone.spec.js. RecData.addPart is watched to see what went up. Screenshots at the
   artboard's size go to SQUEEZE_SHOTS when it is set. */

test.use({
  launchOptions: {
    args: chromiumArgs([
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ]),
  },
  permissions: ['microphone'],
  viewport: { width: 390, height: 844 },
  hasTouch: true,
});

const SHOTS = process.env.SQUEEZE_SHOTS || '';
const shot = (page, n) => (SHOTS ? page.screenshot({ path: join(SHOTS, n + '.png') }) : Promise.resolve());
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

test('a chosen WAV is made smaller, then goes up as Opus: the row keeps its name and the size it started at', async ({
  page,
}) => {
  // WebKit on Linux encodes Opus through GStreamer, which makes the 30 s take 1.3 percent larger than the 1 in 15
  // this holds to (178,636 bytes against 176,402). The page asks for the same rate; the engine's encoder differs.
  test.skip(
    test.info().project.name.startsWith('webkit') && process.platform === 'linux',
    'GStreamer’s Opus encoder is a little larger than Safari’s',
  );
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

test('while it is made smaller: Making It Smaller, the percent, Send the Original, which sends it as it is (artboard 9)', async ({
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
  const original = page.getByRole('button', { name: 'Send the Original of Part 1' });
  await expect(original).toBeVisible();
  await expect(original.locator('svg')).toHaveCount(1);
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
  const box = await original.boundingBox();
  const rowBox = await row.boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(rowBox.x + rowBox.width);
  await original.click();
  await expect(row.locator('[data-doing]')).toHaveText('Uploading');
  await expect(original).toHaveCount(0);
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
  const dir = mkdtempSync(join(tmpdir(), 'fvsq-'));
  const path = join(dir, 'lecture.wav');
  // 48 kHz stereo 32-bit float, as a recording program exports it: 120 MB is 5 min 28 s of sound, so the test
  // reads a file over 100 MB while the worker encodes as little as it can.
  const head = wav(0, { rate: 48000 });
  const size = 120 * 1024 * 1024;
  head.writeUInt32LE(size - 8, 4);
  head.writeUInt16LE(3, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(48000 * 8, 28);
  head.writeUInt16LE(8, 32);
  head.writeUInt16LE(32, 34);
  head.writeUInt32LE(size - 44, 40);
  const fd = openSync(path, 'w');
  writeSync(fd, head);
  ftruncateSync(fd, size); // silence
  closeSync(fd);
  await start(page, { hold: true });
  await choose(page, path);
  await expect(page.locator('.sp-rec-uploading [data-doing]')).toHaveText('Uploading', { timeout: 20000 });
  await expect(page.locator('.sp-rec-uploading')).toContainText('lecture.wav · 120 MB');
  await expect(page.getByText('That File Is Too Big')).toHaveCount(0);
  const [up] = await added(page);
  expect(up.mime).toBe('audio/webm');
  expect(up.size).toBeLessThan(5 * 1024 * 1024);
  expect(Math.round(up.ms / 1000)).toBe(328); // (120 MB - 44) / 384,000 bytes a second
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

test('a take goes up exactly as recorded, MP4 with AAC where the browser records it', async ({ page }) => {
  test.skip(test.info().project.name.startsWith('webkit'), 'WebKit has no fake microphone here');
  await start(page);
  const recorded = await page.evaluate(() => window.AudioRecorder.support());
  test.skip(!recorded.record, 'this browser does not record');
  await page.getByRole('button', { name: 'Record Here' }).click();
  await page.getByRole('button', { name: 'Start Recording' }).click();
  await expect(page.getByRole('button', { name: 'Stop and save this part' })).toBeVisible({ timeout: 10000 });
  await page.waitForTimeout(2500);
  await page.getByRole('button', { name: 'Stop and save this part' }).click();
  await expect(page.getByRole('button', { name: 'Keep This Part' })).toBeEnabled();
  await page.getByRole('button', { name: 'Keep This Part' }).click();
  await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
  const [up] = await added(page);
  expect(up.mime.split(';')[0]).toBe(recorded.mime.split(';')[0].replace('video/', 'audio/'));
  const parts = await page.evaluate(async () => {
    const list = await window.RecData.list();
    const rec = await window.RecData.load(list.find(r => r.summary.parts)?.assessmentId);
    return rec.parts.map(p => p.mime);
  });
  expect(parts[0]).toBe(up.mime); // the recorder's own type, never re-encoded
});

test('with the flag off nothing a student sees changes, and the squeeze worker is never started', async ({ page }) => {
  const asked = [];
  page.on('request', r => /audio-squeeze-worker/.test(r.url()) && asked.push(r.url()));
  await start(page, { flag: false });
  await expect(page.locator('input[data-rec-file], .sp-rec-uploading')).toHaveCount(0);
  expect(asked).toEqual([]);
});
