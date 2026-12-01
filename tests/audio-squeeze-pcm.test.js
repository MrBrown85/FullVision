/**
 * The pure sums of squeezing a recording (docs/plans/audio-submissions-plan.md, slice A12): WAV and AIFF headers,
 * odd ones included; every sample size; the slices a file is read in; downmixing; 20 ms frames (the rate change is
 * tests/audio-squeeze-resample.test.js);
 * the bars; the memory a whole-file decode needs; and the rule that a bigger result keeps the original.
 * The browser half (the worker, the encoders, playback) is e2e/audio-squeeze.spec.js.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';

globalThis.self = globalThis;
['shared/audio-squeeze-pcm.js', 'shared/audio-squeeze-stream.js'].forEach(f =>
  runInThisContext(readFileSync(new URL('../' + f, import.meta.url), 'utf-8'), { filename: f }),
);
const P = globalThis.AudioSqueezePcm;
const S = globalThis.AudioSqueezeStream;

/** Bytes from a list of strings (4-letter tags), [n, bytes, littleEndian] numbers and Uint8Arrays. */
function bytes(parts) {
  const out = [];
  for (const p of parts) {
    if (typeof p === 'string') out.push(...[...p].map(c => c.charCodeAt(0)));
    else if (p instanceof Uint8Array) out.push(...p);
    else {
      const [n, len, little = true] = p;
      const b = [];
      for (let i = 0; i < len; i++) b.push(Math.floor(n / 2 ** (8 * i)) & 0xff);
      out.push(...(little ? b : b.reverse()));
    }
  }
  return new Uint8Array(out);
}

const fmt = ({ code = 1, ch = 1, rate = 8000, bits = 16, ext = null }) => {
  const block = (bits / 8) * ch;
  const base = [
    [code, 2],
    [ch, 2],
    [rate, 4],
    [rate * block, 4],
    [block, 2],
    [bits, 2],
  ];
  if (!ext) return bytes(['fmt ', [16, 4], ...base]);
  return bytes(['fmt ', [40, 4], ...base, [22, 2], [bits, 2], [0, 4], [ext, 2], new Uint8Array(14)]);
};
const wav = (chunks, total) => {
  const body = bytes(['WAVE', ...chunks]);
  return bytes(['RIFF', [total ?? body.length, 4], body]);
};
const data = (n, samples) => bytes(['data', [n, 4], samples || new Uint8Array(0)]);

describe('WAV headers', () => {
  it('reads a plain 16-bit WAV', () => {
    const f = wav([fmt({ ch: 2, rate: 44100 }), data(8, new Uint8Array(8))]);
    expect(P.parse(f, f.length)).toMatchObject({
      container: 'wav',
      format: 'int',
      bits: 16,
      channels: 2,
      rate: 44100,
      block: 4,
      dataStart: 44,
      dataBytes: 8,
      frames: 2,
    });
  });

  it('steps over chunks before and between, and the pad byte after an odd-sized chunk', () => {
    const list = bytes(['LIST', [5, 4], 'INFOx', [0, 1]]);
    const junk = bytes(['JUNK', [3, 4], 'abc', [0, 1]]);
    const f = wav([list, fmt({}), junk, data(4, new Uint8Array(4))]);
    const h = P.parse(f, f.length);
    expect(h.dataStart).toBe(f.length - 4);
    expect(h.frames).toBe(2);
  });

  it('reads WAVE_FORMAT_EXTENSIBLE as whole numbers or floats by its subformat', () => {
    const pcm = wav([fmt({ code: 0xfffe, bits: 24, ext: 1 }), data(6, new Uint8Array(6))]);
    expect(P.parse(pcm, pcm.length)).toMatchObject({ format: 'int', bits: 24, frames: 2 });
    const flt = wav([fmt({ code: 0xfffe, bits: 32, ext: 3 }), data(8, new Uint8Array(8))]);
    expect(P.parse(flt, flt.length)).toMatchObject({ format: 'float', bits: 32, frames: 2 });
  });

  it('reads to the end of the file when the data size was never written, or runs past the file', () => {
    for (const n of [0, 0xffffffff, 1000]) {
      const f = wav([fmt({}), data(n, new Uint8Array(10))]);
      expect(P.parse(f, f.length).dataBytes).toBe(10);
    }
  });

  it('leaves out a part frame at the end', () => {
    const f = wav([fmt({ ch: 2 }), data(7, new Uint8Array(7))]);
    expect(P.parse(f, f.length)).toMatchObject({ dataBytes: 4, frames: 1 });
  });

  it('asks for more bytes when the header runs past what was read', () => {
    const big = bytes(['bext', [70000, 4], new Uint8Array(70000)]);
    const f = wav([fmt({}), big, data(4, new Uint8Array(4))]);
    const first = P.parse(f.subarray(0, 65536), f.length);
    expect(first.more).toBeGreaterThan(65536);
    expect(P.parse(f.subarray(0, first.more + 8), f.length)).toMatchObject({ frames: 2 });
  });

  it('reads an RF64 file by its ds64 size', () => {
    const ds64 = bytes(['ds64', [28, 4], [0, 8], [6, 8], [3, 8], [0, 4]]);
    const body = bytes(['WAVE', ds64, fmt({}), data(0xffffffff, new Uint8Array(6))]);
    const f = bytes(['RF64', [0xffffffff, 4], body]);
    expect(P.parse(f, f.length)).toMatchObject({ dataBytes: 6, frames: 3 });
  });

  it('answers null for a compressed WAV (ADPCM, mu-law) and for anything else', () => {
    const adpcm = wav([fmt({ code: 2, bits: 4 }), data(4, new Uint8Array(4))]);
    expect(P.parse(adpcm, adpcm.length)).toBeNull();
    const ulaw = wav([fmt({ code: 7, bits: 8 }), data(4, new Uint8Array(4))]);
    expect(P.parse(ulaw, ulaw.length)).toBeNull();
    expect(P.parse(bytes(['ID3', new Uint8Array(20)]), 23)).toBeNull();
    expect(P.parse(wav([data(4, new Uint8Array(4))]), 20)).toBeNull(); // no fmt
  });
});

