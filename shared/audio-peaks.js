// @ts-check
/* The shape of a recording: bars for the waveform, its long silences, and
   how much quiet it starts and ends with (docs/plans/audio-submissions-plan.md,
   "The audio engine"). AudioPeaks.fromBlob decodes the file on the device
   with decodeAudioData; fromBuffer is the pure part, unit tested on a
   synthetic buffer. AudioPeaks.wav turns decoded sound into a WAV file, which
   AudioPlayer plays when the device cannot play the original.

   What the device can decode (checked Nov 30 2026 against WebKit's bug
   tracker and MDN, not from memory):
   - Chrome and Firefox decode WebM/Opus and Ogg/Opus with decodeAudioData.
   - Safari: WebM/Opus in decodeAudioData and <audio> was uneven from Safari
     15 to 17 (WebKit bugs 183852, 226922, 238546, 245428); reports say it is
     consistent from Safari 17.4. A 2026 bug (327697) says decodeAudioData
     still rejects some multi-channel Opus WebM. So a decode can fail on a
     real device: fromBlob rejects with code 'decode' and a plain message,
     and callers show the recording without bars instead of failing.
   - Old Safari has only the callback form of decodeAudioData, and
     webkitAudioContext; decode() handles both. */
export const AudioPeaks = (function () {
  var SILENCE_MS = 1500; // a silence is a quiet stretch longer than this
  var WINDOW_MS = 50; // loudness is measured over windows this long
  var QUIET = 0.01; // RMS under this (about -40 dBFS) is quiet

  /** @typedef {{ sampleRate:number, length:number, numberOfChannels:number, getChannelData(c:number):Float32Array }} BufferLike */

  /** The loudest sample of all channels at each index range, as one mono array of absolute values. @param {BufferLike} buf */
  function mono(buf) {
    var n = buf.numberOfChannels || 1;
    if (n === 1) return buf.getChannelData(0);
    var out = new Float32Array(buf.length);
    for (var c = 0; c < n; c++) {
      var d = buf.getChannelData(c);
      for (var i = 0; i < d.length; i++) out[i] = Math.max(out[i], Math.abs(d[i]));
    }
    return out;
  }

  /** Bars: the loudest sound in each slice, 0–100, the loudest bar at 100. @param {Float32Array} data @param {number} bars */
  function barsOf(data, bars) {
    var count = Math.max(1, Math.min(bars, data.length || 1));
    var raw = [];
    var top = 0;
    for (var b = 0; b < count; b++) {
      var lo = Math.floor((b * data.length) / count);
      var hi = Math.floor(((b + 1) * data.length) / count);
      var m = 0;
      for (var i = lo; i < hi; i++) {
        var v = Math.abs(data[i]);
        if (v > m) m = v;
      }
      raw.push(m);
      if (m > top) top = m;
    }
    var scale = top > 0 ? 100 / top : 0;
    return raw.map(function (m) {
      return Math.round(m * scale);
    });
  }

  /** Quiet windows, as booleans, one per WINDOW_MS. @param {Float32Array} data @param {number} rate */
  function quietWindows(data, rate) {
    var size = Math.max(1, Math.round((rate * WINDOW_MS) / 1000));
    var out = [];
    for (var lo = 0; lo < data.length; lo += size) {
      var hi = Math.min(data.length, lo + size);
      var sum = 0;
      for (var i = lo; i < hi; i++) sum += data[i] * data[i];
      out.push(Math.sqrt(sum / (hi - lo)) < QUIET);
    }
    return out;
  }

  /** Runs of quiet windows as [startMs, endMs], every length. @param {boolean[]} quiet @param {number} ms */
  function quietRuns(quiet, ms) {
    var runs = [];
    var start = -1;
    for (var w = 0; w <= quiet.length; w++) {
      if (w < quiet.length && quiet[w]) {
        if (start < 0) start = w;
      } else if (start >= 0) {
        runs.push([start * WINDOW_MS, Math.min(ms, w * WINDOW_MS)]);
        start = -1;
      }
    }
    return runs;
  }

  /**
   * The pure part: peaks, silences, lead and tail of decoded sound.
   * @param {BufferLike} buf @param {number} [bars]
   * @returns {{ ms:number, peaks:number[], silences:number[][], lead:number, tail:number }}
   */
  function fromBuffer(buf, bars) {
    var data = mono(buf);
    var ms = Math.round((buf.length / buf.sampleRate) * 1000);
    var runs = quietRuns(quietWindows(data, buf.sampleRate), ms);
    var first = runs[0];
    var last = runs[runs.length - 1];
    return {
      ms: ms,
      peaks: barsOf(data, bars || 400),
      silences: runs.filter(function (r) {
        return r[1] - r[0] > SILENCE_MS;
      }),
      lead: first && first[0] === 0 ? first[1] : 0,
      tail: last && last[1] >= ms ? ms - last[0] : 0,
    };
  }

  /** @param {string} message */
  function decodeError(message) {
    var err = /** @type {Error & { code?: string }} */ (new Error(message));
    err.code = 'decode';
    return err;
  }

  /** @type {AudioContext | null} */
  var ctx = null;
  /** One context for decoding, made on first use. */
  function context() {
    if (ctx) return ctx;
    var w = /** @type {any} */ (window);
    var Ctx = w.AudioContext || w.webkitAudioContext;
    if (!Ctx) throw decodeError('This device cannot read recordings.');
    ctx = /** @type {AudioContext} */ (new Ctx());
    return ctx;
  }

  /**
   * Decodes a file to sound. Rejects with code 'decode' when the device
   * cannot read it. Takes the callback and the Promise form, for old Safari.
   * @param {Blob} blob @returns {Promise<AudioBuffer>}
   */
  function decode(blob) {
    return blob.arrayBuffer().then(function (bytes) {
      return new Promise(function (resolve, reject) {
        var fail = function () {
          reject(decodeError('This device cannot read this recording.'));
        };
        var c;
        try {
          c = context();
        } catch (e) {
          reject(e);
          return;
        }
        try {
          var p = c.decodeAudioData(bytes, resolve, fail);
          if (p && typeof p.then === 'function') p.then(resolve, fail);
        } catch (e) {
          fail();
        }
      });
    });
  }

  /** @param {Blob} blob @param {number} [bars] */
  function fromBlob(blob, bars) {
    return decode(blob).then(function (buf) {
      return fromBuffer(buf, bars);
    });
  }

  /** @param {DataView} view @param {number} at @param {string} text */
  function ascii(view, at, text) {
    for (var i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i));
  }

  /**
   * Decoded sound as a 16-bit PCM WAV file (mono, or stereo when the sound
   * has two channels or more). @param {BufferLike} buf @returns {Blob}
   */
  function wav(buf) {
    var channels = Math.min(2, buf.numberOfChannels || 1);
    var length = buf.length;
    var bytes = new ArrayBuffer(44 + length * channels * 2);
    var view = new DataView(bytes);
    ascii(view, 0, 'RIFF');
    view.setUint32(4, 36 + length * channels * 2, true);
    ascii(view, 8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, buf.sampleRate, true);
    view.setUint32(28, buf.sampleRate * channels * 2, true);
    view.setUint16(32, channels * 2, true);
    view.setUint16(34, 16, true);
    ascii(view, 36, 'data');
    view.setUint32(40, length * channels * 2, true);
    var data = [];
    for (var c = 0; c < channels; c++) data.push(buf.getChannelData(c));
    var at = 44;
    for (var i = 0; i < length; i++) {
      for (var k = 0; k < channels; k++) {
        var s = Math.max(-1, Math.min(1, data[k][i]));
        view.setInt16(at, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        at += 2;
      }
    }
    return new Blob([bytes], { type: 'audio/wav' });
  }

  return {
    SILENCE_MS: SILENCE_MS,
    fromBlob: fromBlob,
    fromBuffer: fromBuffer,
    decode: decode,
    wav: wav,
  };
})();

window.AudioPeaks = AudioPeaks; // bridge until the classic files that read it import it
