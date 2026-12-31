// @ts-check
/* Transcriber: a transcript of a recording, made on this device only
   (docs/plans/audio-submissions-plan.md, slice A10; Colin's ruling on the
   board's transcript note).

   Whisper runs in a worker (shared/transcribe-worker.js) from files this
   site serves: the library in vendor/transformers/, the model in
   /models/transcribe/<VERSION>/ (scripts/fetch-transcribe-model.mjs puts it
   there at build time). The sound is decoded here, cut to each part's kept
   ranges, and handed to the worker; the words come back. Neither the sound
   nor the words go to any server, and Chrome's Web Speech is never used.

   Transcriber.supported()                 can this browser try at all
   Transcriber.ready()                     Promise<boolean>: the model is already on this device
   Transcriber.run(parts, { lang, title, by, onProgress })
       parts: [{ id, name, url | blob, keep, ms }] in play order.
       Resolves a RecTranscript: lines [{ at, part, text }], `at` in ms on the
       whole recording's timeline (RecordingModel.segments), only kept sound.
       Rejects with an Error whose `code` is one of CODES below and whose
       message is a plain sentence for the screen (Transcriber.message).
       onProgress({ stage: 'model', loaded, total, label })
                 ({ stage: 'part', index, count, label })
   Transcriber.cancel()                    stops a run; it rejects with code 'cancelled' */
import { RecordingModel } from './recording-model.ts';

