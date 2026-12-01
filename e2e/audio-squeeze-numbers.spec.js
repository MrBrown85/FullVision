import { test, expect } from '@playwright/test';
import { execSync } from 'child_process';
import { readFileSync } from 'fs';

/* Time, size and memory on the machine it runs on, for the pull request (slice A12). Local only:
   FV_SQUEEZE_NUMBERS=1, and FV_SQUEEZE_MP3=<path to an MP3> for the MP3 row. */
test.skip(!process.env.FV_SQUEEZE_NUMBERS, 'local measurement only');

async function renderers(browser) {
  const cdp = await browser.newBrowserCDPSession();
  return async () => {
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
    const pids = processInfo.filter(p => p.type === 'renderer').map(p => p.id);
    const out = execSync('ps -o rss= -p ' + pids.join(','), { encoding: 'utf8' });
    return (
      out
        .trim()
        .split(/\s+/)
        .reduce((a, b) => a + Number(b), 0) / 1024
    );
  };
}

/** A WAV of `minutes` at 44.1 kHz stereo 16-bit, from one 10 s slice repeated (the page never holds it). */
const bigWav = minutes => {
  const rate = 44100,
    ch = 2,
    sliceSec = 10;
  const slice = new Int16Array(rate * ch * sliceSec);
  for (let i = 0; i < rate * sliceSec; i++) {
    const t = i / rate;
    slice[i * 2] = slice[i * 2 + 1] = Math.round(
      7000 * Math.sin(2 * Math.PI * (180 + 60 * Math.sin(t * 3)) * t) * (0.3 + 0.7 * Math.abs(Math.sin(t * 1.7))),
    );
  }
  const reps = (minutes * 60) / sliceSec;
  const n = rate * sliceSec * reps;
  const head = new DataView(new ArrayBuffer(44));
  const put = (at, s) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  put(0, 'RIFF');
  head.setUint32(4, 36 + n * ch * 2, true);
  put(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, ch, true);
  head.setUint32(24, rate, true);
  head.setUint32(28, rate * ch * 2, true);
  head.setUint16(32, ch * 2, true);
  head.setUint16(34, 16, true);
  put(36, 'data');
  head.setUint32(40, n * ch * 2, true);
  const one = new Blob([slice]);
  return new File([head.buffer, ...Array(reps).fill(one)], minutes + '-min.wav', { type: 'audio/wav' });
};

async function measure(page, browser, make, forceWasm) {
  const rss = await renderers(browser);
  const base = await rss();
  let peak = base;
  const timer = setInterval(
    () =>
      rss().then(
        v => (peak = Math.max(peak, v)),
        () => {},
      ),
    200,
  );
  const r = await page.evaluate(
    async ({ make, forceWasm }) => {
      const file = await eval(make)();
      const t0 = performance.now();
      const res = await AudioSqueeze.squeeze(file, { forceWasm });
      return {
        name: file.name,
        inMB: +(file.size / 1048576).toFixed(1),
        outMB: +(res.bytesOut / 1048576).toFixed(2),
        ms: res.ms,
        encoder: res.encoder,
        seconds: +((performance.now() - t0) / 1000).toFixed(1),
      };
    },
    { make, forceWasm },
  );
  clearInterval(timer);
  return { ...r, rendererBaseMB: Math.round(base), rendererPeakMB: Math.round(peak) };
}

test('numbers', async ({ page, browser }) => {
  test.setTimeout(900000);
  await page.goto('/s/');
  await page.evaluate(`window.bigWav = ${bigWav.toString()}`);
  const rows = [];
  for (const forceWasm of [false, true]) {
    rows.push(await measure(page, browser, '() => bigWav(10)', forceWasm));
    rows.push(await measure(page, browser, '() => bigWav(60)', forceWasm));
  }
  if (process.env.FV_SQUEEZE_MP3) {
    const b64 = readFileSync(process.env.FV_SQUEEZE_MP3).toString('base64');
    await page.evaluate(b64 => {
      const s = atob(b64);
      const u = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      window.mp3 = new File([u], 'ten-min.mp3', { type: 'audio/mpeg' });
    }, b64);
    for (const forceWasm of [false, true]) rows.push(await measure(page, browser, '() => window.mp3', forceWasm));
  }
  console.log(JSON.stringify(rows, null, 1));
  expect(rows.length).toBeGreaterThan(0);
});
