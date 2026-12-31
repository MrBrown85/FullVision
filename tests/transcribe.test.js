/**
 * The on-device transcript engine (shared/transcribe.ts, shared/transcribe-worker.js; slice A10 of
 * docs/plans/audio-submissions-plan.md). CI cannot hold the 77 MB model, so a stand-in worker answers
 * here; the real model is proven once by hand (the pull request says how) and the browser spec runs the
 * page side under the live Content-Security-Policy.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync, mkdtempSync, existsSync } from 'fs';
import { spawnSync } from 'child_process';
import { tmpdir } from 'os';
import { join, resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { edgeDeclarations, edgeFunctionRuns } from '../scripts/edge-function-paths.mjs';
import { appSource } from './helpers/app-source.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(resolve(root, f), 'utf-8');
const pin = JSON.parse(read('scripts/transcribe-model.json'));
const BASE = '/models/transcribe/' + pin.version + '/';
const MODEL_BYTES = pin.files.reduce((s, f) => s + f.bytes, 0) + pin.runtime.bytes;

/* ── Stand-ins for the browser ───────────────────────────────────────── */

function fakeCaches() {
  const stores = new Map();
  const open = async name => {
    if (!stores.has(name)) {
      const m = new Map();
      stores.set(name, {
        _m: m,
        match: async k => (m.has(String(k)) ? m.get(String(k)).clone() : undefined),
        put: async (k, r) => void m.set(String(k), r),
      });
    }
    return stores.get(name);
  };
  return { open, keys: async () => [...stores.keys()], delete: async n => stores.delete(n), _stores: stores };
}

/** A worker that answers like the real one; `chunksFor(audio)` gives each segment's chunks. */
function fakeWorkerFactory(opts = {}) {
  const made = [];
  const factory = () => {
    const w = {
      sent: [],
      terminated: false,
      postMessage(msg) {
        w.sent.push(msg);
        if (opts.onPost && opts.onPost(w, msg)) return;
        setTimeout(() => answer(w, msg), 0);
      },
      terminate() {
        w.terminated = true;
      },
    };
    made.push(w);
    return w;
  };
  const answer = (w, msg) => {
    if (w.terminated) return;
    const say = data => w.onmessage && w.onmessage({ data });
    if (msg.type === 'prepare' && opts.cached) {
      say({ type: 'model', loaded: MODEL_BYTES, total: MODEL_BYTES });
      say({ type: 'ready' });
    } else if (msg.type === 'prepare') {
      say({ type: 'model', loaded: 0, total: MODEL_BYTES });
      say({ type: 'model', loaded: MODEL_BYTES / 2, total: MODEL_BYTES });
      say({ type: 'model', loaded: MODEL_BYTES, total: MODEL_BYTES });
      say({ type: 'ready' });
    } else if (msg.type === 'segment') {
      if (opts.fail) return say({ type: 'error', id: msg.id, code: opts.fail, message: 'x' });
      const chunks = opts.chunksFor ? opts.chunksFor(msg.audio) : [{ s: 0, e: 1, text: ' Hello there. ' }];
      say({ type: 'chunks', id: msg.id, chunks });
    }
  };
  return { factory, made };
}

/** One sample per byte, at 16 kHz: a part of N ms is a buffer of N * 16 bytes. */
function fakeAudio() {
  window.OfflineAudioContext = function () {
    this.decodeAudioData = bytes =>
      Promise.resolve({
        length: bytes.byteLength,
        sampleRate: 16000,
        numberOfChannels: 1,
        getChannelData: () => new Float32Array(bytes.byteLength).fill(0.5),
      });
  };
}

let fetched;
function fakeFetch({ manifest = 200, audioFails = false } = {}) {
  fetched = [];
  window.fetch = async url => {
    fetched.push(String(url));
    if (String(url).endsWith('manifest.json')) {
      if (manifest !== 200) return new Response('', { status: manifest });
      return new Response(JSON.stringify({ version: pin.version, runtime: pin.runtime, files: pin.files }));
    }
    if (audioFails) throw new TypeError('Failed to fetch');
    const ms = Number(String(url).match(/(\d+)ms/)[1]);
    return new Response(new ArrayBuffer(ms * 16));
  };
}

