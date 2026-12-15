import { test, expect } from '@playwright/test';
import { chromiumArgs } from './chromium-args.js';
import { execSync } from 'child_process';

/* AudioSqueeze, the engine (docs/plans/audio-submissions-plan.md, slice A12), in Chromium and WebKit, against
   the built site with the live site's Content-Security-Policy (scripts/e2e-server.mjs): the worker is a
   same-origin file, libopus compiles in it, and nothing reaches another host.

   A WAV comes out as Opus in WebM, a fraction of its size, the right length, and plays, with the browser's own
   encoder and with libopus; a WAV over 250 MB is squeezed with the tab's memory flat (measured in Chromium);
   a device that cannot play the result gets it through the player's fallback; and the time fits with the CPU
   slowed four times. The student's screens are e2e/audio-squeeze-student.spec.js; the numbers for the pull
   request are e2e/audio-squeeze-numbers.spec.js (local only). */

test.use({ launchOptions: { args: chromiumArgs(['--autoplay-policy=no-user-gesture-required']) } });

const chromiumOnly = why => test.skip(test.info().project.name.startsWith('webkit'), why);

/** In the page: a WAV of `sec` seconds of a gliding tone, as a File. */
const makeWav = ({ sec, rate = 44100, ch = 2, name = 'talk.wav' }) => {
  const n = Math.round(sec * rate);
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
  return new File([head.buffer, body], name, { type: 'audio/wav' });
};

/**
 * In the page: plays a Blob to its end (eight times as fast) and decodes it. `played` is where the element was
 * when it ended; `decodedMs` is the sound's own length, measured, not what the file's header says.
 */
const playBlob = async blob => {
  const a = new Audio(URL.createObjectURL(blob));
  await new Promise((ok, no) => {
    a.onloadedmetadata = ok;
    a.onerror = () => no(new Error('media error ' + (a.error && a.error.code)));
  });
  a.playbackRate = 8;
  const ended = new Promise(r => (a.onended = r));
  await a.play();
  await Promise.race([ended, new Promise(r => setTimeout(r, 30000))]);
  const buf = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await blob.arrayBuffer());
  return { ended: a.ended, played: a.currentTime, decodedMs: buf.duration * 1000 };
};

async function open(page) {
  const outside = [];
  const csp = [];
  page.on('request', r => {
    const u = new URL(r.url());
    if (!['blob:', 'data:'].includes(u.protocol) && u.hostname !== 'localhost') outside.push(r.url());
  });
  page.on('console', m => /Content Security Policy|Refused to/i.test(m.text()) && csp.push(m.text()));
  // FV_CPU_SLOW=6: the page's CPU slowed six times (Chromium only), as on GitHub's runners.
  if (process.env.FV_CPU_SLOW && page.context().browser().browserType().name() === 'chromium')
    await (
      await page.context().newCDPSession(page)
    ).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU_SLOW) });
  await page.goto('/s/');
  await page.evaluate(`window.makeWav = ${makeWav.toString()}; window.playBlob = ${playBlob.toString()};`);
  return { outside, csp };
}

for (const forceWasm of [false, true]) {
  test(`a 30 s WAV becomes Opus in WebM, a fortieth of its size, 30 s long, and plays (${forceWasm ? 'libopus' : 'the browser’s encoder where it has one'})`, async ({
    page,
  }) => {
    const { outside, csp } = await open(page);
    const r = await page.evaluate(async forceWasm => {
      const file = makeWav({ sec: 30 });
      const pieces = [];
      const res = await AudioSqueeze.squeeze(file, { forceWasm, onPiece: p => pieces.push(p.length) });
      const head = new Uint8Array(await res.blob.slice(0, 64).arrayBuffer());
      const text = String.fromCharCode(...head);
      return {
        ...res,
        blob: undefined,
        ebml: head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3,
        docType: text.includes('webm'),
        pieceBytes: pieces.reduce((a, b) => a + b, 0),
        pieces: pieces.length,
        blobSize: res.blob.size,
        play: await playBlob(res.blob),
      };
    }, forceWasm);
    if (forceWasm) expect(r.encoder).toBe('wasm');
    expect(r.mime).toBe('audio/webm');
    expect(r.ebml && r.docType).toBe(true);
    expect(r.bytesIn).toBe(5292044);
    expect(r.bytesOut).toBeLessThan(r.bytesIn / 30);
    expect(r.bytesOut).toBeGreaterThan(100000); // about 32 kbps: 30 s is about 120–150 KB
    expect(r.pieceBytes).toBe(r.blobSize); // the pieces end to end are the file
    // The head, one cluster per 5 s, and one for the last frame (the encoder's look-ahead runs past 30 s).
    expect(r.pieces).toBe(1 + 6 + 1);
    expect(Math.abs(r.ms - 30000)).toBeLessThan(25);
    expect(r.peaks.length).toBe(240);
    expect(Math.max(...r.peaks)).toBe(100);
    // Played to its end, and the sound itself is 30 s: a frame of padding at most past it, never short of it.
    expect(r.play.ended).toBe(true);
    expect(r.play.decodedMs - 30000).toBeGreaterThanOrEqual(-1);
    expect(r.play.decodedMs - 30000).toBeLessThan(40);
    expect(Math.abs(r.play.played * 1000 - r.play.decodedMs)).toBeLessThan(100);
    expect(outside).toEqual([]);
    expect(csp).toEqual([]);
  });
}

