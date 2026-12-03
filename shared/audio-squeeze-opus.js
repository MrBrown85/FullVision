// @ts-check
/* The Opus encoders and decoder the squeeze worker uses (docs/plans/audio-submissions-plan.md, slice A12;
   loaded by shared/audio-squeeze-worker.js, never by a page).

   Two encoders, one shape ({ preSkip, encode(frame, atMs), flush() }, packets out by `onPacket`):
   - The browser's own (WebCodecs AudioEncoder, in a worker): Chrome and Edge 94, Firefox 130, Safari 26
     (MDN browser-compat-data, api/AudioEncoder.json, checked Dec 1 2026). Used only when
     AudioEncoder.isConfigSupported says this exact setting works: Opus, 48 kHz, mono, 32 kbps.
   - libopus compiled to WebAssembly (vendor/opus/README.md), everywhere else. Its C interface is called
     directly: opus_encoder_init, opus_encoder_ctl, opus_encode; and for the player, opus_decode.

   Setting, for both: 32 kbps, variable bit rate, mono, 20 ms frames, OPUS_APPLICATION_AUDIO. The audio
   application rather than VOIP because a recording can be a song made in GarageBand as well as a voice; libopus
   still finds speech and codes it as speech (its own signal analysis).

   The pages' policy has no 'wasm-unsafe-eval'. The worker has a policy of its own (netlify.toml): this site's files,
   and 'wasm-unsafe-eval' so the module compiles here and nowhere else. e2e/audio-squeeze-guards.spec.js serves
   the worker with that header in Chromium and WebKit, and shows the module will not compile without it. */
