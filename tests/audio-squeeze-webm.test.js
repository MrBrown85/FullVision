/**
 * The one stored format (docs/plans/audio-submissions-plan.md, slice A12): the WebM this app writes is one the
 * server takes (supabase/functions/_shared/audio-check.ts), it comes out in pieces that each continue the file,
 * and the player's reader gets the same packets back from it, from a MediaRecorder-shaped WebM and from an Ogg.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { checkAudio } from '../supabase/functions/_shared/audio-check.ts';

globalThis.self = globalThis;
['shared/audio-squeeze-webm.js', 'shared/audio-squeeze-read.js'].forEach(f =>
  runInThisContext(readFileSync(new URL('../' + f, import.meta.url), 'utf-8'), { filename: f }),
);
const W = globalThis.AudioSqueezeWebm;
const R = globalThis.AudioSqueezeRead;

const join = list => {
  const out = new Uint8Array(list.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of list) (out.set(p, at), (at += p.length));
  return out;
};
/** A packet whose bytes say which it is. */
const packet = (i, len = 40) => Uint8Array.from({ length: len }, (_, k) => (i * 7 + k) & 0xff);

/** Writes `count` 20 ms packets; returns the pieces. */
function write(count, o = {}) {
  const pieces = [];
  const w = new W.WebmWriter(p => pieces.push(p));
  w.open({ preSkip: 312, inputRate: 44100, durationMs: count * 20, ...o });
  for (let i = 0; i < count; i++) w.packet(packet(i, 20 + (i % 300)), i * 20);
  w.end();
  return { pieces, bytes: w.bytes };
}

describe('WebmWriter', () => {
  it('starts with a head the server takes as audio/webm', () => {
    const { pieces } = write(3);
    expect(checkAudio(pieces[0], 'audio/webm')).toEqual({ ok: true, kind: 'webm' });
    expect(checkAudio(pieces[0], 'audio/ogg').ok).toBe(false);
  });

  it('one cluster per five seconds; the pieces end to end are the file, and every piece continues it', () => {
    const { pieces, bytes } = write(1000); // 20 s
    expect(pieces.length).toBe(1 + 4);
    expect(pieces.reduce((n, p) => n + p.length, 0)).toBe(bytes);
    let seen = 0;
    for (let k = 2; k <= pieces.length; k++) {
      const got = R.readOpus(join(pieces.slice(0, k)));
      expect(got.packets.length).toBeGreaterThan(seen);
      seen = got.packets.length;
    }
    expect(seen).toBe(1000);
  });

  it('reads back the same packets, in order, with the pre-skip and one channel', () => {
    const got = R.readOpus(join(write(600).pieces));
    expect(got.preSkip).toBe(312);
    expect(got.channels).toBe(1);
    got.packets.forEach((p, i) => expect(Array.from(p)).toEqual(Array.from(packet(i, 20 + (i % 300)))));
  });

  it('writes the length when it is known, and leaves it out when it is not', () => {
    const has = d => {
      const b = W.head({ preSkip: 312, durationMs: d });
      return b.some((v, i) => v === 0x44 && b[i + 1] === 0x89);
    };
    expect(has(1000)).toBe(true);
    expect(has(0)).toBe(false);
  });

  it('sizes in the fewest bytes, never all ones (that means unknown)', () => {
    expect(W.size(126)).toEqual([0xfe]);
    expect(W.size(127)).toEqual([0x40, 0x7f]);
    expect(W.size(16382)).toEqual([0x7f, 0xfe]);
    expect(W.size(16383)).toEqual([0x20, 0x3f, 0xff]);
  });

  it('OpusHead: version 1, mono, the pre-skip and rate little-endian', () => {
    const h = W.opusHead(312, 44100);
    expect(String.fromCharCode(...h.subarray(0, 8))).toBe('OpusHead');
    expect([h[8], h[9], h[10] | (h[11] << 8)]).toEqual([1, 1, 312]);
    expect(new DataView(h.buffer).getUint32(12, true)).toBe(44100);
  });
});

