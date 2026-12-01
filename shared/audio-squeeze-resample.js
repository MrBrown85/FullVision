// @ts-check
/* Any sample rate to Opus's 48 kHz (docs/plans/audio-submissions-plan.md, slice A12), a slice at a time, the
   joins seamless. Pure and unit tested (tests/audio-squeeze-resample.test.js), loaded by the squeeze worker.

   A windowed-sinc low-pass (Kaiser window, beta 7.86 for about 80 dB), evaluated at each output sample's place
   from a table of the kernel with linear steps between its points. Its cut-off is 46% of the lower of the two
   rates, so:
   - going up (an 8 kHz phone file, 44.1 kHz music), the copies of the sound that would appear above the file's
     own top frequency are removed;
   - going down (96 kHz from a recorder), sound above 24 kHz is removed before it can fold back.
   The test measures both: a tone's image going up and a high tone's fold-back going down, each held below
   -60 dB. Sound up to about 42% of the lower rate (20 kHz at 48 kHz, 3.4 kHz from an 8 kHz file) passes.

   push(x) gives what is ready; flush() gives the rest, so the output is the input's length at the new rate. */
(function (root) {
  'use strict';
  var OUT = 48000;
  var ZEROS = 32; // the kernel reaches this many samples of the lower rate either side
  var STEPS = 256; // table points per input sample at the lower rate
  var BETA = 7.86;
  var CUT = 0.46; // cut-off, as a share of the lower rate

  /** The zeroth modified Bessel function, for the Kaiser window. @param {number} x */
  function bessel0(x) {
    var sum = 1;
    var term = 1;
    for (var k = 1; k < 30; k++) {
      term *= (x / (2 * k)) * (x / (2 * k));
      sum += term;
      if (term < 1e-12 * sum) break;
    }
    return sum;
  }

  /** The kernel from 0 to ZEROS (in samples of the lower rate), STEPS points to each. */
  function kernel() {
    var n = ZEROS * STEPS;
    var t = new Float32Array(n + 2);
    var norm = bessel0(BETA);
    for (var i = 0; i <= n; i++) {
      var x = i / STEPS;
      var s = x === 0 ? 2 * CUT : Math.sin(2 * Math.PI * CUT * x) / (Math.PI * x);
      var r = x / ZEROS;
      t[i] = (s * bessel0(BETA * Math.sqrt(Math.max(0, 1 - r * r)))) / norm;
    }
    return t;
  }
  /** @type {Float32Array | null} */
  var TABLE = null;

  class Resampler {
    /** @param {number} from @param {number} [to] */
    constructor(from, to) {
      this.from = from;
      this.to = to || OUT;
      this.step = from / this.to; // input samples per output sample
      this.scale = Math.min(1, this.to / from); // the kernel is widened this much when going down
      this.reach = Math.ceil(ZEROS / this.scale); // input samples either side
      this.buf = new Float32Array(this.reach); // the history, starting with silence
      this.t = this.reach; // where the next output sample is, in `buf`
      this.inCount = 0;
      this.outCount = 0;
      if (!TABLE) TABLE = kernel();
    }

    /** One output sample at position `c` of `buf`. @param {number} c */
    _at(c) {
      var T = /** @type {Float32Array} */ (TABLE);
      var buf = this.buf;
      var lo = Math.max(0, Math.ceil(c - this.reach));
      var hi = Math.min(buf.length - 1, Math.floor(c + this.reach));
      var per = STEPS * this.scale;
      var max = ZEROS * STEPS;
      var sum = 0;
      for (var j = lo; j <= hi; j++) {
        var p = Math.abs(c - j) * per;
        if (p >= max) continue;
        var i = p | 0;
        var f = p - i;
        sum += buf[j] * (T[i] + (T[i + 1] - T[i]) * f);
      }
      return sum * this.scale;
    }

    /** Every output sample whose kernel is wholly in `buf`; then the history is cut back. */
    _run() {
      var out = [];
      while (this.t + this.reach < this.buf.length) {
        out.push(this._at(this.t));
        this.t += this.step;
      }
      var drop = Math.max(0, Math.floor(this.t) - this.reach);
      if (drop) {
        this.buf = this.buf.slice(drop);
        this.t -= drop;
      }
      this.outCount += out.length;
      return Float32Array.from(out);
    }

    /** @param {Float32Array} x */
    _append(x) {
      var next = new Float32Array(this.buf.length + x.length);
      next.set(this.buf);
      next.set(x, this.buf.length);
      this.buf = next;
    }

    /** The next slice at the new rate. @param {Float32Array} x @returns {Float32Array} */
    push(x) {
      if (this.from === this.to) return x;
      this.inCount += x.length;
      this._append(x);
      return this._run();
    }

    /** What is left: the input's length at the new rate, to the sample. @returns {Float32Array} */
    flush() {
      if (this.from === this.to) return new Float32Array(0);
      var want = Math.round((this.inCount * this.to) / this.from);
      this._append(new Float32Array(this.reach + 1));
      var rest = this._run();
      var keep = Math.max(0, want - (this.outCount - rest.length));
      this.outCount = want;
      return rest.subarray(0, Math.min(rest.length, keep));
    }
  }

  root.AudioSqueezeResample = { Resampler: Resampler, CUT: CUT };
})(typeof self !== 'undefined' ? self : /** @type {any} */ (globalThis));
