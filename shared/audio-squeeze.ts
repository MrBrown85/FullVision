// @ts-check
/* AudioSqueeze: any recording made smaller on the device, as Opus in WebM, before it goes up
   (docs/plans/audio-submissions-plan.md, slice A12; the board's call 8: "a 284 MB WAV goes up as about 6 MB").
   And the other half of one format on every device: a stored Opus file decoded here for a device that cannot
   play it (AudioOutput.playable asks toWav).

   AudioSqueeze.supported()
   AudioSqueeze.squeeze(fileOrBlob, { onProgress, onPiece, signal, always, forceWasm })
       → Promise<{ blob, mime: 'audio/webm', ms, peaks, bytesIn, bytesOut, encoder: 'webcodecs' | 'wasm' }>
       onProgress(0–1); onPiece(Uint8Array) for each piece as it is made (the pieces end to end are `blob`).
       Rejects with an Error whose `code` is: 'unsupported', 'cancelled' (the signal), 'memory' (decoding the
       whole file would need more than this device can safely hold), 'unreadable', 'bigger' (the squeezed file
       is not smaller than the original; `always` turns this off), or 'failed'. Every rejection means: use the
       original, as it is.
   AudioSqueeze.isOpus(mime)        a type that is already Opus (left exactly as recorded)
   AudioSqueeze.canUnpack(mime)     a type toWav can decode
   AudioSqueeze.toWav(blob)         → Promise<Blob> a 24 kHz mono WAV of a stored Opus file

   How the sound is read (memory is the hard part; facts checked Dec 1 2026 against MDN, not from memory):
   - WAV and AIFF: the header here, then the worker reads the File a slice at a time (Blob.slice and
     arrayBuffer work in a worker: MDN, "Web APIs available in workers"). Memory stays flat at any size.
   - Everything else (MP3, M4A/AAC, Ogg, FLAC, a video's sound track): decodeAudioData, the one decoder every
     browser has for a whole file. It holds the file's bytes and all of its decoded sound at once (MDN,
     BaseAudioContext.decodeAudioData), so the length is read first from an <audio> element's metadata and
     the decode is refused above AudioSqueezeStream.budget. The decoded sound then goes to the worker one
     second at a time, each slice answered before the next is sent. WebCodecs' AudioDecoder would stream these
     too, but it decodes packets, not files: each container needs its own reader (not in this slice).
   - The worker is a same-origin file (worker-src 'self'); no blob: worker. One worker per job, ended with it. */
