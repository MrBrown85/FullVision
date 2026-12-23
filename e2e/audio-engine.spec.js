/**
 * The audio engine (docs/plans/audio-submissions-plan.md, slice A1) on a real
 * page: the student page, served with the live site's CSP (media-src 'self'
 * blob:), before any card signs in. Chromium's fake microphone plays a beep.
 *
 * - AudioRecorder records 3 s into a playable file of about that length.
 * - A reload mid-recording loses at most the last piece: recover(key) gives
 *   back what was saved, and discard(key) clears it.
 * - AudioPlayer plays two files' kept ranges as one timeline: seek across
 *   the boundary, 2×, a loop, a skipped silence, a preview that goes back,
 *   and a playhead that moves at constant speed.
 * Everything again at 4× slowed CPU. Test audio is WAV made in the page
 * (GitHub's Chromium plays no AAC or MP3).
 */
import { test, expect } from '@playwright/test';
import { chromiumArgs } from './chromium-args.js';

test.use({
  launchOptions: {
    args: chromiumArgs([
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ]),
  },
  permissions: ['microphone'],
});

/* FV_SYNTH_MIC=1 (local only): on a Mac whose sandbox keeps Chromium's fake
   capture device from answering, getUserMedia hands back a beeping
   oscillator instead, so the recorder's own code still runs end to end.
   CI never sets it: there the fake device is the microphone. */
async function synthMic(page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const dest = ctx.createMediaStreamDestination();
      osc.frequency.value = 440;
      osc.connect(gain).connect(dest);
      osc.start();
      setInterval(() => (gain.gain.value = gain.gain.value > 0 ? 0 : 0.5), 500);
      return dest.stream;
    };
  });
}

/** Opens the page, optionally with the CPU slowed. */
async function open(page, slow) {
  if (process.env.FV_SYNTH_MIC) await synthMic(page);
  await page.goto('/s/');
  await page.waitForFunction(() => window.AudioRecorder && window.AudioPlayer && window.AudioWave);
  if (slow) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
}

/* Two WAV parts made in the page, as object URLs:
   A: 4 s of tone. B: 2 s tone, 3 s silence, 2 s tone (7 s).
   Segments: A kept 500–3500 (3 s), then B whole (7 s): 10 s in all. */
async function makePlayer(page) {
  await page.evaluate(() => {
    const rate = 16000;
    const make = pattern => {
      const length = pattern.reduce((n, p) => n + p[0], 0) * rate;
      const data = new Float32Array(length);
      let at = 0;
      pattern.forEach(([secs, loud]) => {
        for (let i = 0; i < secs * rate; i++, at++)
          data[at] = loud ? 0.5 * Math.sin((2 * Math.PI * 440 * at) / rate) : 0;
      });
      return AudioPeaks.wav({ sampleRate: rate, length, numberOfChannels: 1, getChannelData: () => data });
    };
    const urls = {
      a: URL.createObjectURL(make([[4, true]])),
      b: URL.createObjectURL(
        make([
          [2, true],
          [3, false],
          [2, true],
        ]),
      ),
    };
    const parts = [
      { id: 'a', mime: 'audio/wav' },
      { id: 'b', mime: 'audio/wav' },
    ];
    const segments = [
      { part: parts[0], from: 500, to: 3500, offset: 0 },
      { part: parts[1], from: 0, to: 7000, offset: 3000 },
    ];
    const p = AudioPlayer.create({ segments, urlOf: part => Promise.resolve(urls[part.id]) });
    window.__p = p;
    window.__log = { times: [], parts: [], ends: 0, errors: [] };
    p.on('time', t => window.__log.times.push([performance.now(), t]));
    p.on('part', i => window.__log.parts.push(i));
    p.on('end', () => window.__log.ends++);
    p.on('error', e => window.__log.errors.push(e.code));
  });
}

const now = page => page.evaluate(() => window.__p.time());
const wait = (page, ms) => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);

async function recordsThreeSeconds(page) {
  const out = await page.evaluate(async () => {
    const levels = [];
    const rec = await AudioRecorder.start({ key: 'e2e-3s', onLevel: l => levels.push(l) });
    await new Promise(r => setTimeout(r, 3000));
    const res = await rec.stop();
    const peaks = await AudioPeaks.fromBlob(res.blob);
    const url = URL.createObjectURL(res.blob);
    const el = new Audio();
    const playable = await new Promise(resolve => {
      el.onloadedmetadata = () => resolve(true);
      el.onerror = () => resolve(false);
      el.src = url;
    });
    await AudioRecorder.discard('e2e-3s');
    return {
      mime: res.mime,
      size: res.blob.size,
      ms: res.ms,
      decodedMs: peaks.ms,
      bars: peaks.peaks.length,
      loud: peaks.peaks.filter(p => p > 10).length,
      levels: levels.length,
      maxLevel: Math.max(...levels),
      playable,
      state: rec.state,
    };
  });
  expect(out.mime).toMatch(/^(audio\/mp4;codecs=mp4a\.40\.2|audio\/webm;codecs=opus)$/); // MP4 where the browser records it
  expect(out.size).toBeGreaterThan(1000);
  expect(out.ms).toBeGreaterThan(2700);
  expect(out.ms).toBeLessThan(4000);
  expect(Math.abs(out.decodedMs - out.ms)).toBeLessThan(800);
  expect(out.bars).toBe(400);
  expect(out.loud).toBeGreaterThan(5);
  // About 15 levels a second, and the fake microphone's beep is heard.
  expect(out.levels).toBeGreaterThan(20);
  expect(out.maxLevel).toBeGreaterThan(0.05);
  expect(out.playable).toBe(true);
  expect(out.state).toBe('stopped');
}

