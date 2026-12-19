import { test, expect } from '@playwright/test';
import { chromiumArgs } from './chromium-args.js';
import { mkdtempSync, openSync, writeSync, ftruncateSync, closeSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { wav, start, choose, added } from './audio-squeeze-helpers.js';

/* Squeezing on a phone or tablet (slice A12; the review's rule): a device that does not say its memory, as every
   iPhone and iPad, never decodes a compressed file or take whole. A WAV or AIFF is still squeezed a slice at a time;
   an MP3, M4A, AAC, Ogg or FLAC, and an AAC take, go up exactly as they are, with flat bars and nothing calling
   decodeAudioData; over 100 MB a sound file says to send it from a computer. Also: a WAV over 3 hours is refused
   from its header, on any device. Chromium and WebKit; Demo Mode, the live pages' policy. */

test.use({
  launchOptions: { args: chromiumArgs(['--autoplay-policy=no-user-gesture-required']) },
  permissions: ['microphone'],
  viewport: { width: 390, height: 844 },
  hasTouch: true,
});

const PHONE = { memory: null };

/** Counts every decodeAudioData call the page makes. */
const countDecodes = page =>
  page.addInitScript(() => {
    window.__decodes = 0;
    for (const C of [window.BaseAudioContext, window.AudioContext, window.OfflineAudioContext].filter(Boolean)) {
      const own = Object.getOwnPropertyDescriptor(C.prototype, 'decodeAudioData');
      if (!own) continue;
      const decode = own.value;
      C.prototype.decodeAudioData = function () {
        window.__decodes++;
        return decode.apply(this, arguments);
      };
    }
  });

/** In the page: a short Opus-in-WebM file, made by the squeeze itself; its bytes as base64. */
async function webmBytes(page) {
  const b64 = await page.evaluate(async () => {
    const n = 16000 * 4;
    const head = new DataView(new ArrayBuffer(44));
    const put = (at, s) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
    put(0, 'RIFF');
    head.setUint32(4, 36 + n * 2, true);
    put(8, 'WAVEfmt ');
    head.setUint32(16, 16, true);
    head.setUint16(20, 1, true);
    head.setUint16(22, 1, true);
    head.setUint32(24, 16000, true);
    head.setUint32(28, 32000, true);
    head.setUint16(32, 2, true);
    head.setUint16(34, 16, true);
    put(36, 'data');
    head.setUint32(40, n * 2, true);
    const body = Int16Array.from({ length: n }, (_, i) => Math.round(8000 * Math.sin(i / 9)));
    const res = await AudioSqueeze.squeeze(new File([head.buffer, body], 'x.wav'), { always: true });
    const bytes = new Uint8Array(await res.blob.arrayBuffer());
    let bin = '';
    bytes.forEach(b => (bin += String.fromCharCode(b)));
    return btoa(bin);
  });
  return Buffer.from(b64, 'base64');
}

test('on a phone a compressed file goes up exactly as it is, flat bars, never decoded whole; a WAV is still squeezed', async ({
  page,
}) => {
  await countDecodes(page);
  await start(page, PHONE);
  expect(await page.evaluate(() => AudioSqueeze.small())).toBe(true);
  const file = await webmBytes(page);
  const before = await page.evaluate(() => window.__decodes);
  await choose(page, { name: 'voice-memo.webm', mimeType: 'audio/webm', buffer: file });
  await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
  expect(await added(page)).toEqual([{ mime: 'audio/webm', size: file.length, ms: expect.any(Number), peaks: 48 }]);
  expect((await added(page))[0].ms).toBeGreaterThan(3900);
  expect(await page.evaluate(() => window.__decodes)).toBe(before);
  const sound = wav(5);
  await choose(page, { name: 'take.wav', mimeType: 'audio/wav', buffer: sound });
  await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(2);
  const second = (await added(page))[1];
  expect(second.mime).toBe('audio/webm');
  expect(second.size).toBeLessThan(sound.length / 10);
  expect(await page.evaluate(() => window.__decodes)).toBe(before); // the stream path decodes nothing whole either
});

test('on a phone a compressed file over 100 MB says to send it from a computer', async ({ page }) => {
  await start(page, PHONE);
  const small = await webmBytes(page);
  const dir = mkdtempSync(join(tmpdir(), 'fvsq-'));
  const path = join(dir, 'concert.webm');
  writeFileSync(path, small);
  const fd = openSync(path, 'r+');
  ftruncateSync(fd, 101 * 1024 * 1024); // the sound's own head, then 101 MB in all
  closeSync(fd);
  await choose(page, path);
  const note = page.getByRole('alert').filter({ hasText: 'Send This One From a Computer' });
  await expect(note).toContainText(
    'This one is too long to send from a phone. Send it from a computer, or send a shorter part.',
  );
  await expect(note.getByText('Choose Another File')).toBeVisible();
  expect(await added(page)).toEqual([]);
});

test('a WAV longer than 3 hours is refused from its header, before any squeezing', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'fvsq-'));
  const path = join(dir, 'all-day.wav');
  const head = wav(0, { rate: 1000, bits: 8 });
  const bytes = 1000 * (3 * 3600 + 60); // 3 h 1 min at 1 kHz, 8-bit mono
  head.writeUInt32LE(36 + bytes, 4);
  head.writeUInt32LE(bytes, 40);
  const fd = openSync(path, 'w');
  writeSync(fd, head);
  ftruncateSync(fd, 44 + bytes);
  closeSync(fd);
  const asked = [];
  page.on('request', r => /audio-squeeze-worker/.test(r.url()) && asked.push(r.url()));
  await start(page);
  await choose(page, path);
  const note = page.getByRole('alert').filter({ hasText: 'That Recording Is Too Long' });
  await expect(note).toContainText('One part can be up to 3 hours. Send it in shorter parts.');
  expect(await added(page)).toEqual([]);
  expect(asked).toEqual([]);
});

