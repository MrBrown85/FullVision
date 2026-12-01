// @ts-check
/* The sound on its way to the encoder (docs/plans/audio-submissions-plan.md, slice A12), pure and unit tested
   (tests/audio-squeeze-pcm.test.js):

   Resampler   any rate to Opus's 48 kHz, a slice at a time, carrying its place from slice to slice so the
               joins are seamless. Linear between samples; when the file's rate is higher than 48 kHz each
               sample is first averaged with its neighbours, so sound above what 48 kHz can hold does not
               fold back as noise.
   Framer      cuts the stream into 960-sample (20 ms) frames; the last is filled with silence.
   Levels      the loudest sample of each frame, kept as the sound goes by, so the waveform's bars and the
               length come out of the same pass as the encoding (no second decode). bars() matches
               AudioPeaks.fromBuffer: the loudest sound in each bar, the loudest bar at 100.
   budget / fitsWhole   how much a device may spend decoding a whole file at once, for a file that cannot be
               read a slice at a time (decodeAudioData holds the file and all of its decoded sound).
   keepSmaller the rule that a squeeze which made the file bigger keeps the original. */
(function (root) {
  'use strict';
  var RATE = 48000;
  var FRAME = 960;
  var MB = 1024 * 1024;

  class Resampler {
    /** @param {number} from @param {number} [to] */
    constructor(from, to) {
      this.from = from;
      this.to = to || RATE;
      this.step = this.from / this.to;
      this.pos = 0; // where the next output sample is, counted from `last`
      this.last = 0; // the previous slice's final sample
      this.started = false;
      this.width = this.step > 1 ? Math.ceil(this.step) : 1; // the averaging window when going down
      /** @type {number[]} */
      this.hist = [];
    }

    /** Averages each sample with the ones before it (only when going down). @param {Float32Array} x */
    _smooth(x) {
      if (this.width <= 1) return x;
      var out = new Float32Array(x.length);
      var h = this.hist;
      var sum = h.reduce((a, b) => a + b, 0);
      for (var i = 0; i < x.length; i++) {
        h.push(x[i]);
        sum += x[i];
        if (h.length > this.width) sum -= /** @type {number} */ (h.shift());
        out[i] = sum / h.length;
      }
      return out;
    }

    /** The next slice at the new rate. @param {Float32Array} input @returns {Float32Array} */
    push(input) {
      if (this.step === 1) return input;
      var x = this._smooth(input);
      if (!x.length) return new Float32Array(0);
      if (!this.started) {
        this.started = true;
        this.last = x[0];
        this.pos = 1; // the first output sample is the first input sample, at index 1 of [last, ...x]
      }
      var n = x.length; // [last, x0 … x(n-1)]: indices 0 … n
      var count = Math.max(0, Math.floor((n - this.pos) / this.step) + 1);
      if (this.pos > n) count = 0;
      var out = new Float32Array(count);
      var p = this.pos;
      for (var k = 0; k < count; k++, p += this.step) {
        var i = Math.floor(p);
        var f = p - i;
        var a = i === 0 ? this.last : x[i - 1];
        var b = i >= n ? x[n - 1] : x[i];
        out[k] = a + (b - a) * f;
      }
      this.pos = p - n;
      this.last = x[n - 1];
      return out;
    }
  }

  class Framer {
    /** @param {(frame: Float32Array) => void} onFrame */
    constructor(onFrame) {
      this.onFrame = onFrame;
      this.buf = new Float32Array(FRAME);
      this.fill = 0;
      this.samples = 0;
    }

    /** @param {Float32Array} x */
    push(x) {
      this.samples += x.length;
      for (var i = 0; i < x.length;) {
        var take = Math.min(FRAME - this.fill, x.length - i);
        this.buf.set(x.subarray(i, i + take), this.fill);
        this.fill += take;
        i += take;
        if (this.fill === FRAME) {
          this.onFrame(this.buf);
          this.buf = new Float32Array(FRAME);
          this.fill = 0;
        }
      }
    }

    /** The last frame, filled with silence. @param {number} [extra] silent samples to add first (the encoder's look-ahead) */
    flush(extra) {
      var pad = Math.max(0, extra || 0);
      if (pad) (this.push(new Float32Array(pad)), (this.samples -= pad));
      if (this.fill) {
        this.buf.fill(0, this.fill);
        this.onFrame(this.buf);
        this.fill = 0;
      }
    }
  }

  class Levels {
    constructor() {
      this.list = new Float32Array(4096);
      this.n = 0;
    }

    /** The loudest sample of one frame. @param {Float32Array} frame */
    add(frame) {
      var m = 0;
      for (var i = 0; i < frame.length; i++) {
        var v = frame[i] < 0 ? -frame[i] : frame[i];
        if (v > m) m = v;
      }
      if (this.n === this.list.length) {
        var grown = new Float32Array(this.list.length * 2);
        grown.set(this.list);
        this.list = grown;
      }
      this.list[this.n++] = m;
    }

    /** Bars 0–100, the loudest at 100. @param {number} count */
    bars(count) {
      var data = this.list.subarray(0, this.n);
      var bars = Math.max(1, Math.min(count, data.length || 1));
      var raw = [];
      var top = 0;
      for (var b = 0; b < bars; b++) {
        var lo = Math.floor((b * data.length) / bars);
        var hi = Math.floor(((b + 1) * data.length) / bars);
        var m = 0;
        for (var i = lo; i < hi; i++) if (data[i] > m) m = data[i];
        raw.push(m);
        if (m > top) top = m;
      }
      var scale = top > 0 ? 100 / top : 0;
      return raw.map(m => Math.round(m * scale));
    }
  }

  /**
   * How many bytes this device may spend decoding a whole file at once. navigator.deviceMemory (Chrome, Edge,
   * Opera; not Safari or Firefox) gives the device's memory in GB, rounded and at most 8: an eighth of it, at
   * most 1 GB. A device that does not say (every iPhone and iPad) gets 256 MB, which an iPhone's tab holds.
   * @param {number | undefined} deviceMemoryGb
   */
  function budget(deviceMemoryGb) {
    var gb = Number(deviceMemoryGb) || 0;
    if (!(gb > 0)) return 256 * MB;
    return Math.min(1024 * MB, Math.max(64 * MB, (gb * 1024 * MB) / 8));
  }

  /**
   * The memory a whole-file decode takes: twice the file's bytes (the file, and the copy decodeAudioData is
   * given), and three times its sound as 32-bit floats at `rate` for every channel. Measured, not guessed:
   * on a Mac in Chromium a 10-minute stereo MP3 (9.2 MB, 230 MB of sound at 48 kHz) took 673 MB more of the
   * tab's memory while it decoded, 2.9 times its sound (e2e/audio-squeeze-numbers.spec.js).
   * @param {number} fileBytes @param {number} ms @param {number} [channels] @param {number} [rate]
   */
  function wholeDecodeBytes(fileBytes, ms, channels, rate) {
    var sound = (Math.max(0, ms) / 1000) * (rate || RATE) * (channels || 2) * 4;
    return Math.ceil(fileBytes * 2 + sound * 3);
  }

  /** @param {number} fileBytes @param {number} ms @param {number} limit @param {number} [channels] */
  function fitsWhole(fileBytes, ms, limit, channels) {
    return ms > 0 && wholeDecodeBytes(fileBytes, ms, channels) <= limit;
  }

  /** A squeeze that is not smaller than the original keeps the original. @param {number} bytesIn @param {number} bytesOut */
  function keepSmaller(bytesIn, bytesOut) {
    return bytesOut > 0 && bytesOut < bytesIn ? 'squeezed' : 'original';
  }

  root.AudioSqueezeStream = {
    Resampler: Resampler,
    Framer: Framer,
    Levels: Levels,
    budget: budget,
    wholeDecodeBytes: wholeDecodeBytes,
    fitsWhole: fitsWhole,
    keepSmaller: keepSmaller,
  };
})(typeof self !== 'undefined' ? self : /** @type {any} */ (globalThis));