(function () {
  const VERSION = 'whisper-base-q8-27a07b4';
  const BASE = '/models/transcribe/' + VERSION + '/';
  const CACHE = 'fv-transcribe-' + VERSION;
  const DONE_KEY = '/__fv-transcribe-complete';
  const WORKER = '/shared/transcribe-worker.js';
  const RATE = 16000;
  const IDLE_MS = 120000;

  const CODES: Record<string, string> = {
    unsupported: "We can't make a transcript on this device.",
    device: "We can't make a transcript on this device.",
    'not-available': "Transcripts aren't available yet.",
    download: "The transcript tools didn't finish downloading. Try again when you're online.",
    space: "There isn't room on this device for the transcript tools.",
    audio: "We couldn't read this recording on this device.",
    busy: 'A transcript is already being made.',
    cancelled: 'Stopped.',
    failed: 'Something went wrong making the transcript. Try again.',
  };

  const w = window as typeof window & { webkitOfflineAudioContext?: typeof OfflineAudioContext };
  let makeWorker: () => Worker = function (): Worker {
    return new Worker(WORKER);
  };
  let current: TranscribeRun | null = null;
  let warm: Worker | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;

  function fail(code: string, detail?: string) {
    const err = new Error(CODES[code] || CODES.failed) as Error & { code?: string; detail?: string };
    err.code = CODES[code] ? code : 'failed';
    if (detail) err.detail = detail;
    return err;
  }

  function supported() {
    try {
      return !!(
        typeof Worker === 'function' &&
        typeof WebAssembly === 'object' &&
        w.caches &&
        w.isSecureContext !== false &&
        (w.OfflineAudioContext || w.webkitOfflineAudioContext)
      );
    } catch (e) {
      return false;
    }
  }

  /** Whether every file of this version is already on this device. */
  function ready() {
    if (!supported()) return Promise.resolve(false);
    return caches
      .open(CACHE)
      .then(function (c) {
        return c.match(DONE_KEY);
      })
      .then(function (r) {
        return !!r;
      })
      .catch(function () {
        return false;
      });
  }

  /** "75 MB" from bytes.*/
  function mb(bytes: number) {
    return Math.max(1, Math.round(bytes / 1e6)) + ' MB';
  }

  /**
   * The words a screen shows for a progress report.
   *
   */
  function label(p: { stage: string; total?: number; index?: number; count?: number }, title?: string) {
    if (p.stage === 'model') return 'Getting Ready · ' + mb(p.total!) + ' · First Time Only';
    const what = 'Writing Out ' + (title || 'Your Recording');
    return p.count! > 1 ? what + ' · Part ' + p.index + ' of ' + p.count : what;
  }

  /** The pieces of sound to write out, in play order: one per kept range, with where it sits on the timeline.*/
  function jobs(parts: RecTrPart[]) {
    const list = (parts || []).filter(function (p) {
      return p && (p.url || p.blob);
    });
    const count = list.length;
    const out: Array<{ part: RecTrPart; from: number; to: number; offset: number; index: number; count: number }> = [];
    let offset = 0;
    list.forEach(function (part, i) {
      RecordingModel.segments([part as RecPart]).forEach(function (seg) {
        out.push({ part: part, from: seg.from, to: seg.to, offset: offset + seg.offset, index: i + 1, count: count });
      });
      offset += RecordingModel.partMs(part as RecPart);
    });
    return out;
  }

  /**
   * Lines on the whole recording's timeline from one job's chunks (s, e in seconds into the job).
   **/
  function toLines(job: TrJob, chunks: { text?: string; s?: number; e?: number }[]) {
    const span = job.to - job.from;
    return (chunks || [])
      .map(function (c) {
        const text = String(c.text || '')
          .replace(/\s+/g, ' ')
          .trim();
        const within = Math.max(0, Math.min(span, Math.round((Number(c.s) || 0) * 1000)));
        return { at: job.offset + within, part: job.part.id, text: text };
      })
      .filter(function (l) {
        return l.text && !/^[[(][^\])]*[\])]$/.test(l.text);
      });
  }

  /** Mono samples at 16 kHz, resampled by averaging when the device decoded at its own rate.*/
  function monoAt16k(buf: AudioBuffer) {
    const n = buf.length;
    const mono = new Float32Array(n);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < n; i++) mono[i] += data[i] / buf.numberOfChannels;
    }
    if (buf.sampleRate === RATE) return mono;
    const ratio = buf.sampleRate / RATE;
    const out = new Float32Array(Math.floor(n / ratio));
    for (let j = 0; j < out.length; j++) {
      const a = Math.floor(j * ratio);
      const b = Math.max(a + 1, Math.floor((j + 1) * ratio));
      let sum = 0;
      for (let k = a; k < b && k < n; k++) sum += mono[k];
      out[j] = sum / (b - a);
    }
    return out;
  }

  function decodeBytes(bytes: ArrayBuffer): Promise<AudioBuffer> {
    const Ctx = w.OfflineAudioContext || w.webkitOfflineAudioContext;
    let ctx: OfflineAudioContext;
    try {
      ctx = new Ctx(1, 1, RATE);
    } catch (e) {
      ctx = new Ctx(1, 1, 44100);
    }
    return new Promise(function (resolve, reject) {
      const p = ctx.decodeAudioData(bytes, resolve, reject);
      if (p && p.then) p.then(resolve, reject);
    });
  }

  /** A part's sound as 16 kHz mono samples.*/
  async function decode(part: RecTrPart) {
    try {
      const bytes = part.blob ? await part.blob.arrayBuffer() : await (await fetch(part.url!)).arrayBuffer();
      return monoAt16k(await decodeBytes(bytes));
    } catch (e) {
      throw fail('audio', String(e));
    }
  }

  /**
   * The kept range of one job, cut from its part's samples.
   **/
  function cut(samples: Float32Array, job: TrJob) {
    const a = Math.min(samples.length, Math.floor((job.from / 1000) * RATE));
    const b = Math.min(samples.length, Math.ceil((job.to / 1000) * RATE));
    return samples.slice(a, b);
  }

  /** The list of files to fetch, from the site, or from the device when it already has them. */
  async function filesToFetch() {
    const cache = await caches.open(CACHE);
    const done = await cache.match(DONE_KEY);
    if (done) return done.json();
    const res = await fetch(BASE + 'manifest.json', { cache: 'no-store' }).catch(function () {
      return null;
    });
    if (!res) throw fail('download');
    if (!res.ok) throw fail('not-available');
    const m = await res.json();
    return {
      files: m.files.map(function (f: { path: string; bytes: number; sha256: string }) {
        return { url: BASE + f.path, bytes: f.bytes, sha256: f.sha256 };
      }),
      wasm: { url: '/' + m.runtime.path, bytes: m.runtime.bytes, sha256: m.runtime.sha256 },
    };
  }

  /** Room for the download, when the browser says how much it has.*/
  async function checkRoom(list: TrList) {
    const est =
      navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate().catch(() => null) : null;
    if (!est || !est.quota) return;
    const need = list.files.concat([list.wasm]).reduce(function (s: number, f: { bytes: number }) {
      return s + f.bytes;
    }, 0);
    if (est.quota - (est.usage || 0) < need * 1.1) throw fail('space');
  }

  /**
   * The run in progress talks to its worker through this.
   *
   */
  function talk(
    run: import('../types/strict/L1-09').TranscribeRun,
    msg: import('../types/strict/L1-09').TranscribeMsg,
    move?: Transferable[],
  ) {
    if (run.cancelled) return Promise.reject(fail('cancelled'));
    return new Promise<{ chunks: unknown[] }>(function (resolve, reject) {
      run.wait = { resolve: resolve as (value: unknown) => void, reject: reject, id: msg.id };
      run.worker.postMessage(msg, move || []);
    });
  }

  function onMessage(run: TranscribeRun, e: MessageEvent) {
    const msg = e.data || {};
    if (msg.type === 'model') {
      if (msg.loaded < msg.total || run.downloading) {
        run.downloading = true;
        const p = { stage: 'model', loaded: msg.loaded, total: msg.total };
        run.progress(Object.assign(p, { label: label(p) }));
      }
      return;
    }
    const wait = run.wait;
    if (!wait) return;
    run.wait = null;
    if (msg.type === 'error') wait.reject(fail(msg.code, msg.message));
    else wait.resolve(msg);
  }

  /** A worker, warm from the last run when there is one.*/
  function takeWorker(run: import('../types/strict/L1-09').TranscribeRun) {
    clearTimeout(idleTimer!);
    const worker = warm || makeWorker();
    const wasWarm = !!warm;
    warm = null;
    run.worker = worker;
    worker.onmessage = function (e) {
      onMessage(run, e);
    };
    worker.onerror = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      if (run.wait) run.wait.reject(fail('unsupported', e && e.message));
      run.wait = null;
    };
    return wasWarm;
  }

  /** Keeps the worker for a while after a good run, so a second transcript starts at once.*/
  function keepWarm(worker: Worker) {
    warm = worker;
    idleTimer = setTimeout(function () {
      if (warm) warm.terminate();
      warm = null;
    }, IDLE_MS);
  }

  async function prepare(run: TranscribeRun) {
    const list = await filesToFetch();
    if (!(await ready())) await checkRoom(list);
    await talk(run, { type: 'prepare', cacheName: CACHE, version: VERSION, files: list.files, wasm: list.wasm });
    const cache = await caches.open(CACHE);
    await cache.put(DONE_KEY, new Response(JSON.stringify(list), { headers: { 'Content-Type': 'application/json' } }));
  }

  /**
   * Writes out each job in turn.
   **/
  async function writeOut(run: TranscribeRun, list: TrJob[], lang: string) {
    let lines: Array<{ at: number; part: string; text: string }> = [];
    let samples = new Float32Array(0);
    let samplesOf: RecTrPart | null = null;
    for (let i = 0; i < list.length; i++) {
      const job = list[i];
      const p = { stage: 'part', index: job.index, count: job.count };
      run.progress(Object.assign(p, { label: label(p, run.title) }));
      if (run.cancelled) throw fail('cancelled');
      if (samplesOf !== job.part) {
        samples = await decode(job.part);
        samplesOf = job.part;
      }
      const audio = cut(samples, job);
      if (audio.length < RATE / 4) continue;
      const reply = await talk(run, { type: 'segment', id: i, audio: audio, lang: lang }, [audio.buffer]);
      lines = lines.concat(toLines(job, reply.chunks as Parameters<typeof toLines>[1]));
    }
    return lines;
  }

  async function run(
    parts: RecTrPart[],
    opts?: { lang?: string; by?: string; title?: string; onProgress?: (p: TranscribeProgress) => void },
  ) {
    const o = opts || {};
    if (!supported()) throw fail('unsupported');
    if (current) throw fail('busy');
    const list = jobs(parts);
    const me: TranscribeRun = {
      worker: null!,
      wait: null,
      cancelled: false,
      downloading: false,
      title: o.title,
      progress:
        typeof o.onProgress === 'function' ? (o.onProgress as (p: Record<string, unknown>) => void) : function () {},
    };
    current = me;
    try {
      const wasWarm = takeWorker(me);
      if (!wasWarm) await prepare(me);
      const lines = await writeOut(me, list, o.lang || 'en');
      if (current === me) keepWarm(me.worker);
      return {
        by: (o.by === 'teacher' ? 'teacher' : 'students') as 'teacher' | 'students',
        lang: o.lang || 'en',
        lines: lines,
      };
    } catch (err) {
      if (me.worker && current === me) me.worker.terminate();
      throw err && (err as { code?: string }).code ? err : fail('failed', String(err));
    } finally {
      if (current === me) current = null;
    }
  }

  function cancel() {
    const me = current;
    if (!me) return;
    current = null;
    me.cancelled = true;
    if (me.worker) me.worker.terminate();
    if (me.wait) me.wait.reject(fail('cancelled'));
    me.wait = null;
  }

  function module_exports() {
    w.Transcriber = {
      VERSION: VERSION,
      supported: supported,
      ready: ready,
      run: run,
      cancel: cancel,
      label: label,
      jobs: jobs,
      toLines: toLines,
      monoAt16k: monoAt16k,
      message: function (code: string) {
        return CODES[code] || CODES.failed;
      },
      /** Tests only: a stand-in for the worker.*/
      _useWorker: function (fn: () => Worker) {
        makeWorker = fn;
        if (warm) warm.terminate();
        warm = null;
      },
    };
  }

  module_exports();
})();

// Types the module uses; below the module so that no `;` is left where a type was taken out ahead of its first line.
type TranscribeRun = import('../types/strict/L1-09').TranscribeRun;
/** One part as the engine is given it: a file or an address for its sound. */
type RecTrPart = import('../s/rec-transcript-run.ts').RecTrPart;
/** One piece of sound to write out: a kept range of a part, and where it sits on the whole timeline. */
interface TrJob {
  part: RecTrPart;
  from: number;
  to: number;
  offset: number;
  index: number;
  count: number;
}
/** The files the engine needs, from the site's manifest. */
interface TrList {
  files: { url: string; bytes: number; sha256: string }[];
  wasm: { url: string; bytes: number; sha256: string };
}