async function recoversAfterReload(page) {
  await page.evaluate(async () => {
    await AudioRecorder.start({ key: 'e2e-crash' });
    await new Promise(r => setTimeout(r, 7000));
  });
  // The tab goes away mid-recording, with no stop().
  await page.reload();
  await page.waitForFunction(() => window.AudioRecorder);
  const got = await page.evaluate(async () => {
    const keys = await AudioRecorder.pending();
    const r = await AudioRecorder.recover('e2e-crash');
    const peaks = r && (await AudioPeaks.fromBlob(r.blob));
    await AudioRecorder.discard('e2e-crash');
    const after = await AudioRecorder.recover('e2e-crash');
    return { keys, ms: r && r.ms, size: r && r.blob.size, decodedMs: peaks && peaks.ms, after };
  });
  expect(got.keys).toContain('e2e-crash');
  // Pieces every 3 s: at least the first two were saved.
  expect(got.ms).toBeGreaterThanOrEqual(5500);
  expect(got.size).toBeGreaterThan(1000);
  expect(got.decodedMs).toBeGreaterThan(5000);
  expect(got.after).toBeNull();
}

async function playsOneTimeline(page) {
  await makePlayer(page);
  expect(await page.evaluate(() => window.__p.duration())).toBe(10000);
  await page.evaluate(() => window.__p.play());
  await wait(page, 1000);
  const t1 = await now(page);
  expect(t1).toBeGreaterThan(600);
  expect(t1).toBeLessThan(1500);

  // The playhead moves at constant speed: time events come often, never go
  // back, and never jump while nothing seeks.
  const steps = await page.evaluate(() => {
    const ts = window.__log.times.slice(-20);
    return ts.slice(1).map((x, i) => x[1] - ts[i][1]);
  });
  expect(steps.length).toBeGreaterThan(10);
  expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...steps)).toBeLessThan(250);

  // Seek to just before the boundary: it plays into part B.
  await page.evaluate(() => window.__p.seek(2700));
  await page.waitForFunction(() => window.__log.parts.includes(1) && window.__p.time() > 3200, null, { timeout: 5000 });
  expect(await page.evaluate(() => window.__log.errors)).toEqual([]);

  // 2×: about two seconds of recording in one second.
  await page.evaluate(() => window.__p.rate(2));
  const a = await now(page);
  await wait(page, 1000);
  const b = await now(page);
  expect(b - a).toBeGreaterThan(1500);
  expect(b - a).toBeLessThan(2600);
  await page.evaluate(() => window.__p.rate(1));
}

async function loopsSkipsAndPreviews(page) {
  // Loop 1–2 s: after 2.5 s of playing it is still inside the loop.
  await page.evaluate(() => {
    window.__p.loop(1000, 2000);
    window.__p.seek(1000);
    return window.__p.play();
  });
  await wait(page, 2500);
  const inLoop = await now(page);
  expect(inLoop).toBeGreaterThanOrEqual(1000);
  expect(inLoop).toBeLessThan(2300);
  await page.evaluate(() => window.__p.loop(null));

  // Skip Silence: B's silence (file 2–5 s, timeline 5–8 s) is jumped.
  await page.evaluate(() => {
    window.__p.skipSilence(true, { b: [[2000, 5000]] });
    window.__p.seek(4600);
  });
  await wait(page, 1200);
  expect(await now(page)).toBeGreaterThan(7500);
  await page.evaluate(() => window.__p.skipSilence(false));

  // A preview plays its range, then goes back to where it was, paused.
  await page.evaluate(() => {
    window.__p.pause();
    window.__p.seek(500);
    window.__p.preview(3000, 3600);
  });
  await page.waitForFunction(() => !window.__p.playing(), null, { timeout: 5000 });
  expect(Math.abs((await now(page)) - 500)).toBeLessThan(50);

  // To the end: one end event, and the time is the whole length.
  await page.evaluate(() => {
    window.__p.seek(9500);
    return window.__p.play();
  });
  await page.waitForFunction(() => window.__log.ends === 1, null, { timeout: 5000 });
  expect(await now(page)).toBe(10000);
  expect(await page.evaluate(() => window.__log.errors)).toEqual([]);
  await page.evaluate(() => window.__p.destroy());
}

