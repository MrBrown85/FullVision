// @ts-check
/* The pure sums of squeezing a recording (docs/plans/audio-submissions-plan.md, slice A12): reading a WAV or
   AIFF file's header, turning a slice of its bytes into mono sound, changing the sample rate to Opus's 48 kHz,
   cutting the sound into 20 ms frames, the bars of the waveform, and how much memory decoding a whole file
   would take. No page, no worker, no storage: the page (shared/audio-squeeze.js) and the worker
   (shared/audio-squeeze-worker.js) both load it, and tests/audio-squeeze-pcm.test.js runs it.

   A WAV or AIFF file is read a slice at a time (SLICE bytes, cut on whole sample frames), so memory stays the
   same whatever the file's size. Headers seen in the wild and handled here: chunks before "fmt " or between
   "fmt " and "data" (LIST, bext, JUNK, iXML), odd-sized chunks with their pad byte, WAVE_FORMAT_EXTENSIBLE, a
   "data" size of 0 or 0xFFFFFFFF (a recorder that never went back to write it) or larger than the file (cut
   short), RF64, AIFF-C with 'NONE', 'sowt', 'fl32' or 'fl64', and 8, 16, 24 and 32-bit whole numbers and 32
   and 64-bit floats. Anything else (ADPCM, mu-law, A-law) answers null, and the page decodes it instead. */