/** Records about two seconds from a stand-in microphone (an oscillator), and keeps the take. */
async function recordTake(page) {
  await page.getByRole('button', { name: 'Record Here' }).click();
  await page.getByRole('button', { name: 'Start Recording' }).click();
  await expect(page.getByRole('button', { name: 'Stop and save this part' })).toBeVisible({ timeout: 10000 });
  await page.waitForTimeout(2500);
  await page.getByRole('button', { name: 'Stop and save this part' }).click();
  await expect(page.getByRole('button', { name: 'Keep This Part' })).toBeEnabled();
  const take = await page.evaluate(() => window.AudioRecorder.support().mime);
  await page.getByRole('button', { name: 'Keep This Part' }).click();
  await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
  return take;
}

/** A stand-in microphone: breathy sound (noise over a tone), like a voice, which AAC spends its bit rate on. */
const synthMic = page =>
  page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      const dest = ctx.createMediaStreamDestination();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = 0.3 * (Math.random() - 0.5) + 0.3 * Math.sin(i / 20);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(dest);
      src.start();
      return dest.stream;
    };
  });

/* An older iPhone records MP4 with AAC: Safari's MediaRecorder took WebM and Ogg only from 18.4. Here WebKit is
   told it cannot record those, so its own recorder makes a real MP4 take, as an older iPhone would. Every device now
   records MP4 with AAC first where it can (docs/decisions/2026-12-19-recordings-are-mp4.md). */
const olderIphone = page =>
  page.addInitScript(() => {
    const can = MediaRecorder.isTypeSupported.bind(MediaRecorder);
    MediaRecorder.isTypeSupported = t => !/webm|ogg/i.test(t) && can(t);
  });
const mp4Only = async page => {
  const mime = await page.evaluate(() => window.AudioRecorder.support().mime || '');
  test.skip(!/mp4|aac/.test(mime), 'this browser records ' + (mime || 'nothing') + ', not an MP4 take');
};

test('an MP4 take on a phone goes up exactly as it was recorded', async ({ page }) => {
  await synthMic(page);
  await olderIphone(page);
  await start(page, PHONE);
  await mp4Only(page);
  const mime = await recordTake(page);
  const [up] = await added(page);
  expect(up.mime.split(';')[0]).toBe(mime.split(';')[0]);
  expect(up.mime).toMatch(/mp4|aac/);
});

test('an MP4 take on a larger device also goes up exactly as it was recorded', async ({ page }) => {
  await synthMic(page);
  await olderIphone(page);
  await start(page, { memory: 8 });
  await mp4Only(page);
  const mime = await recordTake(page);
  const [up] = await added(page);
  expect(up.mime.split(';')[0]).toBe(mime.split(';')[0]);
});
