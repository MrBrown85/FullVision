import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { runInNewContext } from 'vm';

/* What keeps AudioSqueeze (slice A12) from losing or stalling a student's work on a phone, in Chromium and WebKit,
   against the built site with the live pages' policy: one squeeze at a time across the page; a worker that goes
   quiet is given up; a part too long for a small device to decode for playing is refused with a sentence and never
   decoded whole; and the worker's own policy (from netlify.toml) is what lets it compile libopus. */

/** The worker's policy as netlify.toml sets it. */
const WORKER_CSP = (() => {
  const text = readFileSync(resolve(__dirname, '../netlify.toml'), 'utf-8');
  const m =
    /for = "\/shared\/audio-squeeze-worker\.js"\n\s+\[headers\.values\]\n\s+Content-Security-Policy = "(.+)"/.exec(
      text,
    );
  return m[1].trim();
})();

/**
 * A 31-minute Opus-in-WebM part, built here in Node in well under a second rather than squeezed in the page: a
 * second of silence encoded by the app's own libopus (vendor/opus/opus.wasm), its packets repeated, written by the
 * app's own WebM writer (shared/audio-squeeze-webm.js) with the length in its head, as every squeezed part has.
 */
function longPart(minutes) {
  const ctx = { self: {} };
  runInNewContext(readFileSync(resolve(__dirname, '../shared/audio-squeeze-webm.js'), 'utf-8'), ctx);
  const mod = new WebAssembly.Module(readFileSync(resolve(__dirname, '../vendor/opus/opus.wasm')));
  const imports = {};
  WebAssembly.Module.imports(mod).forEach(i => ((imports[i.module] = imports[i.module] || {})[i.name] = () => 0));
  const ex = new WebAssembly.Instance(mod, imports).exports;
  if (ex._initialize) ex._initialize();
  const st = ex.malloc(ex.opus_encoder_get_size(1));
  ex.opus_encoder_init(st, 48000, 1, 2049);
  const pcm = ex.malloc(960 * 2);
  const out = ex.malloc(4000);
  new Uint8Array(ex.memory.buffer, pcm, 960 * 2).fill(0);
  const second = [];
  for (let k = 0; k < 50; k++) {
    const n = ex.opus_encode(st, pcm, 960, out, 4000);
    second.push(new Uint8Array(ex.memory.buffer, out, n).slice());
  }
  const pieces = [];
  const w = new ctx.self.AudioSqueezeWebm.WebmWriter(p => pieces.push(Buffer.from(p)));
  const ms = minutes * 60000;
  w.open({ preSkip: 312, inputRate: 48000, durationMs: ms });
  for (let at = 0; at < ms; at += 20) w.packet(second[(at / 20) % 50], at);
  w.end();
  return { bytes: Buffer.concat(pieces), ms };
}

const makeWav = ({ sec, rate = 16000 }) => {
  const n = Math.round(sec * rate);
  const head = new DataView(new ArrayBuffer(44));
  const put = (at, s) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  put(0, 'RIFF');
  head.setUint32(4, 36 + n * 2, true);
  put(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 1, true);
  head.setUint32(24, rate, true);
  head.setUint32(28, rate * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  put(36, 'data');
  head.setUint32(40, n * 2, true);
  const body = new Int16Array(n);
  for (let i = 0; i < Math.min(n, rate * 5); i++) body[i] = Math.round(8000 * Math.sin((2 * Math.PI * 300 * i) / rate));
  return new File([head.buffer, body], 'talk.wav', { type: 'audio/wav' });
};

/** Opens the student page; `memory` stands in for navigator.deviceMemory (undefined: a device that does not say). */
async function open(page, { memory, worker } = {}) {
  await page.addInitScript(
    gb => {
      if (gb !== null)
        Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => gb, configurable: true });
      else delete Navigator.prototype.deviceMemory;
      window.__workers = { live: 0, most: 0, made: 0 };
      const W = window.Worker;
      window.Worker = class extends W {
        constructor(...a) {
          super(...a);
          window.__workers.made++;
          window.__workers.most = Math.max(window.__workers.most, ++window.__workers.live);
        }
        terminate() {
          window.__workers.live--;
          super.terminate();
        }
      };
    },
    memory === undefined ? null : memory,
  );
  if (worker) await page.route('**/shared/audio-squeeze-worker.js', worker);
  // FV_CPU_SLOW=6: the page's CPU slowed six times (Chromium only), as on GitHub's runners.
  if (process.env.FV_CPU_SLOW && page.context().browser().browserType().name() === 'chromium')
    await (
      await page.context().newCDPSession(page)
    ).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU_SLOW) });
  await page.goto('/s/');
  await page.evaluate(`window.makeWav = ${makeWav.toString()};`);
}