(function (root) {
  'use strict';
  var RATE = 48000; // Opus's own rate
  var FRAME = 960; // 20 ms at 48 kHz, the frame every packet holds
  var SLICE = 1 << 20; // about a megabyte of the file at a time
  var MB = 1024 * 1024;

  /** @param {Uint8Array} b @param {number} at @param {string} text */
  function ascii(b, at, text) {
    if (b.length < at + text.length) return false;
    for (var i = 0; i < text.length; i++) if (b[at + i] !== text.charCodeAt(i)) return false;
    return true;
  }

  /** @param {Uint8Array} b @param {number} at */
  function tag(b, at) {
    return String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
  }

  /** An IEEE 754 80-bit extended number, as AIFF's COMM chunk gives the sample rate. @param {DataView} v @param {number} at */
  function extended(v, at) {
    var exp = v.getUint16(at) & 0x7fff;
    var hi = v.getUint32(at + 2);
    var lo = v.getUint32(at + 6);
    if (!exp && !hi && !lo) return 0;
    return (hi * Math.pow(2, 32) + lo) * Math.pow(2, exp - 16383 - 63);
  }

  /**
   * @typedef {{ container: 'wav' | 'aiff', format: 'int' | 'float', bits: number, channels: number, rate: number,
   *   little: boolean, signed8: boolean, block: number, dataStart: number, dataBytes: number, frames: number,
   *   guessed: boolean }} PcmHeader
   *  guessed: the file did not say how long its sound is, so it was taken to run to the end of the file (trimTail
   *  then takes off any chunks that follow it).
   */

  /** @param {any} fmt @param {number} dataStart @param {number} dataBytes @param {number} fileSize @returns {PcmHeader | null} */
  function finish(fmt, dataStart, dataBytes, fileSize) {
    if (!fmt || !(fmt.channels > 0) || !(fmt.rate >= 1000) || fmt.rate > 768000) return null;
    var okInt = fmt.format === 'int' && [8, 16, 24, 32].indexOf(fmt.bits) >= 0;
    var okFloat = fmt.format === 'float' && (fmt.bits === 32 || fmt.bits === 64);
    if (!okInt && !okFloat) return null;
    var block = (fmt.bits / 8) * fmt.channels;
    var room = Math.max(0, fileSize - dataStart);
    var guessed = !dataBytes || dataBytes >= 0xffffffff || dataBytes > room;
    var bytes = guessed ? room : dataBytes;
    bytes -= bytes % block;
    return {
      container: fmt.container,
      format: fmt.format,
      bits: fmt.bits,
      channels: fmt.channels,
      rate: fmt.rate,
      little: fmt.little,
      signed8: fmt.container === 'aiff',
      block: block,
      dataStart: dataStart,
      dataBytes: bytes,
      frames: bytes / block,
      guessed: guessed,
    };
  }

  // Chunks a recorder may write after the sound (WAV, little-endian sizes) when it never wrote the sound's size.
  var TRAILERS = [
    'LIST',
    'id3 ',
    'ID3 ',
    'bext',
    'iXML',
    'cue ',
    'smpl',
    'JUNK',
    'PAD ',
    'fact',
    'inst',
    'acid',
    '_PMX',
  ];

  /**
   * A header whose sound runs "to the end of the file" (guessed), with the chunks after the sound taken off: each
   * known chunk whose size ends exactly where the next one (or the file) does. `tail` is the file's last bytes,
   * starting at byte `tailStart`. Without this, a LIST chunk after the sound would be played as a burst of noise.
   * @param {PcmHeader} h @param {Uint8Array} tail @param {number} tailStart @param {number} fileSize @returns {PcmHeader}
   */
  function trimTail(h, tail, tailStart, fileSize) {
    if (!h.guessed || h.container !== 'wav') return h;
    var v = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
    var end = fileSize;
    for (var found = true; found;) {
      found = false;
      for (var i = Math.max(0, h.dataStart - tailStart); i + 8 <= end - tailStart; i++) {
        if (TRAILERS.indexOf(tag(tail, i)) < 0) continue;
        var size = v.getUint32(i + 4, true);
        var stop = tailStart + i + 8 + size;
        if (stop === end || stop + 1 === end) {
          end = tailStart + i;
          found = true;
          break;
        }
      }
    }
    var bytes = Math.min(h.dataBytes, Math.max(0, end - h.dataStart));
    bytes -= bytes % h.block;
    return Object.assign({}, h, { dataBytes: bytes, frames: bytes / h.block });
  }

  /** The "fmt " chunk's answer. @param {DataView} v @param {number} at @param {number} size */
  function wavFmt(v, at, size) {
    var code = v.getUint16(at, true);
    if (code === 0xfffe && size >= 26) code = v.getUint16(at + 24, true); // the subformat GUID's first two bytes
    var bits = v.getUint16(at + 14, true);
    var format = code === 1 ? 'int' : code === 3 ? 'float' : 'other';
    return {
      container: 'wav',
      format: format,
      bits: bits,
      channels: v.getUint16(at + 2, true),
      rate: v.getUint32(at + 4, true),
      little: true,
    };
  }

  /** @param {Uint8Array} b @param {number} fileSize @returns {PcmHeader | { more: number } | null} */
  function parseWav(b, fileSize) {
    var v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    var rf64 = ascii(b, 0, 'RF64');
    var big = 0;
    /** @type {any} */ var fmt = null;
    for (var at = 12; at + 8 <= b.length;) {
      var id = tag(b, at);
      var size = v.getUint32(at + 4, true);
      if (id === 'ds64' && at + 24 <= b.length)
        big = v.getUint32(at + 16, true) + v.getUint32(at + 20, true) * 4294967296;
      if (id === 'fmt ') {
        if (at + 8 + Math.min(size, 26) > b.length) return { more: at + 8 + size };
        fmt = wavFmt(v, at + 8, size);
      }
      if (id === 'data') return fmt ? finish(fmt, at + 8, rf64 && big ? big : size, fileSize) : null;
      at += 8 + size + (size & 1);
      if (at + 8 > b.length && at + 8 <= fileSize) return { more: at + 8 };
    }
    return null;
  }

  /** The "COMM" chunk's answer. @param {Uint8Array} b @param {DataView} v @param {number} at @param {boolean} aifc */
  function aiffComm(b, v, at, aifc) {
    var bits = v.getUint16(at + 6);
    var hz = extended(v, at + 8);
    var kind = aifc ? tag(b, at + 18) : 'NONE';
    var format = 'other';
    var little = false;
    if (kind === 'NONE' || kind === 'twos') format = 'int';
    else if (kind === 'sowt') ((format = 'int'), (little = true));
    else if (kind === 'fl32' || kind === 'FL32') ((format = 'float'), (bits = 32));
    else if (kind === 'fl64' || kind === 'FL64') ((format = 'float'), (bits = 64));
    // A whole-number size that is not a multiple of 8 is stored in the next whole byte.
    if (format === 'int') bits = Math.ceil(bits / 8) * 8;
    return {
      container: 'aiff',
      format: format,
      bits: bits,
      channels: v.getUint16(at),
      rate: Math.round(hz),
      little: little,
    };
  }

  /** @param {Uint8Array} b @param {number} fileSize @returns {PcmHeader | { more: number } | null} */
  function parseAiff(b, fileSize) {
    var v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    var aifc = ascii(b, 8, 'AIFC');
    /** @type {any} */ var fmt = null;
    for (var at = 12; at + 8 <= b.length;) {
      var id = tag(b, at);
      var size = v.getUint32(at + 4);
      if (id === 'COMM') {
        if (at + 8 + (aifc ? 22 : 18) > b.length) return { more: at + 30 };
        fmt = aiffComm(b, v, at + 8, aifc);
      }
      if (id === 'SSND') {
        if (!fmt || at + 16 > b.length) return fmt ? { more: at + 16 } : null;
        var offset = v.getUint32(at + 8);
        return finish(fmt, at + 16 + offset, Math.max(0, size - 8 - offset), fileSize);
      }
      at += 8 + size + (size & 1);
      if (at + 8 > b.length && at + 8 <= fileSize) return { more: at + 8 };
    }
    return null;
  }

  /**
   * A WAV or AIFF header from the first bytes of a file. null: not a WAV or AIFF this can read as it is.
   * { more: n }: the header goes on past the bytes given; call again with at least n bytes.
   * @param {Uint8Array} head @param {number} fileSize @returns {PcmHeader | { more: number } | null}
   */
  function parse(head, fileSize) {
    if ((ascii(head, 0, 'RIFF') || ascii(head, 0, 'RF64')) && ascii(head, 8, 'WAVE')) return parseWav(head, fileSize);
    if (ascii(head, 0, 'FORM') && (ascii(head, 8, 'AIFF') || ascii(head, 8, 'AIFC'))) return parseAiff(head, fileSize);
    return null;
  }

  /** One sample at byte `at`, from -1 to 1. @param {DataView} v @param {number} at @param {PcmHeader} h */
  function sample(v, at, h) {
    if (h.format === 'float') return h.bits === 32 ? v.getFloat32(at, h.little) : v.getFloat64(at, h.little);
    if (h.bits === 16) return v.getInt16(at, h.little) / 32768;
    if (h.bits === 8) return h.signed8 ? v.getInt8(at) / 128 : (v.getUint8(at) - 128) / 128;
    if (h.bits === 32) return v.getInt32(at, h.little) / 2147483648;
    var b0 = v.getUint8(at);
    var b1 = v.getUint8(at + 1);
    var b2 = v.getUint8(at + 2);
    var n = h.little ? b0 | (b1 << 8) | (b2 << 16) : (b0 << 16) | (b1 << 8) | b2;
    return (n & 0x800000 ? n - 0x1000000 : n) / 8388608;
  }

  /**
   * A slice of the data's bytes as mono sound: every channel averaged. A slice starts on a whole frame; any
   * bytes of a part frame at its end are left out (sliceAt never makes one).
   * @param {Uint8Array} bytes @param {PcmHeader} h @returns {Float32Array}
   */
  function toMono(bytes, h) {
    var frames = Math.floor(bytes.length / h.block);
    var out = new Float32Array(frames);
    var v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var step = h.bits / 8;
    var ch = h.channels;
    for (var f = 0, at = 0; f < frames; f++) {
      var sum = 0;
      for (var c = 0; c < ch; c++, at += step) sum += sample(v, at, h);
      out[f] = sum / ch;
    }
    return out;
  }

  /** How many slices the data is read in. @param {PcmHeader} h @param {number} [slice] */
  function sliceCount(h, slice) {
    var size = sliceBytes(h, slice);
    return Math.ceil(h.dataBytes / size);
  }

  /** A slice's size in bytes: whole frames, about `slice` bytes. @param {PcmHeader} h @param {number} [slice] */
  function sliceBytes(h, slice) {
    return Math.max(1, Math.floor((slice || SLICE) / h.block)) * h.block;
  }

  /** Where slice i is in the file: [from, to). @param {PcmHeader} h @param {number} i @param {number} [slice] */
  function sliceAt(h, i, slice) {
    var size = sliceBytes(h, slice);
    var from = h.dataStart + i * size;
    return { from: from, to: Math.min(h.dataStart + h.dataBytes, from + size) };
  }

  root.AudioSqueezePcm = {
    RATE: RATE,
    FRAME: FRAME,
    SLICE: SLICE,
    MB: MB,
    parse: parse,
    trimTail: trimTail,
    toMono: toMono,
    sliceCount: sliceCount,
    sliceAt: sliceAt,
    sliceBytes: sliceBytes,
  };
})(typeof self !== 'undefined' ? self : /** @type {any} */ (globalThis));