/** An 80-bit extended float, as AIFF stores the rate. */
const ext80 = n => {
  const e = Math.floor(Math.log2(n));
  const m = n / 2 ** e;
  const hi = Math.floor(m * 2 ** 31);
  return bytes([
    [e + 16383, 2, false],
    [hi, 4, false],
    [0, 4, false],
  ]);
};
const aiff = ({ kind = 'AIFF', ch = 1, bits = 16, rate = 44100, comp = null, offset = 0, samples }) => {
  const comm = bytes([
    'COMM',
    [comp ? 22 : 18, 4, false],
    [ch, 2, false],
    [samples.length / (Math.ceil(bits / 8) * ch), 4, false],
    [bits, 2, false],
    ext80(rate),
    comp ? bytes([comp]) : new Uint8Array(0),
  ]);
  const ssnd = bytes([
    'SSND',
    [8 + offset + samples.length, 4, false],
    [offset, 4, false],
    [0, 4, false],
    new Uint8Array(offset),
    samples,
  ]);
  const body = bytes([kind, comm, ssnd]);
  return bytes(['FORM', [body.length, 4, false], body]);
};

describe('a WAV that never said how long its sound is', () => {
  it('stops before a LIST chunk after the sound, instead of playing it as noise', () => {
    const sound = new Uint8Array(400);
    const list = bytes(['LIST', [26, 4], 'INFOISFT', [14, 4], 'Lavf58.76.100', [0, 1]]);
    for (const n of [0, 0xffffffff]) {
      const f = wav([fmt({}), data(n, sound), list]);
      const h = P.parse(f.subarray(0, 64), f.length);
      expect(h.guessed).toBe(true);
      expect(h.dataBytes).toBe(400 + list.length); // what the header alone says
      const tailStart = f.length - 200;
      const fixed = P.trimTail(h, f.subarray(tailStart), tailStart, f.length);
      expect(fixed).toMatchObject({ dataBytes: 400, frames: 200 });
    }
  });

  it('takes off several chunks in a row, and leaves a file with none as it was', () => {
    const sound = new Uint8Array(100);
    const tail = bytes(['LIST', [4, 4], 'INFO', 'id3 ', [3, 4], 'abc', [0, 1]]);
    const f = wav([fmt({}), data(0, sound), tail]);
    const h = P.parse(f, f.length);
    expect(P.trimTail(h, f, 0, f.length).dataBytes).toBe(100);
    const plain = wav([fmt({}), data(0, sound)]);
    const hp = P.parse(plain, plain.length);
    expect(P.trimTail(hp, plain, 0, plain.length).dataBytes).toBe(100);
    const told = wav([fmt({}), data(100, sound), tail]);
    const ht = P.parse(told, told.length);
    expect(ht.guessed).toBe(false);
    expect(P.trimTail(ht, told, 0, told.length)).toBe(ht);
  });
});