const part = (id, ms, keep) => ({ id, name: '', ms, keep: keep || [[0, ms]], url: '/a/' + id + '-' + ms + 'ms.wav' });

const saved = {};
beforeEach(() => {
  for (const k of ['Worker', 'WebAssembly', 'caches', 'fetch', 'OfflineAudioContext', 'isSecureContext'])
    saved[k] = window[k];
  window.Worker = function () {};
  window.caches = fakeCaches();
  window.isSecureContext = true;
  fakeAudio();
  fakeFetch();
  runInThisContext(appSource(resolve(root, 'shared/transcribe.ts')), { filename: 'shared/transcribe.ts' });
});
afterEach(() => {
  window.Transcriber.cancel();
  for (const k of Object.keys(saved)) window[k] = saved[k];
});

/* ── Tests ───────────────────────────────────────────────────────────── */

describe('the timeline', () => {
  it('puts each kept range at its place on the whole recording', () => {
    const parts = [
      part('a', 10000, [
        [0, 2000],
        [5000, 8000],
      ]),
      part('b', 4000),
    ];
    const jobs = Transcriber.jobs(parts);
    expect(jobs.map(j => [j.part.id, j.from, j.to, j.offset, j.index, j.count])).toEqual([
      ['a', 0, 2000, 0, 1, 2],
      ['a', 5000, 8000, 2000, 1, 2],
      ['b', 0, 4000, 5000, 2, 2],
    ]);
    const lines = Transcriber.toLines(jobs[1], [
      { s: 0.5, e: 1, text: '  It moves. ' },
      { s: 9, e: 10, text: 'Past the end.' },
      { s: 1, e: 2, text: ' [Music] ' },
      { s: 2, e: 2.5, text: '   ' },
    ]);
    // 0.5 s into the second kept range of part a is 2.5 s into the recording; a time past the range stays at its end.
    expect(lines).toEqual([
      { at: 2500, part: 'a', text: 'It moves.' },
      { at: 5000, part: 'a', text: 'Past the end.' },
    ]);
  });

  it('skips parts with no sound to read', () => {
    expect(Transcriber.jobs([{ id: 'x', ms: 1000 }])).toEqual([]);
  });

  it('mixes channels and brings 48 kHz down to 16 kHz', () => {
    const left = new Float32Array(48).fill(0.6);
    const right = new Float32Array(48).fill(0.2);
    const out = Transcriber.monoAt16k({
      length: 48,
      sampleRate: 48000,
      numberOfChannels: 2,
      getChannelData: c => (c ? right : left),
    });
    expect(out.length).toBe(16);
    expect(out[3]).toBeCloseTo(0.4);
  });
});

