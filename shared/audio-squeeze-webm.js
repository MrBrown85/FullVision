// @ts-check
/* The one stored format: Opus in WebM (docs/plans/audio-submissions-plan.md, slice A12). Pure and unit tested
   (tests/audio-squeeze-webm.test.js).

   Why WebM and not Ogg (checked Dec 1 2026 against caniuse's data, github.com/Fyrd/caniuse features-json
   opus.json and ogg-vorbis.json, and MDN's "Web audio codec guide"; not from memory):
   - Chrome, Edge, Firefox and Android play Opus in WebM and in Ogg.
   - Safari on iPhone and iPad plays Opus in WebM from iOS 17.5 (17.4 had a regression, WebKit bug 245428), and
     Opus in Ogg only from iOS 18.4. On a Mac: WebM from Safari 17.5, Ogg from 18.4 on macOS 15.4.
   - So WebM plays natively on a year more of iPhones than Ogg does. Before iOS 17.4 Safari plays Opus only in
     CAF, which no other browser plays; there the player decodes the file itself (AudioSqueeze.toWav).
   - Chrome's own recordings (MediaRecorder) are already Opus in WebM, so the bucket and the player already
     take it, and supabase/functions/_shared/audio-check.ts checks it by its EBML header and DocType "webm".

   Writing (WebmWriter): the head (EBML header, a Segment of unknown size, Info with the length when it is
   known, one Opus track) is the first piece; then one Cluster of known size per CLUSTER_MS of sound. Every
   piece is a valid continuation of the ones before it, so a file can go up piece by piece as it is made, and
   the pieces end to end are the whole file. No Cues: like MediaRecorder's files, a player finds its place
   by reading the clusters.

   Reading (readOpus): the Opus packets of a WebM (ours, or Chrome's MediaRecorder's: unknown sizes, no
   lacing) or an Ogg (Firefox's MediaRecorder's) file, for the player's decoder. */
