// @ts-check
/* The squeeze worker (docs/plans/audio-submissions-plan.md, slice A12; started by shared/audio-squeeze.js, one
   worker per job, ended when the job ends so its memory goes with it).

   Messages in:
     { type: 'file', id, file, header, forceWasm }  a WAV or AIFF File, read here a slice at a time
     { type: 'begin', id, rate, durationMs, forceWasm }, then { type: 'pcm', id, data: Float32Array } (mono, at
       `rate`) as many times as needed, then { type: 'end', id }: sound the page decoded. Each 'pcm' is answered
       with 'ack', so the page sends the next slice only when this one is in, and memory stays flat.
     { type: 'cancel', id }
     { type: 'unpack', id, blob }  a stored Opus file to decode for a device that cannot play it
   Messages out:
     { type: 'progress', id, done, total }  { type: 'piece', id, bytes }  { type: 'ack', id }
     { type: 'done', id, ms, peaks, encoder, bytesOut }  { type: 'wav', id, blob, ms }
     { type: 'error', id, code, message }   code: 'cancelled', 'not_opus', 'failed' */
(function () {
  /** @type {any} */
  var scope = self;
  scope.importScripts(
    '/shared/audio-squeeze-pcm.js',
    '/shared/audio-squeeze-stream.js',
    '/shared/audio-squeeze-webm.js',
    '/shared/audio-squeeze-read.js',
    '/shared/audio-squeeze-opus.js',
  );
  var Pcm = scope.AudioSqueezePcm;
  var St = scope.AudioSqueezeStream;
  var Webm = scope.AudioSqueezeWebm;
  var Opus = scope.AudioSqueezeOpus;
  var BARS = 240;
  var PLAY_RATE = 24000; // what a device that cannot play Opus is given: 24 kHz mono WAV
  /** @type {Record<string, any>} */
  var jobs = {};

  /** @param {any} msg @param {Transferable[]} [move] */
  function sqPost(msg, move) {
    scope.postMessage(msg, move || []);
  }

  /** @param {string} code */
  function sqStop(code) {
    return Object.assign(new Error(code), { code: code });
  }

  /** The encoder this job uses: the browser's own when it has the right one, else libopus. @param {any} job @param {any} writer */
  function sqEncoderFor(job, writer) {
    /** @param {Uint8Array} data @param {number} at */
    var onPacket = (data, at) => writer.packet(data, Math.round(at));
    var head = { preSkip: 312, inputRate: job.rate, durationMs: job.durationMs };
    return (job.forceWasm ? Promise.resolve(false) : Opus.hasNative()).then(function (/** @type {boolean} */ native) {
      if (!native)
        return Opus.wasmEncoder(onPacket).then(function (/** @type {any} */ enc) {
          writer.open(Object.assign(head, { preSkip: enc.preSkip }));
          return enc;
        });
      var enc = Opus.nativeEncoder(onPacket, function (/** @type {number} */ preSkip) {
        enc.preSkip = preSkip;
        writer.open(Object.assign(head, { preSkip: preSkip }));
      });
      return enc;
    });
  }

  /** Starts a job's pipeline: resampler → frames → encoder → WebM pieces. @param {any} job */
  function sqOpen(job) {
    job.writer = new Webm.WebmWriter(function (/** @type {Uint8Array} */ piece) {
      sqPost({ type: 'piece', id: job.id, bytes: piece }, [piece.buffer]);
    });
    job.resampler = new St.Resampler(job.rate);
    job.levels = new St.Levels();
    /** @type {Float32Array[]} */
    job.frames = [];
    job.framer = new St.Framer(function (/** @type {Float32Array} */ f) {
      job.frames.push(f);
    });
    return sqEncoderFor(job, job.writer).then(function (/** @type {any} */ enc) {
      job.enc = enc;
    });
  }

  /** Encodes the frames waiting, in order. @param {any} job */
  async function sqDrain(job) {
    while (job.frames.length) {
      if (job.cancelled) throw sqStop('cancelled');
      var f = job.frames.shift();
      job.levels.add(f);
      await job.enc.encode(f);
    }
  }

  /** @param {any} job @param {Float32Array} mono */
  function sqFeed(job, mono) {
    job.framer.push(job.resampler.push(mono));
    return sqDrain(job);
  }

  /** The end: the encoder's look-ahead filled with silence, the last cluster, the answer. @param {any} job */
  async function sqFinish(job) {
    var samples = job.framer.samples;
    job.framer.flush(Math.max(0, job.enc.preSkip));
    await sqDrain(job);
    await job.enc.flush();
    job.writer.end();
    job.enc.close();
    sqPost({
      type: 'done',
      id: job.id,
      ms: Math.round(samples / 48),
      peaks: job.levels.bars(BARS),
      encoder: job.enc.kind,
      bytesOut: job.writer.bytes,
    });
  }

  /** A WAV or AIFF file, a slice at a time. @param {any} m */
  async function sqFromFile(m) {
    var h = m.header;
    var job = sqStart(m, h.rate, (h.frames / h.rate) * 1000);
    await sqOpen(job);
    var count = Pcm.sliceCount(h);
    for (var i = 0; i < count; i++) {
      if (job.cancelled) throw sqStop('cancelled');
      var r = Pcm.sliceAt(h, i);
      var bytes = new Uint8Array(await m.file.slice(r.from, r.to).arrayBuffer());
      await sqFeed(job, Pcm.toMono(bytes, h));
      sqPost({ type: 'progress', id: m.id, done: i + 1, total: count });
    }
    await sqFinish(job);
  }

  /** @param {any} m @param {number} rate @param {number} durationMs */
  function sqStart(m, rate, durationMs) {
    var job = {
      id: m.id,
      rate: rate,
      durationMs: durationMs,
      forceWasm: !!m.forceWasm,
      cancelled: false,
      chain: Promise.resolve(),
    };
    jobs[m.id] = job;
    return job;
  }

  /** A stored Opus file as a 24 kHz mono WAV, for a device that cannot play it. @param {any} m */
  async function sqUnpack(m) {
    var b = new Uint8Array(await m.blob.arrayBuffer());
    var src = scope.AudioSqueezeRead.readOpus(b);
    b = new Uint8Array(0);
    var dec = await Opus.decoder(PLAY_RATE);
    var skip = Math.round((src.preSkip * PLAY_RATE) / 48000);
    /** @type {BlobPart[]} */
    var parts = [];
    var samples = 0;
    src.packets.forEach(function (/** @type {Uint8Array} */ p) {
      var pcm = dec.decode(p);
      if (skip >= pcm.length) return void (skip -= pcm.length);
      if (skip) ((pcm = pcm.subarray(skip)), (skip = 0));
      parts.push(pcm);
      samples += pcm.length;
    });
    dec.close();
    parts.unshift(sqWavHead(samples, PLAY_RATE));
    sqPost({
      type: 'wav',
      id: m.id,
      blob: new Blob(parts, { type: 'audio/wav' }),
      ms: Math.round((samples / PLAY_RATE) * 1000),
    });
  }

  /** A 44-byte header for 16-bit mono PCM. @param {number} samples @param {number} rate */
  function sqWavHead(samples, rate) {
    var v = new DataView(new ArrayBuffer(44));
    var put = (/** @type {number} */ at, /** @type {string} */ s) =>
      [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
    put(0, 'RIFF');
    v.setUint32(4, 36 + samples * 2, true);
    put(8, 'WAVEfmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    put(36, 'data');
    v.setUint32(40, samples * 2, true);
    return v.buffer;
  }

  /** Sound the page decoded arrives in slices; each is chained after the last. @param {any} m */
  function sqPcmMessage(m) {
    var job = jobs[m.id];
    if (m.type === 'begin') {
      job = sqStart(m, m.rate, m.durationMs);
      job.chain = sqOpen(job);
    } else if (!job) return;
    else if (m.type === 'pcm')
      job.chain = job.chain.then(() => sqFeed(job, m.data)).then(() => sqPost({ type: 'ack', id: m.id }));
    else if (m.type === 'end') job.chain = job.chain.then(() => sqFinish(job));
    job.chain = job.chain.catch(sqFail(m.id));
  }

  /** @param {string} id */
  function sqFail(id) {
    return function (/** @type {any} */ e) {
      var job = jobs[id];
      if (job && job.failed) return;
      if (job) job.failed = true;
      var code = (e && e.code) || (e && e.message === 'not_opus' ? 'not_opus' : 'failed');
      sqPost({ type: 'error', id: id, code: code, message: String((e && e.message) || e) });
    };
  }

  scope.onmessage = function (/** @type {MessageEvent} */ e) {
    var m = e.data || {};
    if (m.type === 'cancel') {
      if (jobs[m.id]) jobs[m.id].cancelled = true;
    } else if (m.type === 'file') sqFromFile(m).catch(sqFail(m.id));
    else if (m.type === 'unpack') sqUnpack(m).catch(sqFail(m.id));
    else sqPcmMessage(m);
  };
})();