for (const slow of [false, true]) {
  const name = slow ? ' at 4× slowed CPU' : '';
  test.describe('audio engine' + name, () => {
    test('records 3 s into a playable file of that length' + name, async ({ page }) => {
      await open(page, slow);
      await recordsThreeSeconds(page);
    });

    test('gives back what was saved after a reload mid-recording' + name, async ({ page }) => {
      test.setTimeout(45_000);
      await open(page, slow);
      await recoversAfterReload(page);
    });

    test('plays two parts as one timeline' + name, async ({ page }) => {
      await open(page, slow);
      await playsOneTimeline(page);
      await loopsSkipsAndPreviews(page);
    });
  });
}

/* A part the device cannot play by type (as Opus on an older Safari) is
   decoded and played as a WAV. Here the type is one no browser plays and
   the bytes are WAV, so Chromium takes the same road. */
test('decodes a part the device cannot play and plays it as a WAV', async ({ page }) => {
  await open(page, false);
  const got = await page.evaluate(async () => {
    const d = new Float32Array(32000).map((_, i) => 0.4 * Math.sin(i / 5));
    const wav = AudioPeaks.wav({ sampleRate: 16000, length: d.length, numberOfChannels: 1, getChannelData: () => d });
    const blob = new Blob([wav], { type: 'audio/x-fv-unplayable' });
    const part = { id: 'x', mime: 'audio/x-fv-unplayable' };
    const p = AudioPlayer.create({ segments: [{ part, from: 0, to: 2000, offset: 0 }], urlOf: () => blob });
    const errors = [];
    p.on('error', e => errors.push(e.code));
    await p.play();
    await new Promise(r => setTimeout(r, 700));
    const t = p.time();
    p.destroy();
    return { canPlay: AudioOutput.canPlay(part.mime), t, errors };
  });
  expect(got.canPlay).toBe(false);
  expect(got.errors).toEqual([]);
  expect(got.t).toBeGreaterThan(300);
});

test('the waveform draws bars, the playhead, boundaries, a loop and named pins', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('fv-build-recordings', '0'));
  await open(page, false);
  // The engine draws nothing by itself: with the recordings flag off on the device, as here, the page shows no waveform.
  expect(await page.evaluate(() => BuildFlags.on('recordings'))).toBe(false);
  await expect(page.locator('.aw')).toHaveCount(0);
  const got = await page.evaluate(() => {
    const box = document.createElement('div');
    box.style.width = '400px';
    document.body.appendChild(box);
    box.innerHTML = AudioWave.html([10, 50, 100, 0], { height: 120 });
    AudioWave.paint(box, {
      played: 0.5,
      boundaries: [0.75],
      loop: [0.25, 0.5],
      pins: [{ id: 'c1', at: 0.25, label: '0:12 · Communicating', name: 'Comment at 0:12, Communicating' }],
      trimmed: [[0, 0.25]],
    });
    const w = box.querySelector('.aw');
    const cs = sel => getComputedStyle(box.querySelector(sel));
    const pin = box.querySelector('.aw-pin');
    return {
      height: w.getBoundingClientRect().height,
      bars: box.querySelectorAll('.aw-ahead .aw-bar').length,
      gap: getComputedStyle(box.querySelector('.aw-ahead')).columnGap,
      radius: cs('.aw-bar').borderTopLeftRadius,
      played: cs('.aw-played .aw-bar:nth-child(2)').backgroundColor,
      ahead: cs('.aw-ahead .aw-bar:nth-child(4)').backgroundColor,
      cut: cs('.aw-ahead .aw-bar:nth-child(1)').backgroundColor,
      headLeft: box.querySelector('.aw-head').getBoundingClientRect().left - w.getBoundingClientRect().left,
      boundary: cs('.aw-boundary').borderLeftStyle,
      loopEdge: cs('.aw-loop').borderLeftColor,
      pinTag: pin.tagName,
      pinName: pin.getAttribute('aria-label'),
      pinHeight: pin.getBoundingClientRect().height,
      pinFont: cs('.aw-pin').fontSize + ' ' + cs('.aw-pin').fontWeight,
    };
  });
  expect(got.height).toBe(120);
  expect(got.bars).toBe(4);
  expect(got.gap).toBe('2px');
  expect(got.radius).toBe('2px');
  expect(got.played).toBe('rgb(0, 102, 204)');
  expect(got.ahead).toBe('rgb(185, 211, 240)');
  expect(got.cut).toBe('rgb(209, 209, 214)');
  expect(Math.abs(got.headLeft - 199)).toBeLessThan(2);
  expect(got.boundary).toBe('dashed');
  expect(got.loopEdge).toBe('rgb(192, 122, 0)');
  expect(got.pinTag).toBe('BUTTON');
  expect(got.pinName).toBe('Comment at 0:12, Communicating');
  expect(got.pinHeight).toBe(24);
  expect(got.pinFont).toBe('12px 700');
});