test('a WAV over 250 MB is squeezed a slice at a time: the tab’s memory stays flat', async ({ page, browser }) => {
  chromiumOnly('memory is read from Chromium’s processes');
  await open(page);
  const cdp = await browser.newBrowserCDPSession();
  const rss = async () => {
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
    const pids = processInfo.filter(p => p.type === 'renderer').map(p => p.id);
    return (
      execSync('ps -o rss= -p ' + pids.join(','), { encoding: 'utf8' })
        .trim()
        .split(/\s+/)
        .reduce((a, b) => a + Number(b), 0) / 1024
    );
  };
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
  const r = await page.evaluate(async () => {
    // 11 min 40 s of 48 kHz stereo 32-bit float (as a recording program exports it), 269 MB, made of one 10 s
    // slice over and over: the page never holds it. Float stereo is the most bytes for each second of sound, so
    // the test reads a file over 250 MB while the worker encodes as little sound as it can.
    const rate = 48000;
    const slice = new Float32Array(rate * 2 * 10);
    for (let i = 0; i < rate * 10; i++)
      slice[i * 2] = slice[i * 2 + 1] = 0.25 * Math.sin((2 * Math.PI * 220 * i) / rate);
    const one = new Blob([slice]);
    const bytes = one.size * 70;
    const head = new DataView(await makeWav({ sec: 0, rate }).slice(0, 44).arrayBuffer());
    head.setUint32(4, 36 + bytes, true);
    head.setUint16(20, 3, true); // IEEE float
    head.setUint32(28, rate * 8, true);
    head.setUint16(32, 8, true);
    head.setUint16(34, 32, true);
    head.setUint32(40, bytes, true);
    const wav = new File([head.buffer, ...Array(70).fill(one)], 'garageband-final.wav', { type: 'audio/wav' });
    let heap = 0;
    const t0 = performance.now();
    const res = await AudioSqueeze.squeeze(wav, {
      onProgress: () => (heap = Math.max(heap, (performance.memory && performance.memory.usedJSHeapSize) || 0)),
    });
    return {
      bytesIn: res.bytesIn,
      bytesOut: res.bytesOut,
      ms: res.ms,
      seconds: (performance.now() - t0) / 1000,
      heapMB: heap / 1048576,
    };
  });
  clearInterval(timer);
  console.log(
    `269 MB WAV: ${(r.bytesOut / 1048576).toFixed(1)} MB in ${r.seconds.toFixed(1)} s; renderer ${Math.round(base)} → peak ${Math.round(peak)} MB; page heap ${r.heapMB.toFixed(1)} MB`,
  );
  expect(r.bytesIn).toBeGreaterThan(250 * 1048576);
  expect(r.ms).toBe(700000);
  expect(r.bytesOut).toBeLessThan(r.bytesIn / 30);
  expect(peak - base).toBeLessThan(150); // the file is 269 MB; decoding it whole would be over 500 MB
  expect(r.heapMB).toBeLessThan(40);
});