describe('AIFF headers', () => {
  it('reads AIFF: big-endian whole numbers and the 80-bit rate', () => {
    const f = aiff({ samples: new Uint8Array(4) });
    expect(P.parse(f, f.length)).toMatchObject({ container: 'aiff', little: false, rate: 44100, bits: 16, frames: 2 });
  });

  it("reads AIFF-C's 'sowt' (little-endian), 'fl32' and 'NONE', and the sound's offset", () => {
    expect(P.parse(aiff({ kind: 'AIFC', comp: 'sowt', samples: new Uint8Array(4) }), 999)).toMatchObject({
      little: true,
      format: 'int',
    });
    const f = aiff({ kind: 'AIFC', comp: 'fl32', bits: 32, samples: new Uint8Array(8) });
    expect(P.parse(f, f.length)).toMatchObject({ format: 'float', bits: 32, frames: 2 });
    const g = aiff({ kind: 'AIFC', comp: 'NONE', offset: 6, samples: new Uint8Array(4) });
    expect(P.parse(g, g.length)).toMatchObject({ dataStart: g.length - 4, frames: 2 });
    expect(P.parse(aiff({ kind: 'AIFC', comp: 'ima4', samples: new Uint8Array(4) }), 999)).toBeNull();
  });

  it('reads 48 kHz and 22.05 kHz rates exactly', () => {
    for (const rate of [48000, 22050, 96000, 8000])
      expect(P.parse(aiff({ rate, samples: new Uint8Array(2) }), 999).rate).toBe(rate);
  });
});

/** A header for toMono. */
const H = o => ({
  format: 'int',
  bits: 16,
  channels: 1,
  little: true,
  signed8: false,
  ...o,
  block: ((o.bits || 16) / 8) * (o.channels || 1),
});

describe('samples to mono', () => {
  it('reads 8-bit (unsigned in WAV, signed in AIFF), 16, 24 and 32-bit whole numbers', () => {
    expect(Array.from(P.toMono(new Uint8Array([0, 128, 255]), H({ bits: 8 })))).toEqual([-1, 0, 127 / 128]);
    expect(Array.from(P.toMono(new Uint8Array([0x80, 0, 0x7f]), H({ bits: 8, signed8: true })))).toEqual([
      -1,
      0,
      127 / 128,
    ]);
    expect(
      Array.from(
        P.toMono(
          bytes([
            [0x8000, 2],
            [0x4000, 2],
          ]),
          H({}),
        ),
      ),
    ).toEqual([-1, 0.5]);
    expect(
      Array.from(
        P.toMono(
          bytes([
            [0x800000, 3],
            [0x400000, 3],
            [0xffffff, 3],
          ]),
          H({ bits: 24 }),
        ),
      ),
    ).toEqual([-1, 0.5, -1 / 8388608]);
    expect(
      Array.from(
        P.toMono(
          bytes([
            [0x80000000, 4],
            [0x40000000, 4],
          ]),
          H({ bits: 32 }),
        ),
      ),
    ).toEqual([-1, 0.5]);
  });

  it('reads 32 and 64-bit floats, and big-endian samples', () => {
    const f32 = new Uint8Array(new Float32Array([0.25, -0.5]).buffer);
    expect(Array.from(P.toMono(f32, H({ format: 'float', bits: 32 })))).toEqual([0.25, -0.5]);
    const f64 = new Uint8Array(new Float64Array([0.125]).buffer);
    expect(Array.from(P.toMono(f64, H({ format: 'float', bits: 64 })))).toEqual([0.125]);
    expect(Array.from(P.toMono(bytes([[0x4000, 2, false]]), H({ little: false })))).toEqual([0.5]);
  });

  it('averages every channel', () => {
    const st = bytes([
      [0x4000, 2],
      [0, 2],
      [0x8000, 2],
      [0x8000, 2],
    ]);
    expect(Array.from(P.toMono(st, H({ channels: 2 })))).toEqual([0.25, -1]);
  });
});