describe('a run', () => {
  it('reports getting ready, then each part, and returns lines on the timeline', async () => {
    const { factory, made } = fakeWorkerFactory();
    Transcriber._useWorker(factory);
    const seen = [];
    const parts = [part('p1', 3000), part('p2', 2000, [[1000, 2000]]), part('p3', 4000)];
    const t = await Transcriber.run(parts, { lang: 'fr', title: 'Interview', onProgress: p => seen.push(p) });
    expect(seen[0]).toMatchObject({ stage: 'model', loaded: 0, total: MODEL_BYTES });
    expect(seen[0].label).toBe('Getting Ready · ' + Math.round(MODEL_BYTES / 1e6) + ' MB · First Time Only');
    expect(seen.filter(p => p.stage === 'part').map(p => p.label)).toEqual([
      'Writing Out Interview · Part 1 of 3',
      'Writing Out Interview · Part 2 of 3',
      'Writing Out Interview · Part 3 of 3',
    ]);
    expect(t).toEqual({
      by: 'students',
      lang: 'fr',
      lines: [
        { at: 0, part: 'p1', text: 'Hello there.' },
        { at: 3000, part: 'p2', text: 'Hello there.' },
        { at: 4000, part: 'p3', text: 'Hello there.' },
      ],
    });
    // Only the kept second of p2 went to the worker, in the class's language.
    const segs = made[0].sent.filter(m => m.type === 'segment');
    expect(segs.map(m => m.audio.length)).toEqual([48000, 16000, 64000]);
    expect(segs.every(m => m.lang === 'fr')).toBe(true);
    // The worker asks only this site, for the pinned files.
    const prep = made[0].sent[0];
    expect(prep.files.map(f => f.url)).toEqual(pin.files.map(f => BASE + f.path));
    expect(prep.wasm.url).toBe('/' + pin.runtime.path);
    expect(fetched.every(u => u.startsWith('/'))).toBe(true);
    expect(await Transcriber.ready()).toBe(true);
  });

  it('the second time, skips getting ready and keeps the warm worker', async () => {
    const { factory, made } = fakeWorkerFactory();
    Transcriber._useWorker(factory);
    await Transcriber.run([part('p1', 2000)]);
    const seen = [];
    const t = await Transcriber.run([part('p1', 2000)], { by: 'teacher', onProgress: p => seen.push(p.label) });
    expect(made.length).toBe(1);
    expect(seen).toEqual(['Writing Out Your Recording']);
    expect(t.by).toBe('teacher');
    expect(t.lang).toBe('en');
  });

  it('a device that already has the model does not ask the site for the list again', async () => {
    Transcriber._useWorker(fakeWorkerFactory().factory);
    await Transcriber.run([part('p1', 2000)]);
    Transcriber._useWorker(fakeWorkerFactory({ cached: true }).factory); // a new page: no warm worker
    fakeFetch({ manifest: 500 });
    const seen = [];
    await Transcriber.run([part('p1', 2000)], { onProgress: p => seen.push(p.stage) });
    expect(fetched.some(u => u.endsWith('manifest.json'))).toBe(false);
    expect(seen).toEqual(['part']);
  });

  it('cancel stops it at once and the next run starts clean', async () => {
    const { factory, made } = fakeWorkerFactory({ onPost: (w, m) => m.type === 'segment' && !w.letGo });
    Transcriber._useWorker(factory);
    const running = Transcriber.run([part('p1', 2000)]);
    await new Promise(r => setTimeout(r, 20));
    Transcriber.cancel();
    await expect(running).rejects.toMatchObject({ code: 'cancelled' });
    expect(made[0].terminated).toBe(true);
    Transcriber._useWorker(fakeWorkerFactory().factory);
    await expect(Transcriber.run([part('p1', 2000)])).resolves.toMatchObject({ lines: [{ text: 'Hello there.' }] });
  });

  it('one run at a time', async () => {
    Transcriber._useWorker(fakeWorkerFactory().factory);
    const first = Transcriber.run([part('p1', 2000)]);
    await expect(Transcriber.run([part('p1', 2000)])).rejects.toMatchObject({ code: 'busy' });
    await first;
  });
});