test('a device that cannot play Opus gets a squeezed part through the player’s fallback, decoded in the worker', async ({
  page,
}) => {
  const { csp } = await open(page);
  const r = await page.evaluate(async () => {
    const res = await AudioSqueeze.squeeze(makeWav({ sec: 6 }));
    // From here on, this device plays nothing natively but WAV.
    const can = HTMLMediaElement.prototype.canPlayType;
    HTMLMediaElement.prototype.canPlayType = function (t) {
      return /wav/.test(t) ? can.call(this, t) : '';
    };
    let unpacked = 0;
    const toWav = AudioSqueeze.toWav;
    AudioSqueeze.toWav = b => (unpacked++, toWav(b));
    let decoded = 0;
    const decode = AudioPeaks.decode;
    AudioPeaks.decode = b => (decoded++, decode(b));
    const urls = [];
    const url = await AudioOutput.playable(res.blob, 'audio/webm', u => urls.push(u));
    const wav = await toWav(res.blob);
    const head = String.fromCharCode(...new Uint8Array(await wav.slice(0, 12).arrayBuffer()));
    const player = AudioPlayer.create({
      segments: [{ part: { id: 'p1', mime: 'audio/webm' }, from: 0, to: res.ms, offset: 0 }],
      urlOf: () => Promise.resolve(res.blob),
    });
    await player.play();
    await new Promise(r => setTimeout(r, 900));
    const t = player.time();
    player.destroy();
    return { url: url.startsWith('blob:'), made: urls.length, unpacked, decoded, head, wavMs: (wav.size - 44) / 32, t };
  });
  expect(r.url).toBe(true);
  expect(r.made).toBe(1);
  expect(r.unpacked).toBeGreaterThanOrEqual(2); // playable, then the player itself
  expect(r.decoded).toBe(0); // the app's own decoder, not decodeAudioData
  expect(r.head.slice(0, 4) + r.head.slice(8, 12)).toBe('RIFFWAVE');
  // 16 kHz mono 16-bit is 32 bytes a millisecond; the last 20 ms frame is filled out with silence.
  expect(r.wavMs - 6000).toBeGreaterThanOrEqual(0);
  expect(r.wavMs - 6000).toBeLessThan(40);
  expect(r.t).toBeGreaterThan(200);
  expect(csp).toEqual([]);
});

test("a partner's Chrome recording (MediaRecorder's WebM) plays through the fallback too", async ({ page }) => {
  chromiumOnly('WebKit records MP4, which it plays itself');
  await open(page);
  const r = await page.evaluate(async () => {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const dest = ctx.createMediaStreamDestination();
    osc.connect(dest);
    osc.start();
    const rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus' });
    const chunks = [];
    rec.ondataavailable = e => chunks.push(e.data);
    const stopped = new Promise(r => (rec.onstop = r));
    rec.start(500);
    await new Promise(r => setTimeout(r, 2500));
    rec.stop();
    await stopped;
    const blob = new Blob(chunks, { type: 'audio/webm' });
    const wav = await AudioSqueeze.toWav(blob);
    return { ms: (wav.size - 44) / 32, play: await playBlob(wav) };
  });
  expect(r.ms).toBeGreaterThan(2000);
  expect(r.ms).toBeLessThan(3200);
  expect(r.play.ended).toBe(true);
  expect(Math.abs(r.play.decodedMs - r.ms)).toBeLessThan(50);
});

/* DevTools slows the page's own thread only. It does NOT slow the squeeze's worker, so this does not prove how long
   a slow phone takes to squeeze: it proves that a slow page does not hold the work up and is never held by it. The
   worker's own time is reported beside it (workMs), and the time on a fast computer is in the pull request. */
test('with the page’s CPU slowed four times, a 2-minute WAV is squeezed in under 20 s and the page keeps answering', async ({
  page,
}) => {
  chromiumOnly('CPU throttling is a Chromium DevTools feature');
  await open(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const r = await page.evaluate(async () => {
    const file = makeWav({ sec: 120, rate: 48000 });
    let ticks = 0;
    let worst = 0;
    let last = performance.now();
    const beat = setInterval(() => {
      const now = performance.now();
      worst = Math.max(worst, now - last);
      last = now;
      ticks++;
    }, 50);
    const t0 = performance.now();
    const res = await AudioSqueeze.squeeze(file);
    clearInterval(beat);
    return { seconds: (performance.now() - t0) / 1000, ms: res.ms, ticks, worst, workMs: res.workMs };
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log(
    `2-minute WAV, page at 4x slower CPU (worker not slowed): ${r.seconds.toFixed(1)} s in all, ${r.workMs} ms in the worker; longest gap between page ticks ${Math.round(r.worst)} ms`,
  );
  expect(r.ms).toBe(120000);
  expect(r.seconds).toBeLessThan(20);
  expect(r.workMs).toBeGreaterThan(0);
  expect(r.workMs).toBeLessThanOrEqual(r.seconds * 1000);
  expect(r.worst).toBeLessThan(1000); // the work is in the worker: the page is never held for a second
});