(function (root) {
  'use strict';
  var CLUSTER_MS = 5000;
  /** @type {number[]} */
  var E = [];
  var UNKNOWN = [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];

  /** An EBML size, in the fewest bytes. @param {number} n */
  function size(n) {
    for (var len = 1; len <= 8; len++) {
      if (n < Math.pow(2, 7 * len) - 1) {
        var out = [];
        for (var i = len - 1; i >= 0; i--) out.push(Math.floor(n / Math.pow(256, i)) & 0xff);
        out[0] |= 1 << (8 - len);
        return out;
      }
    }
    throw new Error('too big');
  }

  /** @param {number} n */
  function uint(n) {
    var out = [];
    do {
      out.unshift(n % 256);
      n = Math.floor(n / 256);
    } while (n > 0);
    return out;
  }

  /** @param {number} x */
  function float64(x) {
    var b = new Uint8Array(8);
    new DataView(b.buffer).setFloat64(0, x);
    return Array.from(b);
  }

  /** @param {string} s */
  function text(s) {
    return Array.from(s, ch => ch.charCodeAt(0) & 0xff);
  }

  /** One element: its id, its size, its bytes. @param {number[]} id @param {number[] | Uint8Array} body */
  function el(id, body) {
    return id.concat(size(body.length), Array.from(body));
  }

  /** The 19-byte OpusHead (RFC 7845 section 5.1): mono, the encoder's pre-skip, the file's own rate. @param {number} preSkip @param {number} inputRate */
  function opusHead(preSkip, inputRate) {
    var b = new Uint8Array(19);
    var v = new DataView(b.buffer);
    b.set(text('OpusHead'));
    b[8] = 1; // version
    b[9] = 1; // channels
    v.setUint16(10, preSkip, true);
    v.setUint32(12, inputRate || 48000, true);
    v.setInt16(16, 0, true); // output gain
    b[18] = 0; // mapping family: mono or stereo
    return b;
  }

  /** The first piece: header, segment, info, track. @param {{ preSkip: number, inputRate?: number, durationMs?: number }} o */
  function head(o) {
    var ebml = el(
      [0x1a, 0x45, 0xdf, 0xa3],
      E.concat(
        el([0x42, 0x86], [1]),
        el([0x42, 0xf7], [1]),
        el([0x42, 0xf2], [4]),
        el([0x42, 0xf3], [8]),
        el([0x42, 0x82], text('webm')),
        el([0x42, 0x87], [4]),
        el([0x42, 0x85], [2]),
      ),
    );
    var info = el(
      [0x15, 0x49, 0xa9, 0x66],
      E.concat(
        el([0x2a, 0xd7, 0xb1], uint(1000000)),
        el([0x4d, 0x80], text('FullVision')),
        el([0x57, 0x41], text('FullVision')),
        (o.durationMs || 0) > 0 ? el([0x44, 0x89], float64(o.durationMs || 0)) : [],
      ),
    );
    var audio = el([0xe1], E.concat(el([0xb5], float64(48000)), el([0x9f], [1])));
    var track = el(
      [0xae],
      E.concat(
        el([0xd7], [1]),
        el([0x73, 0xc5], [1]),
        el([0x83], [2]),
        el([0x9c], [0]),
        el([0x86], text('A_OPUS')),
        el([0x63, 0xa2], opusHead(o.preSkip, o.inputRate || 48000)),
        el([0x56, 0xaa], uint(Math.round((o.preSkip / 48000) * 1e9))),
        el([0x56, 0xbb], uint(80000000)),
        audio,
      ),
    );
    var tracks = el([0x16, 0x54, 0xae, 0x6b], track);
    return new Uint8Array(E.concat(ebml, [0x18, 0x53, 0x80, 0x67], UNKNOWN, info, tracks));
  }

  /** One cluster of packets. @param {number} startMs @param {{ at: number, data: Uint8Array }[]} packets @returns {Uint8Array} */
  function cluster(startMs, packets) {
    /** @type {Uint8Array[]} */
    var parts = [new Uint8Array(el([0xe7], uint(startMs)))];
    var bytes = parts[0].length;
    packets.forEach(function (p) {
      var rel = p.at - startMs;
      var pre = new Uint8Array([0xa3].concat(size(p.data.length + 4), [0x81, (rel >> 8) & 0xff, rel & 0xff, 0x80]));
      parts.push(pre, p.data);
      bytes += pre.length + p.data.length;
    });
    var id = [0x1f, 0x43, 0xb6, 0x75].concat(size(bytes));
    var out = new Uint8Array(id.length + bytes);
    out.set(id);
    var at = id.length;
    parts.forEach(function (p) {
      out.set(p, at);
      at += p.length;
    });
    return out;
  }

  class WebmWriter {
    /** @param {(piece: Uint8Array) => void} onPiece */
    constructor(onPiece) {
      this.onPiece = onPiece;
      /** @type {{ at: number, data: Uint8Array }[]} */
      this.packets = [];
      this.start = 0;
      this.bytes = 0;
      this.opened = false;
    }

    /** @param {{ preSkip: number, inputRate?: number, durationMs?: number }} o */
    open(o) {
      this.opened = true;
      this._out(head(o));
    }

    /** @param {Uint8Array} piece */
    _out(piece) {
      this.bytes += piece.length;
      this.onPiece(piece);
    }

    /** A packet that starts `atMs` into the sound. @param {Uint8Array} data @param {number} atMs */
    packet(data, atMs) {
      if (this.packets.length && atMs - this.start >= CLUSTER_MS) this._cluster();
      if (!this.packets.length) this.start = atMs;
      this.packets.push({ at: atMs, data: data });
    }

    _cluster() {
      if (!this.packets.length) return;
      this._out(cluster(this.start, this.packets));
      this.packets = [];
    }

    end() {
      this._cluster();
    }
  }

  root.AudioSqueezeWebm = {
    CLUSTER_MS: CLUSTER_MS,
    WebmWriter: WebmWriter,
    head: head,
    cluster: cluster,
    opusHead: opusHead,
    size: size,
  };
})(typeof self !== 'undefined' ? self : /** @type {any} */ (globalThis));