(function (root) {
  'use strict';
  var WASM = '/vendor/opus/opus.wasm';
  var RATE = 48000;
  var BITRATE = 32000;
  var APP_AUDIO = 2049;
  var SET_BITRATE = 4002;
  var GET_LOOKAHEAD = 4027;
  var MAX_PACKET = 4000;

  /** @type {Promise<any> | null} */
  var loading = null;

  /**
   * Every import the module asks for, as a function that does nothing. libopus itself needs none; Emscripten adds
   * a few stubs (fd_write and the like, for printing, which libopus never does), and which ones depends on the
   * build. So this works with the prebuilt file and with one built by scripts/build-opus-wasm.sh.
   * @param {WebAssembly.Module} mod
   */
  function stubs(mod) {
    /** @type {Record<string, Record<string, Function>>} */ var out = {};
    WebAssembly.Module.imports(mod).forEach(function (i) {
      if (i.kind !== 'function') throw new Error('wasm import ' + i.module + '.' + i.name);
      (out[i.module] = out[i.module] || {})[i.name] = () => 0;
    });
    return out;
  }

  /** The WebAssembly module's exports, compiled once per worker. */
  function wasm() {
    if (loading) return loading;
    loading = fetch(WASM)
      .then(r => {
        if (!r.ok) throw new Error('wasm');
        return r.arrayBuffer();
      })
      .then(bytes => WebAssembly.compile(bytes))
      .then(mod => WebAssembly.instantiate(mod, /** @type {any} */ (stubs(mod))))
      .then(inst => {
        var ex = /** @type {any} */ (inst.exports);
        if (ex._initialize) ex._initialize();
        return ex;
      });
    return loading;
  }

  /** @param {number} code */
  function check(code) {
    if (code < 0) throw new Error('opus ' + code);
    return code;
  }

  /** libopus's encoder. @param {(data: Uint8Array, atMs: number) => void} onPacket */
  function wasmEncoder(onPacket) {
    return wasm().then(function (ex) {
      var st = ex.malloc(ex.opus_encoder_get_size(1));
      check(ex.opus_encoder_init(st, RATE, 1, APP_AUDIO));
      check(ex.opus_encoder_ctl_set(st, SET_BITRATE, BITRATE));
      var preSkip = ex.opus_encoder_ctl_get(st, GET_LOOKAHEAD);
      var pcm = ex.malloc(960 * 2);
      var out = ex.malloc(MAX_PACKET);
      var n = 0;
      return {
        kind: 'wasm',
        preSkip: preSkip,
        /** @param {Float32Array} frame */
        encode: function (frame) {
          var view = new Int16Array(ex.memory.buffer, pcm, frame.length);
          for (var i = 0; i < frame.length; i++) {
            var s = frame[i] > 1 ? 1 : frame[i] < -1 ? -1 : frame[i];
            view[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
          }
          var len = check(ex.opus_encode(st, pcm, frame.length, out, MAX_PACKET));
          onPacket(new Uint8Array(ex.memory.buffer, out, len).slice(), (n++ * frame.length * 1000) / RATE);
          return Promise.resolve();
        },
        flush: () => Promise.resolve(),
        close: function () {
          ex.free(st);
          ex.free(pcm);
          ex.free(out);
        },
      };
    });
  }

  var CONFIG = {
    codec: 'opus',
    sampleRate: RATE,
    numberOfChannels: 1,
    bitrate: BITRATE,
    opus: { frameDuration: 20000 },
  };

  /** Whether this worker has the browser's own Opus encoder for our setting. */
  function hasNative() {
    var AE = /** @type {any} */ (root).AudioEncoder;
    if (!AE || !AE.isConfigSupported || !(/** @type {any} */ (root).AudioData)) return Promise.resolve(false);
    return AE.isConfigSupported(CONFIG).then(
      (/** @type {any} */ r) => !!(r && r.supported),
      () => false,
    );
  }

  /** The pre-skip the browser's encoder says, from its OpusHead, or libopus's usual 312. @param {any} meta */
  function preSkipOf(meta) {
    var d = meta && meta.decoderConfig && meta.decoderConfig.description;
    if (!d) return 312;
    var b = d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
    return b.length >= 12 && String.fromCharCode.apply(null, Array.from(b.subarray(0, 8))) === 'OpusHead'
      ? b[10] | (b[11] << 8)
      : 312;
  }

  /** The browser's encoder. preSkip is known at its first packet; `onHead` is told then. @param {(data: Uint8Array, atMs: number) => void} onPacket @param {(preSkip: number) => void} onHead */
  function nativeEncoder(onPacket, onHead) {
    /** @type {any} */ var failed = null;
    var headed = false;
    var AE = /** @type {any} */ (root).AudioEncoder;
    var AD = /** @type {any} */ (root).AudioData;
    var enc = new AE({
      output: function (/** @type {any} */ chunk, /** @type {any} */ meta) {
        if (!headed) ((headed = true), onHead(preSkipOf(meta)));
        var data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        onPacket(data, chunk.timestamp / 1000);
      },
      error: (/** @type {any} */ e) => (failed = e || new Error('encoder')),
    });
    enc.configure(CONFIG);
    var n = 0;
    return {
      kind: 'webcodecs',
      preSkip: -1,
      /** @param {Float32Array} frame */
      encode: function (frame) {
        if (failed) return Promise.reject(failed);
        var ts = Math.round((n++ * frame.length * 1e6) / RATE);
        var data = new AD({
          format: 'f32',
          sampleRate: RATE,
          numberOfFrames: frame.length,
          numberOfChannels: 1,
          timestamp: ts,
          data: frame,
        });
        enc.encode(data);
        data.close();
        // Let the encoder catch up, so its queue never holds more than a second of sound.
        if (enc.encodeQueueSize < 50) return Promise.resolve();
        return new Promise(r => setTimeout(r, 5));
      },
      flush: () => enc.flush().then(() => (failed ? Promise.reject(failed) : undefined)),
      close: function () {
        try {
          enc.close();
        } catch (e) {
          /* closed */
        }
      },
    };
  }

  /** libopus's decoder, at `rate`, mono. @param {number} rate */
  function decoder(rate) {
    return wasm().then(function (ex) {
      var st = ex.malloc(ex.opus_decoder_get_size(1));
      check(ex.opus_decoder_init(st, rate, 1));
      var max = Math.round((rate * 120) / 1000);
      var inp = ex.malloc(MAX_PACKET * 2);
      var pcm = ex.malloc(max * 2);
      return {
        /** The packet's sound as 16-bit samples. @param {Uint8Array} packet */
        decode: function (packet) {
          new Uint8Array(ex.memory.buffer, inp, packet.length).set(packet.subarray(0, MAX_PACKET * 2));
          var n = check(ex.opus_decode(st, inp, Math.min(packet.length, MAX_PACKET * 2), pcm, max, 0));
          return new Int16Array(ex.memory.buffer, pcm, n).slice();
        },
        close: function () {
          ex.free(st);
          ex.free(inp);
          ex.free(pcm);
        },
      };
    });
  }

  root.AudioSqueezeOpus = {
    BITRATE: BITRATE,
    wasmEncoder: wasmEncoder,
    nativeEncoder: nativeEncoder,
    hasNative: hasNative,
    decoder: decoder,
  };
})(typeof self !== 'undefined' ? self : /** @type {any} */ (globalThis));
