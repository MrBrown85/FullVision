// @ts-check
/* Reading the Opus packets back out of a stored recording, so the player can decode it on a device that cannot
   play it (docs/plans/audio-submissions-plan.md, slice A12; shared/audio-squeeze-worker.js "unpack"). Pure and
   unit tested (tests/audio-squeeze-webm.test.js).

   WebM: the files this app writes (shared/audio-squeeze-webm.js) and Chrome's MediaRecorder's (a Segment and
   Clusters of unknown size, SimpleBlocks, no lacing). Elements are walked in order; the ones that hold others
   are entered, everything else is stepped over by its size, so an unknown size never needs to be known.
   Ogg: Firefox's MediaRecorder's files (RFC 7845): pages, packets joined across segments, the first stream that
   starts with OpusHead.

   readOpus(bytes) answers { preSkip, channels, packets } or throws an Error whose message is 'not_opus'. */
(function (root) {
  'use strict';
  // Elements entered rather than stepped over: Segment, Cluster, Tracks, TrackEntry, BlockGroup.
  var ENTER = [0x18538067, 0x1f43b675, 0x1654ae6b, 0xae, 0xa0];

  /** A variable-length number at `at`: its value (marker removed, or kept for an id) and length. @param {Uint8Array} b @param {number} at @param {boolean} keepMarker */
  function vint(b, at, keepMarker) {
    var first = b[at];
    var len = 1;
    while (len <= 8 && !(first & (0x80 >> (len - 1)))) len++;
    if (len > 8 || at + len > b.length) return null;
    var value = keepMarker ? first : first & (0xff >> len);
    var allOnes = value === 0xff >> len;
    for (var i = 1; i < len; i++) {
      value = value * 256 + b[at + i];
      if (b[at + i] !== 0xff) allOnes = false;
    }
    return { value: value, len: len, unknown: !keepMarker && allOnes };
  }

  /** @param {Uint8Array} b @param {number} at @param {number} n */
  function uintAt(b, at, n) {
    var v = 0;
    for (var i = 0; i < n; i++) v = v * 256 + b[at + i];
    return v;
  }

  /** The OpusHead's pre-skip and channels. @param {Uint8Array} b */
  function fromHead(b) {
    if (b.length < 19 || String.fromCharCode.apply(null, Array.from(b.subarray(0, 8))) !== 'OpusHead') return null;
    return { channels: b[9], preSkip: b[10] | (b[11] << 8) };
  }

  /** A Block's frame for `track`, or null. Lacing is refused (no browser writes it for Opus). @param {Uint8Array} body @param {number} track */
  function blockFrame(body, track) {
    var t = vint(body, 0, false);
    if (!t || t.value !== track) return null;
    var flags = body[t.len + 2];
    if (flags & 0x06) throw new Error('not_opus');
    return body.subarray(t.len + 3);
  }

  /** @param {Uint8Array} b @param {any} out @param {number} id @param {Uint8Array} body */
  function webmElement(b, out, id, body) {
    if (id === 0xd7) out.cur.number = uintAt(body, 0, body.length);
    else if (id === 0x86) out.cur.codec = String.fromCharCode.apply(null, Array.from(body));
    else if (id === 0x63a2) out.cur.priv = body;
    else if (id === 0xa3 || id === 0xa1) {
      pickTrack(out);
      if (!out.track) return;
      var frame = blockFrame(body, out.track);
      if (frame) out.packets.push(frame);
    }
  }

  /** @param {any} out */
  function pickTrack(out) {
    var c = out.cur;
    if (!out.track && c.codec === 'A_OPUS' && c.number) {
      var h = c.priv ? fromHead(c.priv) : null;
      out.track = c.number;
      out.preSkip = h ? h.preSkip : 312;
      out.channels = h ? h.channels : 1;
    }
  }

  /** @param {Uint8Array} b */
  function readWebm(b) {
    var out = {
      track: 0,
      preSkip: 0,
      channels: 1,
      packets: /** @type {Uint8Array[]} */ ([]),
      cur: /** @type {any} */ ({}),
    };
    for (var at = 0; at < b.length;) {
      var id = vint(b, at, true);
      var sz = id && vint(b, at + id.len, false);
      if (!id || !sz) break;
      var start = at + id.len + sz.len;
      if (id.value === 0xae) {
        pickTrack(out);
        out.cur = {};
      }
      if (ENTER.indexOf(id.value) >= 0 || sz.unknown) {
        at = start;
        continue;
      }
      var end = Math.min(b.length, start + sz.value);
      webmElement(b, out, id.value, b.subarray(start, end));
      at = end;
    }
    pickTrack(out);
    if (!out.track || !out.packets.length) throw new Error('not_opus');
    return { preSkip: out.preSkip, channels: out.channels, packets: out.packets };
  }

  /** @param {Uint8Array} b */
  function readOgg(b) {
    /** @type {Uint8Array[]} */ var packets = [];
    /** @type {number[]} */ var pending = [];
    var serial = -1;
    /** @type {{ channels: number, preSkip: number } | null} */ var head = null;
    for (var at = 0; at + 27 <= b.length;) {
      if (b[at] !== 0x4f || b[at + 1] !== 0x67 || b[at + 2] !== 0x67 || b[at + 3] !== 0x53) throw new Error('not_opus');
      var sn = b[at + 14] | (b[at + 15] << 8) | (b[at + 16] << 16) | (b[at + 17] << 24);
      var nseg = b[at + 26];
      var data = at + 27 + nseg;
      for (var s = 0; s < nseg; s++) {
        var len = b[at + 27 + s];
        var piece = b.subarray(data, data + len);
        data += len;
        if (serial !== -1 && sn !== serial) continue;
        for (var k = 0; k < piece.length; k++) pending.push(piece[k]);
        if (len === 255) continue;
        var pkt = new Uint8Array(pending);
        pending = [];
        if (!head) {
          head = fromHead(pkt);
          if (head) serial = sn;
        } else if (!(pkt.length >= 8 && String.fromCharCode.apply(null, Array.from(pkt.subarray(0, 8))) === 'OpusTags'))
          packets.push(pkt);
      }
      at = data;
    }
    if (!head || !packets.length) throw new Error('not_opus');
    return { preSkip: head.preSkip, channels: head.channels, packets: packets };
  }

  /** @param {Uint8Array} b @returns {{ preSkip: number, channels: number, packets: Uint8Array[] }} */
  function readOpus(b) {
    if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return readWebm(b);
    if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return readOgg(b);
    throw new Error('not_opus');
  }

  /**
   * How long a WebM says it is, in ms, from its first bytes alone: the Info element's Duration (0x4489) times its
   * TimestampScale (0x2AD7B1, a million nanoseconds when it is not given). 0 when the head does not say, as in
   * Chrome's MediaRecorder files. Lets the player refuse a part too long for the device before reading the rest.
   * @param {Uint8Array} head
   */
  function headMs(head) {
    if (!(head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3)) return 0;
    var v = new DataView(head.buffer, head.byteOffset, head.byteLength);
    var scale = 1e6;
    var duration = 0;
    for (var i = 4; i + 3 < head.length; i++) {
      if (head[i] === 0x2a && head[i + 1] === 0xd7 && head[i + 2] === 0xb1) {
        var n = head[i + 3] & 0x7f;
        if (head[i + 3] & 0x80 && n >= 1 && n <= 4 && i + 4 + n <= head.length) scale = uintAt(head, i + 4, n);
      } else if (head[i] === 0x44 && head[i + 1] === 0x89 && i + 3 < head.length) {
        var size = head[i + 2];
        if (size === 0x88 && i + 11 <= head.length) duration = v.getFloat64(i + 3);
        else if (size === 0x84 && i + 7 <= head.length) duration = v.getFloat32(i + 3);
        if (duration) break;
      }
    }
    return duration > 0 && isFinite(duration) ? (duration * scale) / 1e6 : 0;
  }

  root.AudioSqueezeRead = { readOpus: readOpus, vint: vint, headMs: headMs };
})(typeof self !== 'undefined' ? self : /** @type {any} */ (globalThis));
