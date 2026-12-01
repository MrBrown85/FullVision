import { test, expect } from '@playwright/test';

test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } });

/** In the page: a WAV of `sec` seconds of a varying tone, as a File. */
const makeWav = ({ sec, rate = 44100, ch = 2 }) => {
  const n = sec * rate;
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
  const body = new Int16Array(n * ch);
  for (let i = 0; i < n; i++)
    for (let c = 0; c < ch; c++)
      body[i * ch + c] = Math.round(9000 * Math.sin((2 * Math.PI * (200 + 100 * Math.sin(i / rate)) * i) / rate));
  return new File([head.buffer, body], 'talk.wav', { type: 'audio/wav' });
};

test('explore', async ({ page }) => {
  page.on('console', m => console.log('console:', m.text()));
  await page.goto('/s/');
  await page.evaluate(`window.makeWav = ${makeWav.toString()}`);
  const r = await page.evaluate(async () => {
    const out = {};
    for (const forceWasm of [false, true]) {
      const t0 = performance.now();
      const f = makeWav({ sec: 30 });
      const res = await AudioSqueeze.squeeze(f, { forceWasm });
      const head = new Uint8Array(await res.blob.slice(0, 64).arrayBuffer());
      const a = new Audio(URL.createObjectURL(res.blob));
      await new Promise((ok, no) => ((a.onloadedmetadata = ok), (a.onerror = () => no(a.error && a.error.message))));
      await a.play();
      await new Promise(r => setTimeout(r, 600));
      out[forceWasm ? 'wasm' : 'default'] = {
        enc: res.encoder,
        ms: res.ms,
        inB: res.bytesIn,
        outB: res.bytesOut,
        dur: a.duration,
        t: a.currentTime,
        took: performance.now() - t0,
        can: a.canPlayType('audio/webm; codecs=opus'),
        head: head.length,
      };
    }
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
});