describe('slices', () => {
  it('cut on whole frames, cover the data exactly, and the last may be short', () => {
    const h = { dataStart: 44, dataBytes: 6 * 1000 + 6, block: 6 };
    const size = P.sliceBytes(h, 1000);
    expect(size % 6).toBe(0);
    const n = P.sliceCount(h, 1000);
    let at = 44;
    for (let i = 0; i < n; i++) {
      const r = P.sliceAt(h, i, 1000);
      expect(r.from).toBe(at);
      expect((r.to - r.from) % 6).toBe(0);
      at = r.to;
    }
    expect(at).toBe(44 + h.dataBytes);
    expect(P.sliceAt(h, n - 1, 1000).to - P.sliceAt(h, n - 1, 1000).from).toBeLessThan(size);
  });

  it('a megabyte by default', () => {
    expect(P.sliceBytes({ block: 4 })).toBe(1 << 20);
  });
});

describe('Framer', () => {
  it('makes 960-sample frames from any slices; the last is filled with silence after the look-ahead', () => {
    const frames = [];
    const f = new S.Framer(fr => frames.push(Array.from(fr)));
    for (const n of [1, 959, 2000, 37]) f.push(new Float32Array(n).fill(0.5));
    f.flush(312);
    const total = 1 + 959 + 2000 + 37;
    expect(f.samples).toBe(total);
    expect(frames.length).toBe(Math.ceil((total + 312) / 960));
    expect(frames.every(fr => fr.length === 960)).toBe(true);
    const flat = frames.flat();
    expect(flat.slice(0, total).every(v => v === 0.5)).toBe(true);
    expect(flat.slice(total).every(v => v === 0)).toBe(true);
  });
});

describe('Levels', () => {
  it('bars are the loudest of each stretch, the loudest bar at 100', () => {
    const l = new S.Levels();
    for (const v of [0.1, 0.2, 0.4, 0.8, 0.4, 0.2]) l.add(Float32Array.of(0, -v));
    expect(l.bars(3)).toEqual([25, 100, 50]);
    expect(l.bars(100).length).toBe(6);
    expect(new S.Levels().bars(10)).toEqual([0]);
  });

  it('grows past its first size', () => {
    const l = new S.Levels();
    for (let i = 0; i < 10000; i++) l.add(Float32Array.of(i === 9999 ? 1 : 0.5));
    expect(l.bars(1)).toEqual([100]);
    expect(l.n).toBe(10000);
  });
});

describe('memory and the bigger rule', () => {
  const MB = 1024 * 1024;
  it('budget: an eighth of the device, at most 1 GB; 256 MB when the device does not say', () => {
    expect(S.budget(undefined)).toBe(256 * MB);
    expect(S.budget(8)).toBe(1024 * MB);
    expect(S.budget(4)).toBe(512 * MB);
    expect(S.budget(0.5)).toBe(64 * MB);
  });

  it('a whole-file decode holds the file twice and its sound as floats three times over', () => {
    // 10 minutes of stereo at 48 kHz is 230 MB of floats; with a 9.6 MB MP3, about 680 MB.
    expect(Math.round(S.wholeDecodeBytes(9.6 * MB, 600000) / MB)).toBe(678);
    expect(S.fitsWhole(9.6 * MB, 600000, S.budget(8))).toBe(true);
    expect(S.fitsWhole(9.6 * MB, 600000, S.budget(undefined))).toBe(false);
    expect(S.fitsWhole(1 * MB, 60000, S.budget(undefined))).toBe(true);
    expect(S.fitsWhole(1 * MB, 0, S.budget(8))).toBe(false); // length unknown: not tried
  });

  it('a small device: one that does not say its memory (every iPhone and iPad), or says 4 GB or less', () => {
    expect(S.isSmall(undefined)).toBe(true);
    expect(S.isSmall(4)).toBe(true);
    expect(S.isSmall(2)).toBe(true);
    expect(S.isSmall(8)).toBe(false);
  });

  it('a squeeze that is not smaller keeps the original', () => {
    expect(S.keepSmaller(1000, 999)).toBe('squeezed');
    expect(S.keepSmaller(1000, 1000)).toBe('original');
    expect(S.keepSmaller(1000, 1500)).toBe('original');
    expect(S.keepSmaller(1000, 0)).toBe('original');
  });
});