describe('when it cannot', () => {
  const cant = "We can't make a transcript on this device.";

  it('an unsupported browser gets a plain answer, not a crash', async () => {
    window.Worker = undefined;
    expect(Transcriber.supported()).toBe(false);
    expect(await Transcriber.ready()).toBe(false);
    await expect(Transcriber.run([part('p1', 2000)])).rejects.toMatchObject({ code: 'unsupported', message: cant });
  });

  it('a device that runs out of memory gets the same plain answer', async () => {
    Transcriber._useWorker(fakeWorkerFactory({ fail: 'device' }).factory);
    await expect(Transcriber.run([part('p1', 2000)])).rejects.toMatchObject({ code: 'device', message: cant });
  });

  it('a worker that cannot start (no modules, no WebAssembly) is the same', async () => {
    Transcriber._useWorker(
      fakeWorkerFactory({
        onPost: w => {
          setTimeout(() => w.onerror({ message: 'SyntaxError', preventDefault() {} }), 0);
          return true;
        },
      }).factory,
    );
    await expect(Transcriber.run([part('p1', 2000)])).rejects.toMatchObject({ code: 'unsupported', message: cant });
  });

  it('a build without the model says transcripts are not available yet', async () => {
    fakeFetch({ manifest: 404 });
    Transcriber._useWorker(fakeWorkerFactory().factory);
    await expect(Transcriber.run([part('p1', 2000)])).rejects.toMatchObject({
      code: 'not-available',
      message: "Transcripts aren't available yet.",
    });
  });

  it('too little room on the device is said before downloading', async () => {
    const was = navigator.storage;
    Object.defineProperty(navigator, 'storage', {
      value: { estimate: async () => ({ quota: 50e6, usage: 10e6 }) },
      configurable: true,
    });
    const { factory, made } = fakeWorkerFactory();
    Transcriber._useWorker(factory);
    await expect(Transcriber.run([part('p1', 2000)])).rejects.toMatchObject({ code: 'space' });
    expect(made[0].sent).toEqual([]);
    Object.defineProperty(navigator, 'storage', { value: was, configurable: true });
  });

  it('a recording that will not load is said plainly', async () => {
    fakeFetch({ audioFails: true });
    Transcriber._useWorker(fakeWorkerFactory().factory);
    await expect(Transcriber.run([part('p1', 2000)])).rejects.toMatchObject({
      code: 'audio',
      message: "We couldn't read this recording on this device.",
    });
  });
});

/* ── The worker's download: whole and checked, or not at all ─────────── */