/** Serves the real worker file with a policy of its own. */
const withPolicy = csp => async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, headers: { ...r.headers(), 'content-security-policy': csp } });
};

test('one squeeze at a time: three started together run one after another, never two workers at once', async ({
  page,
}) => {
  await open(page, { memory: 8 });
  const r = await page.evaluate(async () => {
    const files = [1, 2, 3].map(() => makeWav({ sec: 20, rate: 48000 }));
    const res = await Promise.all(files.map(f => AudioSqueeze.squeeze(f)));
    return { ms: res.map(x => x.ms), workers: window.__workers };
  });
  expect(r.ms).toEqual([20000, 20000, 20000]);
  expect(r.workers.made).toBe(3);
  expect(r.workers.most).toBe(1);
});

test('a worker that goes quiet is given up, and the next squeeze still runs', async ({ page }) => {
  let calls = 0;
  await open(page, {
    memory: 8,
    worker: async route => {
      if (calls++ === 0)
        return route.fulfill({ status: 200, contentType: 'text/javascript', body: 'self.onmessage = () => {};' });
      return route.continue();
    },
  });
  const r = await page.evaluate(async () => {
    const t0 = performance.now();
    const first = await AudioSqueeze.squeeze(makeWav({ sec: 3 }), { stallMs: 1500 }).then(
      () => 'done',
      e => e.code,
    );
    const waited = performance.now() - t0;
    const second = await AudioSqueeze.squeeze(makeWav({ sec: 3 })).then(x => x.ms);
    return { first, waited, second, live: window.__workers.live };
  });
  expect(r.first).toBe('stalled');
  expect(r.waited).toBeGreaterThan(1400);
  expect(r.waited).toBeLessThan(5000);
  expect(r.second).toBe(3000);
  expect(r.live).toBe(0);
});

test('a phone or tablet will not decode a part longer than 30 minutes to play it: one sentence, no whole decode', async ({
  page,
}) => {
  const part = longPart(31);
  await page.route('**/__fixture/long-part.webm', r =>
    r.fulfill({ status: 200, contentType: 'audio/webm', body: part.bytes }),
  );
  await open(page, { memory: undefined }); // a device that does not say its memory, as every iPhone and iPad
  const r = await page.evaluate(async ms => {
    const res = { blob: await (await fetch('/__fixture/long-part.webm')).blob(), ms };
    const can = HTMLMediaElement.prototype.canPlayType;
    HTMLMediaElement.prototype.canPlayType = function (t) {
      return /wav/.test(t) ? can.call(this, t) : '';
    };
    let decoded = 0;
    const decode = AudioPeaks.decode;
    AudioPeaks.decode = b => (decoded++, decode(b));
    const player = AudioPlayer.create({
      segments: [{ part: { id: 'p1', mime: 'audio/webm' }, from: 0, to: res.ms, offset: 0 }],
      urlOf: () => Promise.resolve(res.blob),
    });
    const said = new Promise(r => player.on('error', e => r(e.message)));
    const t0 = performance.now();
    Promise.resolve(player.play()).catch(() => {});
    const words = await said;
    const tookMs = performance.now() - t0;
    player.destroy();
    const short = await AudioSqueeze.squeeze(makeWav({ sec: 4 }));
    const wav = await AudioSqueeze.toWav(short.blob);
    return { small: AudioSqueeze.small(), words, decoded, shortWav: wav.size, tookMs };
  }, part.ms);
  expect(r.small).toBe(true);
  expect(r.words).toBe('This part is too long to play on this device. Play it on a computer.');
  expect(r.decoded).toBe(0);
  // Refused from the part's first bytes, not after reading or decoding it: well under a second on any runner.
  expect(r.tookMs).toBeLessThan(3000);
  expect(r.shortWav).toBeGreaterThan(4 * 32000); // a short part still plays through the fallback
});

test('the worker’s own policy from netlify.toml lets libopus compile; without wasm-unsafe-eval it cannot', async ({
  page,
}) => {
  await open(page, { memory: 8, worker: withPolicy(WORKER_CSP) });
  const ok = await page.evaluate(() =>
    AudioSqueeze.squeeze(makeWav({ sec: 3 }), { forceWasm: true }).then(
      x => x.encoder + ' ' + x.ms,
      e => e.code,
    ),
  );
  expect(ok).toBe('wasm 3000');
  await page.unroute('**/shared/audio-squeeze-worker.js');
  await page.route('**/shared/audio-squeeze-worker.js', withPolicy("default-src 'self'"));
  const blocked = await page.evaluate(() =>
    AudioSqueeze.squeeze(makeWav({ sec: 3 }), { forceWasm: true }).then(
      () => 'squeezed',
      e => e.code,
    ),
  );
  expect(blocked).toBe('failed'); // the policy is what allows it: the header is live, not decoration
});