/* A WebM shaped like Chrome's MediaRecorder's: a Segment and Cluster of unknown size, and a BlockGroup. */
const UNKNOWN = [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
const el = (id, body) => [...id, ...W.size(body.length), ...body];
function mediaRecorderWebm(packets, { lacing = false } = {}) {
  const ebml = el(
    [0x1a, 0x45, 0xdf, 0xa3],
    el(
      [0x42, 0x82],
      [...'webm'].map(c => c.charCodeAt(0)),
    ),
  );
  const track = el(
    [0xae],
    [
      ...el([0xd7], [1]),
      ...el(
        [0x86],
        [...'A_OPUS'].map(c => c.charCodeAt(0)),
      ),
      ...el([0x63, 0xa2], [...W.opusHead(120, 48000)]),
    ],
  );
  const video = el(
    [0xae],
    [
      ...el([0xd7], [2]),
      ...el(
        [0x86],
        [...'V_VP8'].map(c => c.charCodeAt(0)),
      ),
    ],
  );
  const tracks = el([0x16, 0x54, 0xae, 0x6b], [...video, ...track]);
  const blocks = packets.flatMap((p, i) => {
    const body = [0x81, 0, i, lacing ? 0x82 : 0x80, ...p];
    const other = el([0xa3], [0x82, 0, i, 0x80, 9, 9, 9]); // a video frame, left out
    return i % 2 ? el([0xa0], el([0xa1], body)) : [...el([0xa3], body), ...other];
  });
  return new Uint8Array([
    ...ebml,
    0x18,
    0x53,
    0x80,
    0x67,
    ...UNKNOWN,
    ...tracks,
    0x1f,
    0x43,
    0xb6,
    0x75,
    ...UNKNOWN,
    ...el([0xe7], [0]),
    ...blocks,
  ]);
}

describe('headMs: the length a WebM says in its first bytes', () => {
  it('reads the Duration this app writes, and is 0 when the head does not say', () => {
    expect(R.headMs(W.head({ preSkip: 312, durationMs: 31 * 60000 }))).toBe(31 * 60000);
    expect(R.headMs(W.head({ preSkip: 312 }))).toBe(0);
    expect(R.headMs(mediaRecorderWebm([packet(1)]))).toBe(0);
    expect(R.headMs(new TextEncoder().encode('RIFF....WAVEfmt '))).toBe(0);
  });

  it('applies a TimestampScale other than a millisecond', () => {
    const info = el(
      [0x15, 0x49, 0xa9, 0x66],
      [...el([0x2a, 0xd7, 0xb1], [0x0f, 0x42, 0x40]), ...el([0x44, 0x89], [0x40, 0x8f, 0x40, 0, 0, 0, 0, 0])],
    );
    // scale 0x0F4240 = 1,000,000 ns; Duration 1000.0 → 1000 ms
    expect(R.headMs(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x80, ...info]))).toBe(1000);
    const half = el(
      [0x15, 0x49, 0xa9, 0x66],
      [...el([0x2a, 0xd7, 0xb1], [0x07, 0xa1, 0x20]), ...el([0x44, 0x89], [0x40, 0x8f, 0x40, 0, 0, 0, 0, 0])],
    );
    // scale 500,000 ns: 1000 ticks are 500 ms
    expect(R.headMs(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x80, ...half]))).toBe(500);
  });
});

describe('readOpus', () => {
  it("reads a MediaRecorder WebM: unknown sizes, a BlockGroup, the Opus track's blocks only", () => {
    const pk = [packet(1), packet(2), packet(3)];
    const got = R.readOpus(mediaRecorderWebm(pk));
    expect(got.preSkip).toBe(120);
    expect(got.packets.map(p => Array.from(p))).toEqual(pk.map(p => Array.from(p)));
  });

  it('refuses laced blocks and files that are not Opus', () => {
    expect(() => R.readOpus(mediaRecorderWebm([packet(1)], { lacing: true }))).toThrow('not_opus');
    expect(() => R.readOpus(new TextEncoder().encode('RIFF....WAVE'))).toThrow('not_opus');
  });

  it("reads an Ogg Opus file (Firefox's): packets joined across 255-byte segments, the tags left out", () => {
    const page = (packets, serial) => {
      const segs = packets.flatMap(p => [...Array(Math.floor(p.length / 255)).fill(255), p.length % 255]);
      const head = [...'OggS'].map(c => c.charCodeAt(0));
      const b = [
        ...head,
        0,
        0,
        ...new Array(8).fill(0),
        serial,
        0,
        0,
        0,
        ...new Array(8).fill(0),
        segs.length,
        ...segs,
      ];
      return [...b, ...packets.flatMap(p => [...p])];
    };
    const tags = [...'OpusTags'].map(c => c.charCodeAt(0)).concat([0, 0, 0, 0, 0, 0, 0, 0]);
    const long = packet(5, 600);
    const file = new Uint8Array([
      ...page([W.opusHead(312, 48000)], 1),
      ...page([[...'OpusHead'].map(c => c.charCodeAt(0))], 2), // another stream: ignored
      ...page([tags], 1),
      ...page([packet(1), long, packet(2, 255)], 1),
    ]);
    const got = R.readOpus(file);
    expect(got.preSkip).toBe(312);
    expect(got.packets.map(p => p.length)).toEqual([40, 600, 255]);
    expect(Array.from(got.packets[1])).toEqual(Array.from(long));
  });
});