export const AudioSqueeze = (function () {
  const WORKER = '/shared/audio-squeeze-worker.js';
  const SECOND = 48000;
  const PROBE_MS = 8000;
  const STALL_MS = 15000; // a job that says nothing for this long has stalled: it is given up, and the original goes up
  const PLAY_SMALL_MS = 30 * 60000; // the longest part a small device decodes to play (16 kHz WAV: 58 MB)
  const PLAY_MAX_MS = 3 * 3600000;
  let seq = 0;
  let lane: Promise<unknown> = Promise.resolve();

  /**
   * Runs `job` after every job before it has ended, however it ended.
   **/
  function sqQueue<T>(job: () => Promise<T>): Promise<T> {
    const run = lane.then(job, job);
    lane = run.catch(() => {});
    return run;
  }

  /** A phone or tablet (AudioSqueezeStream.isSmall): a compressed file is never decoded whole on one. */
  function sqSmall() {
    const S = window.AudioSqueezeStream;
    const gb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    return S ? S.isSmall(gb) : !(Number(gb) > 4);
  }

  /** An iPad, including one that says it is a Mac (iPadOS 13 and later), for the words a student sees. */
  function sqIsIpad() {
    const n = navigator;
    return /iPad/.test(n.userAgent || '') || (/Macintosh/.test(n.userAgent || '') && n.maxTouchPoints > 1);
  }

  function sqFail(code: string, message?: string) {
    return Object.assign(new Error(message || code), { code: code });
  }

  function sqSupported() {
    const w = window;
    return (
      typeof Worker === 'function' &&
      typeof WebAssembly === 'object' &&
      typeof Blob === 'function' &&
      typeof Blob.prototype.arrayBuffer === 'function' &&
      !!w.AudioSqueezePcm &&
      !!w.AudioSqueezeStream
    );
  }

  function sqIsOpus(mime: string | undefined) {
    const t = String(mime || '').toLowerCase();
    return /opus/.test(t) || /^audio\/(webm|ogg)\b/.test(t);
  }

  function sqCanUnpack(mime: string | undefined) {
    return sqIsOpus(mime) && typeof Worker === 'function' && typeof WebAssembly === 'object';
  }

  /** The WAV or AIFF header of a file, or null: read from its first bytes, more if the header runs on.*/
  async function sqHeaderOf(file: Blob) {
    const P = window.AudioSqueezePcm;
    let want = 65536;
    for (let tries = 0; tries < 4; tries++) {
      const head = new Uint8Array(await file.slice(0, Math.min(file.size, want)).arrayBuffer());
      const h = P.parse(head, file.size);
      if (!h || !('more' in h)) return h;
      if (h.more <= want || h.more > 4 * 1024 * 1024) return null;
      want = h.more + 65536;
    }
    return null;
  }

  /** The header, with any chunks after the sound taken off when the file did not say where its sound ends.*/
  async function sqHeader(file: Blob) {
    const h = await sqHeaderOf(file);
    if (!h || !h.guessed) return h;
    const from = Math.max(h.dataStart, file.size - 65536);
    const tail = new Uint8Array(await file.slice(from).arrayBuffer());
    return window.AudioSqueezePcm.trimTail(h, tail, from, file.size);
  }

  /**
   * A job in a worker of its own. `begin` posts the first messages; the answer is the 'done' message.
   **/
  type SqWorkerDone = {
    pieces: BlobPart[];
    ms: number;
    peaks: number[];
    encoder: 'webcodecs' | 'wasm';
    workMs: number;
    blob: Blob;
  };
  /** The options of one squeeze, and where its progress starts (0.1 once the file is decoded here). */
  type SqOpts = AudioSqueezeOpts & { base?: number };
  function sqInWorker(o: SqOpts, begin: (w: Worker, id: string) => void) {
    const id = 'sq' + seq++;
    const worker = new Worker(WORKER);
    const pieces: Uint8Array[] = [];
    const acks = [] as (() => void)[];
    const job = { worker: worker, id: id, ack: () => new Promise(r => acks.push(r as () => void)) };
    const done = new Promise<SqWorkerDone>(function (resolve, reject) {
      const end = (v: SqWorkerDone | Error, bad: boolean) => (
        worker.terminate(),
        off(),
        bad ? reject(v) : resolve(v as SqWorkerDone)
      );
      const abort = () => end(sqFail('cancelled'), true);
      let timer = 0;
      const alive = () => (
        clearTimeout(timer),
        (timer = setTimeout(() => end(sqFail('stalled'), true), o.stallMs || STALL_MS))
      );
      const off = () => (clearTimeout(timer), o.signal && o.signal.removeEventListener('abort', abort));
      alive();
      if (o.signal) o.signal.addEventListener('abort', abort);
      worker.onerror = () => end(sqFail('failed', 'worker'), true);
      worker.onmessage = function (e) {
        const m = e.data || {};
        alive();
        if (m.type === 'piece') (pieces.push(m.bytes), o.onPiece && o.onPiece(m.bytes));
        else if (m.type === 'progress') o.onProgress && o.onProgress(o.base! + (1 - o.base!) * (m.done / m.total));
        else if (m.type === 'ack') (acks.shift() || (() => {}))();
        else if (m.type === 'done' || m.type === 'wav') end(Object.assign(m, { pieces: pieces }), false);
        else if (m.type === 'error') end(sqFail(m.code, m.message), true);
      };
    });
    begin(worker, id);
    return { job: job, done: done };
  }

  /**
   * How long a file plays, from an <audio> element's metadata; 0 when it cannot tell.
   **/
  function sqLengthOf(file: Blob): Promise<number> {
    return new Promise(function (resolve) {
      const url = URL.createObjectURL(file);
      const el = document.createElement('audio');
      const end = (ms: number) => (clearTimeout(t), el.removeAttribute('src'), URL.revokeObjectURL(url), resolve(ms));
      const t = setTimeout(() => end(0), PROBE_MS);
      el.preload = 'metadata';
      el.onloadedmetadata = () => end(isFinite(el.duration) && el.duration > 0 ? Math.round(el.duration * 1000) : 0);
      el.onerror = () => end(0);
      el.src = url;
    });
  }

  /**
   * The whole file decoded, at 48 kHz; given up after STALL_MS.
   **/
  function sqDecodeAll(bytes: ArrayBuffer): Promise<AudioBuffer> {
    const w = window as Window & {
      OfflineAudioContext?: typeof OfflineAudioContext;
      webkitOfflineAudioContext?: typeof OfflineAudioContext;
    };
    const Off = w.OfflineAudioContext || w.webkitOfflineAudioContext;
    if (!Off) return Promise.reject(sqFail('unsupported'));
    const ctx = new Off(1, 1, SECOND);
    return new Promise(function (resolve, reject) {
      const no = () => reject(sqFail('unreadable'));
      setTimeout(() => reject(sqFail('stalled')), STALL_MS);
      try {
        const p = ctx.decodeAudioData(bytes, resolve, no);
        if (p && typeof p.then === 'function') p.then(resolve, no);
      } catch (e) {
        no();
      }
    });
  }

  /**
   * One second of decoded sound, every channel averaged.
   **/
  function sqMonoSlice(buf: AudioBuffer, from: number, to: number) {
    const out = new Float32Array(to - from);
    const n = buf.numberOfChannels;
    for (let c = 0; c < n; c++) {
      const d = buf.getChannelData(c);
      for (let i = from; i < to; i++) out[i - from] += d[i] / n;
    }
    return out;
  }

  /**
   * A file the worker cannot read a slice at a time: checked against memory, decoded here, sent in slices.
   **/
  async function sqViaDecode(file: Blob, o: SqOpts) {
    if (sqSmall()) throw sqFail('small');
    // A file its <audio> element cannot open (AAC in Chromium) may still decode: its length is then taken as if it
    // were 32 kbps, longer than any real file of its size, so the memory check errs on the safe side.
    const ms = (await sqLengthOf(file)) || file.size / 4;
    const limit = window.AudioSqueezeStream.budget((navigator as Navigator & { deviceMemory?: number }).deviceMemory);
    if (!window.AudioSqueezeStream.fitsWhole(file.size, ms, limit)) throw sqFail('memory');
    const buf = await sqDecodeAll(await file.arrayBuffer());
    if (o.signal && o.signal.aborted) throw sqFail('cancelled');
    o.base = 0.1;
    const run = sqInWorker(o, (w, id) =>
      w.postMessage({
        type: 'begin',
        id: id,
        rate: buf.sampleRate,
        durationMs: buf.duration * 1000,
        forceWasm: !!o.forceWasm,
      }),
    );
    let stopped = false;
    run.done.catch(() => (stopped = true));
    const step = buf.sampleRate;
    for (let at = 0; at < buf.length && !stopped; at += step) {
      const data = sqMonoSlice(buf, at, Math.min(buf.length, at + step));
      run.job.worker.postMessage({ type: 'pcm', id: run.job.id, data: data }, [data.buffer]);
      await Promise.race([run.job.ack(), run.done.catch(() => {})]);
      if (o.onProgress) o.onProgress(o.base + (1 - o.base) * (Math.min(buf.length, at + step) / buf.length));
    }
    if (!stopped) run.job.worker.postMessage({ type: 'end', id: run.job.id });
    return run.done;
  }

  async function sqViaSlices(file: Blob, o: SqOpts, header: Awaited<ReturnType<typeof sqHeader>>) {
    o.base = 0;
    return sqInWorker(o, (w, id) =>
      w.postMessage({ type: 'file', id: id, file: file, header: header, forceWasm: !!o.forceWasm }),
    ).done;
  }

  async function sqSqueeze(file: Blob, opts: AudioSqueezeOpts): Promise<AudioSqueezeResult> {
    const o = Object.assign({}, opts || {});
    if (!sqSupported()) throw sqFail('unsupported');
    if (o.signal && o.signal.aborted) throw sqFail('cancelled');
    const header = await sqHeader(file);
    if (header && (header.frames / header.rate) * 1000 > PLAY_MAX_MS) throw sqFail('long');
    const m = await sqQueue(() => {
      if (o.signal && o.signal.aborted) throw sqFail('cancelled');
      return header ? sqViaSlices(file, o, header) : sqViaDecode(file, o);
    });
    const blob = new Blob(m.pieces, { type: 'audio/webm' });
    if (!o.always && window.AudioSqueezeStream.keepSmaller(file.size, blob.size) === 'original') throw sqFail('bigger');
    return {
      blob: blob,
      mime: 'audio/webm' as 'audio/webm',
      ms: m.ms,
      peaks: m.peaks,
      bytesIn: file.size,
      bytesOut: blob.size,
      encoder: m.encoder,
      workMs: m.workMs,
    };
  }

  /**
   * A stored Opus file as a 16 kHz WAV this device can play. Refused with code 'long' past 30 minutes on a phone or
   * tablet (3 hours elsewhere), so a long part never holds more of a phone's memory than it has.
   **/
  function sqToWav(blob: Blob): Promise<Blob> {
    if (!sqCanUnpack(blob.type || 'audio/webm')) return Promise.reject(sqFail('unsupported'));
    const maxMs = sqSmall() ? PLAY_SMALL_MS : PLAY_MAX_MS;
    return sqQueue(
      () =>
        sqInWorker({ base: 0 }, (w, id) => w.postMessage({ type: 'unpack', id: id, blob: blob, maxMs: maxMs })).done,
    ).then(
      m => m.blob,
      e => {
        if (e && e.code === 'long') e.words = 'This part is too long to play on this device. Play it on a computer.';
        throw e;
      },
    );
  }

  return {
    supported: sqSupported,
    squeeze: sqSqueeze,
    isOpus: sqIsOpus,
    canUnpack: sqCanUnpack,
    toWav: sqToWav,
    headerOf: sqHeader,
    small: sqSmall,
    isIpad: sqIsIpad,
    MAX_MS: PLAY_MAX_MS,
  };
})();

window.AudioSqueeze = AudioSqueeze; // bridge until the classic files that read it import it
