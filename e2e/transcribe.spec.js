import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';
import { resolve } from 'path';

/* The on-device transcript engine (shared/transcribe.js; slice A10 of
   docs/plans/audio-submissions-plan.md) on the student page, against the
   built site with the live Content-Security-Policy (scripts/e2e-server.mjs).

   CI cannot hold the 77 MB model, so the worker file is answered by a
   stand-in that replies like shared/transcribe-worker.js. What is real: the
   page's policy, a same-origin worker under worker-src 'self', the sample
   recording decoded in the browser, the cut to kept ranges, the timeline,
   progress, cancel, and every request staying on this site. The real model
   was run by hand (the pull request has the words and times). */

const pin = JSON.parse(readFileSync(resolve(__dirname, '../scripts/transcribe-model.json'), 'utf-8'));
const SAMPLE = '/assets/sample-audio/part-1.wav';
const SAMPLE_MS = 11752; // 188,045 samples at 16 kHz

const STAND_IN = `
self.onmessage = async e => {
  const m = e.data;
  if (m.type === 'prepare') {
    const total = m.files.reduce((s, f) => s + f.bytes, 0) + m.wasm.bytes;
    self.postMessage({ type: 'model', loaded: 0, total });
    await new Promise(r => setTimeout(r, self.SLOW ? 400 : 20));
    self.postMessage({ type: 'model', loaded: total, total });
    self.postMessage({ type: 'ready' });
  } else if (m.type === 'segment') {
    if (m.lang === 'xx') return self.postMessage({ type: 'error', id: m.id, code: 'device', message: 'RangeError: Array buffer allocation failed' });
    await new Promise(r => setTimeout(r, m.lang === 'slow' ? 5000 : 10));
    self.postMessage({ type: 'chunks', id: m.id, chunks: [
      { s: 0, e: 2, text: ' ' + m.audio.length + ' samples in ' + m.lang + '. ' },
      { s: 1.5, e: 3, text: ' [BLANK_AUDIO] ' },
    ] });
  }
};`;

async function open(page, { model = true } = {}) {
  const outside = [];
  const csp = [];
  page.on('request', r => {
    const u = new URL(r.url());
    if (u.protocol !== 'blob:' && u.protocol !== 'data:' && u.hostname !== 'localhost') outside.push(r.url());
  });
  page.on('console', m => {
    if (/Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text());
  });
  await page.route('**/shared/transcribe-worker.js', r =>
    r.fulfill({ status: 200, contentType: 'text/javascript', body: STAND_IN }),
  );
  await page.route('**/models/transcribe/**/manifest.json', r =>
    model
      ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pin) })
      : r.fulfill({ status: 404, body: '' }),
  );
  await page.goto('/s/');
  // Nothing on the page loads the engine yet (the screens arrive with the recordings flag).
  expect(await page.evaluate(() => typeof window.Transcriber)).toBe('undefined');
  await page.addScriptTag({ url: '/shared/transcribe.js' });
  return { outside, csp };
}

const run = (page, parts, opts = {}) =>
  page.evaluate(
    async ({ parts, opts }) => {
      const seen = [];
      try {
        const t = await Transcriber.run(parts, { ...opts, onProgress: p => seen.push(p.label) });
        return { t, seen };
      } catch (e) {
        return { code: e.code, message: e.message, seen };
      }
    },
    { parts, opts },
  );

test('writes out the sample recording on its timeline, under the live policy, asking only this site', async ({
  page,
}) => {
  const { outside, csp } = await open(page);
  const parts = [
    { id: 'p1', name: '', url: SAMPLE, ms: SAMPLE_MS },
    // The second part keeps 2 s to 5 s: its words sit at 11.752 s + 0 on the whole recording.
    { id: 'p2', name: 'Two', url: SAMPLE, ms: SAMPLE_MS, keep: [[2000, 5000]] },
  ];
  const { t, seen } = await run(page, parts, { lang: 'fr', title: 'Interview' });
  expect(seen[0]).toMatch(/^Getting Ready · \d+ MB · First Time Only$/);
  expect(seen.slice(-2)).toEqual(['Writing Out Interview · Part 1 of 2', 'Writing Out Interview · Part 2 of 2']);
  expect(t.by).toBe('students');
  expect(t.lang).toBe('fr');
  // The whole first part, and only the kept 3 s of the second, decoded at 16 kHz; the blank marker is dropped.
  expect(t.lines).toHaveLength(2);
  expect(t.lines[0]).toMatchObject({ at: 0, part: 'p1' });
  expect(Number(t.lines[0].text.split(' ')[0])).toBeGreaterThan(187000);
  expect(t.lines[1]).toEqual({ at: SAMPLE_MS, part: 'p2', text: '48000 samples in fr.' });
  expect(await page.evaluate(() => Transcriber.ready())).toBe(true);
  expect(outside).toEqual([]);
  expect(csp).toEqual([]);
});

test('a build without the model, and a device that runs out of memory, each get a plain sentence', async ({ page }) => {
  await open(page, { model: false });
  let out = await run(page, [{ id: 'p1', url: SAMPLE, ms: SAMPLE_MS }]);
  expect(out).toMatchObject({ code: 'not-available', message: "Transcripts aren't available yet." });
  await page.unroute('**/models/transcribe/**/manifest.json');
  await page.route('**/models/transcribe/**/manifest.json', r =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pin) }),
  );
  out = await run(page, [{ id: 'p1', url: SAMPLE, ms: SAMPLE_MS }], { lang: 'xx' });
  expect(out).toMatchObject({ code: 'device', message: "We can't make a transcript on this device." });
  // The page is still there and can try again.
  out = await run(page, [{ id: 'p1', url: SAMPLE, ms: SAMPLE_MS }]);
  expect(out.t.lines).toHaveLength(1);
});

test('cancel stops a run at once, even on a slowed phone', async ({ page, browserName }) => {
  await open(page);
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  const result = await page.evaluate(async sample => {
    const started = performance.now();
    const running = Transcriber.run([{ id: 'p1', url: sample, ms: 11752 }], { lang: 'slow' }).catch(e => e.code);
    await new Promise(r => setTimeout(r, 1500));
    const asked = performance.now();
    Transcriber.cancel();
    const code = await running;
    return { code, stoppedIn: performance.now() - asked, ran: asked - started };
  }, SAMPLE);
  expect(result.code).toBe('cancelled');
  expect(result.stoppedIn).toBeLessThan(200);
});

test('a recording held as a Blob is written out; a blob: address is refused by the policy and said plainly', async ({
  page,
}) => {
  await open(page);
  const out = await page.evaluate(async sample => {
    const blob = await (await fetch(sample)).blob();
    const fromBlob = await Transcriber.run([{ id: 'b', blob, ms: 11752, keep: [[0, 1000]] }]);
    const url = URL.createObjectURL(blob);
    const fromUrl = await Transcriber.run([{ id: 'u', url, ms: 11752 }]).catch(e => e.code);
    return { fromBlob, fromUrl };
  }, SAMPLE);
  expect(out.fromBlob.lines).toEqual([{ at: 0, part: 'b', text: '16000 samples in en.' }]);
  expect(out.fromUrl).toBe('audio');
});