describe('the worker keeps only whole, pinned files', () => {
  const sha = async bytes =>
    [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');

  async function loadWorker(fetchImpl) {
    const posted = [];
    const scope = {
      location: { href: 'https://fullvision.ca/shared/transcribe-worker.js', origin: 'https://fullvision.ca' },
    };
    scope.postMessage = m => posted.push(m);
    const was = { self: globalThis.self, fetch: globalThis.fetch };
    globalThis.self = scope;
    globalThis.fetch = fetchImpl;
    runInThisContext(read('shared/transcribe-worker.js'), { filename: 'shared/transcribe-worker.js' });
    globalThis.self = was.self;
    const send = async data => {
      posted.length = 0;
      scope.onmessage({ data });
      for (let i = 0; i < 50 && !posted.some(m => m.type === 'error' || m.type === 'ready'); i++)
        await new Promise(r => setTimeout(r, 5));
      return posted.slice();
    };
    return { send, restore: () => (globalThis.fetch = was.fetch) };
  }

  it('a download cut off half way keeps the finished files and starts the cut one again', async () => {
    const a = new TextEncoder().encode('first file').buffer;
    const b = new TextEncoder().encode('second file, longer').buffer;
    const wasm = new TextEncoder().encode('runtime').buffer;
    const files = [
      { url: '/m/a.json', bytes: a.byteLength, sha256: await sha(a) },
      { url: '/m/b.onnx', bytes: b.byteLength, sha256: await sha(b) },
    ];
    const msg = {
      type: 'prepare',
      cacheName: 'fv-transcribe-test',
      version: 'test',
      files,
      wasm: { url: '/v/r.wasm', bytes: wasm.byteLength, sha256: await sha(wasm) },
    };
    let cutB = true;
    const asked = [];
    const { send, restore } = await loadWorker(async url => {
      asked.push(new URL(url).pathname);
      if (url.endsWith('b.onnx') && cutB) return new Response(b.slice(0, 5)); // the connection dropped
      return new Response(url.endsWith('a.json') ? a : url.endsWith('b.onnx') ? b : wasm);
    });
    try {
      const first = await send(msg);
      expect(first.at(-1)).toMatchObject({ type: 'error', code: 'download' });
      const store = await caches.open('fv-transcribe-test');
      expect(await store.match('https://fullvision.ca/m/a.json')).toBeTruthy();
      expect(await store.match('https://fullvision.ca/m/b.onnx')).toBeUndefined();
      cutB = false;
      asked.length = 0;
      const second = await send(msg);
      // Only the cut file and the one after it were asked for again; the library load then fails in Node.
      expect(asked).toEqual(['/m/b.onnx', '/v/r.wasm']);
      expect(second.filter(m => m.type === 'model').at(-1)).toMatchObject({
        loaded: files[0].bytes + files[1].bytes + wasm.byteLength,
      });
      expect(await store.match('https://fullvision.ca/m/b.onnx')).toBeTruthy();
    } finally {
      restore();
    }
  });

  it('a file whose bytes are not the pinned ones is never kept', async () => {
    const good = new TextEncoder().encode('good').buffer;
    const files = [{ url: '/m/x.onnx', bytes: 4, sha256: await sha(good) }];
    const { send, restore } = await loadWorker(async () => new Response(new TextEncoder().encode('evil').buffer));
    try {
      const out = await send({ type: 'prepare', cacheName: 'fv-transcribe-t2', version: 't', files, wasm: files[0] });
      expect(out.at(-1)).toMatchObject({ type: 'error', code: 'download' });
      expect(await (await caches.open('fv-transcribe-t2')).match('https://fullvision.ca/m/x.onnx')).toBeUndefined();
    } finally {
      restore();
    }
  });
});

/* ── Where the files come from ───────────────────────────────────────── */

describe('the pinned files and the site', () => {
  it('the page asks for the version the build fetches', () => {
    expect(read('shared/transcribe.ts')).toContain("const VERSION = '" + pin.version + "'");
    expect(pin.files.map(f => f.path)).toContain('onnx/encoder_model_quantized.onnx');
    for (const f of pin.files) expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('the runtime is the npm version the library bundles, pinned exactly', () => {
    const pkg = JSON.parse(read('package.json'));
    const version = pin.runtime.package.split('@').pop();
    expect(pkg.dependencies['onnxruntime-web']).toBe(version);
    expect(read('vendor/transformers/README.md')).toContain(version);
    expect(read('vendor/transformers/README.md')).toContain(pin.runtime.sha256);
    expect(read('scripts/build-vite.sh')).toContain(
      'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm "$OUT/vendor/transformers/"',
    );
    // The model itself is fetched by the build Netlify runs, into the folder it publishes.
    expect(read('scripts/build.sh')).toContain('node scripts/fetch-transcribe-model.mjs "$OUT"');
  });

  it('the model and the runtime skip the page function and the service worker; the weights are cached long', () => {
    const decls = edgeDeclarations(read('netlify.toml'));
    expect(edgeFunctionRuns(decls, 'inject-env', BASE + 'onnx/encoder_model_quantized.onnx')).toBe(false);
    expect(edgeFunctionRuns(decls, 'inject-env', '/' + pin.runtime.path)).toBe(false);
    expect(read('netlify.toml')).toMatch(
      /for = "\/models\/transcribe\/\*\/onnx\/\*"\s+\[headers.values\]\s+Cache-Control = "public, max-age=31536000, immutable"/,
    );
    expect(read('sw.js')).toContain("url.pathname.startsWith('/models/')");
  });

  it('a build that cannot download the model finishes without it, loudly', () => {
    const dist = mkdtempSync(join(tmpdir(), 'fv-dist-'));
    const cache = mkdtempSync(join(tmpdir(), 'fv-cache-'));
    const offline = 'data:text/javascript,globalThis.fetch=()=>Promise.reject(new Error("offline"))';
    const run = spawnSync(
      process.execPath,
      ['--import', offline, resolve(root, 'scripts/fetch-transcribe-model.mjs'), dist],
      {
        env: { ...process.env, FV_TRANSCRIBE_CACHE: cache },
        encoding: 'utf-8',
      },
    );
    expect(run.status).toBe(0);
    expect(run.stderr).toContain('TRANSCRIPT MODEL NOT FETCHED');
    expect(existsSync(join(dist, 'models/transcribe', pin.version, 'manifest.json'))).toBe(false);
  });
});
